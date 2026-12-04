<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { Card } from '@/types'
import { deck } from '@/lib/app'
import { checkSentence, MAX_SENTENCE, type CheckResult } from '@/lib/check'
import {
  CONFIDENT,
  hasTarget,
  joinTakes,
  MAX_LISTEN_MS,
  NOTHING_SAID_MS,
  pickAlternative,
  SILENCE_MS,
  takeText,
  targetForms,
  targetPhrases,
  type Guess,
} from '@/lib/dictation'
import SpeakButton from './SpeakButton.vue'

// "Try a sentence": a round 🎤 in the card's bottom-right corner. Tapping it slides a panel up over
// the lower half of the card and starts listening; the sentence is checked as soon as you stop
// talking, or, when the recognizer wasn't sure what it heard, waits for you to fix it and tap Check. The panel also takes typing (Enter checks). The word itself is never shown here.
// ✕, Esc or a tap anywhere outside the panel closes it.
// Place it inside a `relative` wrapper around the card: the button and the panel position against it.
const props = defineProps<{ card: Card }>()

const open = ref(false)
const sentence = ref('')
const result = ref<CheckResult | null>(null)
const checked = ref('')
const error = ref('')
const busy = ref(false)
const input = ref<HTMLTextAreaElement>()

// Each card starts with the panel closed and empty.
watch(
  () => props.card.id,
  () => {
    close()
    sentence.value = ''
    review.value = false
    result.value = null
    error.value = ''
  },
)

const VERDICT = {
  correct: { label: 'Correct', cls: 'bg-good/14 text-good-ink' },
  almost: { label: 'Almost', cls: 'bg-warn/15 text-warn-ink' },
  wrong: { label: 'Not quite', cls: 'bg-bad/12 text-bad-ink' },
} as const
const same = (a: string, b: string) => a.trim().replace(/[.!?]$/, '').toLowerCase() === b.trim().replace(/[.!?]$/, '').toLowerCase()
const showCorrected = computed(() => result.value && !same(result.value.corrected, checked.value))
const stale = computed(() => !!result.value && sentence.value.trim() !== checked.value)
const french = computed(() => deck.value?.lang?.startsWith('fr'))
const status = computed(() => {
  if (listening.value) return french.value ? 'J’écoute…' : 'Listening…'
  if (busy.value) return french.value ? 'Vérification…' : 'Checking…'
  if (review.value) return french.value ? 'C’est bien ça ?' : 'Did I get that right?'
  return french.value ? 'Essaie une phrase' : 'Try a sentence'
})

async function check() {
  const s = sentence.value.trim()
  if (!s || !deck.value || busy.value) return
  const cardId = props.card.id
  busy.value = true
  review.value = false
  error.value = ''
  try {
    const r = await checkSentence(deck.value.id, cardId, s)
    if (props.card.id !== cardId) return
    result.value = r
    checked.value = s
  } catch (e) {
    if (props.card.id === cardId) error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    check()
  } else if (e.key === 'Escape') {
    e.stopPropagation()
    close()
  }
}

/* Dictation with the browser's speech recognition (Chrome, Android), in the deck's language.
   It listens until you tap the 🎤 or stay quiet for SILENCE_MS. Chrome ends a take on its own after a
   pause or a few seconds, so a new take starts straight away and its text is added (lib/dictation.ts).
   When listening ends the sentence is checked straight away if Chrome was sure of every word and the
   card's word is in it; otherwise it waits for you to fix it and tap Check. Each take asks for a few
   guesses, keeps the one with the card's word, and where the browser supports it (`phrases`) is told
   the word to expect. A new session (tap the 🎤 again) replaces the text. */
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  phrases?: unknown[]
  start(): void
  stop(): void
  abort(): void
  onresult: (e: any) => void
  onend: () => void
  onerror: (e: any) => void
}
const Recognizer: (new () => Recognition) | undefined = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
const Phrase: (new (phrase: string, boost?: number) => unknown) | undefined = (window as any).SpeechRecognitionPhrase
/** Set once the recognizer refuses `phrases`, so later takes don't ask again. */
let phrasesRefused = false
const forms = computed(() => targetForms(props.card.front))
const listening = ref(false)
/** Listening ended unsure of the sentence: it waits for you to tap Check. */
const review = ref(false)
let rec: Recognition | null = null
/** Why listening is ending: null while it should go on. */
let stopReason: null | 'user' | 'silence' | 'cancel' | 'error' | 'limit' = null
let before = ''
let heard = false
/** Whether the earlier takes had a final result, and whether any of it was a guess Chrome wasn't sure of. */
let sureBefore = { final: false, doubt: false }
let sure = { final: false, doubt: false }
let startedAt = 0
let silenceTimer: ReturnType<typeof setTimeout> | undefined

/** Stops listening after `ms` without new words. */
function armSilence(ms: number) {
  clearTimeout(silenceTimer)
  silenceTimer = setTimeout(() => endListening('silence'), ms)
}

function startTake() {
  const take = new Recognizer!()
  rec = take
  take.lang = deck.value?.lang ?? 'en-US'
  take.interimResults = true
  take.continuous = true
  take.maxAlternatives = 5
  const phrases = targetPhrases(props.card.front)
  if (Phrase && 'phrases' in take && !phrasesRefused && phrases.length) {
    try {
      take.phrases = phrases.map((p) => new Phrase(p, 3))
    } catch {
      phrasesRefused = true
    }
  }
  take.onresult = (e) => {
    if (rec !== take) return
    const picks = Array.from(e.results as ArrayLike<any>, (r) => ({
      ...pickAlternative(Array.from(r as ArrayLike<Guess>), forms.value),
      final: !!r.isFinal,
    }))
    const finals = picks.filter((p) => p.final)
    sure = {
      final: sureBefore.final || finals.length > 0,
      doubt: sureBefore.doubt || finals.some((p) => p.swapped || !(p.guess.confidence >= CONFIDENT)),
    }
    const text = takeText(picks.map((p) => p.guess.transcript))
    if (!text) return
    heard = true
    sentence.value = joinTakes(before, text).slice(0, MAX_SENTENCE)
    armSilence(SILENCE_MS)
  }
  take.onerror = (e) => {
    if (rec !== take) return
    // No microphone or no permission: stop for good. "no-speech" and "network" just end the take.
    // The word hint isn't supported by this recognizer: the take ends, and the next one goes without it.
    if (e?.error === 'phrases-not-supported') phrasesRefused = true
    else if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e?.error)) {
      error.value = french.value ? 'Le micro n’est pas disponible.' : 'The microphone is not available.'
      stopReason = 'error'
    }
  }
  take.onend = () => {
    if (rec !== take) return
    before = sentence.value
    sureBefore = sure
    if (!stopReason && Date.now() - startedAt > MAX_LISTEN_MS) stopReason = 'limit'
    if (!stopReason) {
      // Chrome ended the take by itself: keep listening.
      try {
        startTake()
        return
      } catch {
        stopReason = 'error'
      }
    }
    rec = null
    clearTimeout(silenceTimer)
    listening.value = false
    if (!heard || stopReason === 'cancel' || stopReason === 'error') return
    if (sure.final && !sure.doubt && hasTarget(sentence.value, forms.value)) check()
    else review.value = true
  }
  try {
    take.start()
  } catch (err) {
    // A recognizer that rejects `phrases` may do it here instead of with an error event.
    if (!take.phrases?.length || phrasesRefused) throw err
    phrasesRefused = true
    take.phrases = []
    take.start()
  }
}

function startListening() {
  if (!Recognizer || busy.value || listening.value) return
  sentence.value = ''
  result.value = null
  error.value = ''
  review.value = false
  stopReason = null
  before = ''
  heard = false
  sureBefore = { final: false, doubt: false }
  sure = sureBefore
  startedAt = Date.now()
  listening.value = true
  armSilence(NOTHING_SAID_MS)
  startTake()
}

/** Ends listening; the sentence is checked unless it was cancelled (the panel closed, the card changed). */
function endListening(reason: 'user' | 'silence' | 'cancel') {
  if (!listening.value) return
  stopReason = reason
  clearTimeout(silenceTimer)
  if (reason === 'cancel') {
    const r = rec
    rec = null
    listening.value = false
    r?.abort()
  } else rec?.stop()
}
/** Ends the take; with `cancel` it isn't checked (the panel closed or the card changed). */
function stopListening(cancel = false) {
  endListening(cancel ? 'cancel' : 'user')
}
function toggleListening() {
  if (listening.value) stopListening()
  else startListening()
}

/** The corner 🎤: open the panel and start listening straight away (or type where dictation isn't supported). */
function openAndListen() {
  open.value = true
  if (Recognizer) startListening()
  else nextTick(() => input.value?.focus())
}
/** `C` on a keyboard: open the panel to type. */
function openToType() {
  open.value = true
  nextTick(() => input.value?.focus())
}
function close() {
  stopListening(true)
  open.value = false
}

/* A tap outside the panel closes it, and does only that: it doesn't also turn the card or answer it. */
const panel = ref<HTMLElement>()
let swallowUntil = 0
let unlisten: ReturnType<typeof setTimeout> | undefined
function onPointerDown(e: PointerEvent) {
  if (!open.value || panel.value?.contains(e.target as Node)) return
  close()
  swallowUntil = Date.now() + 800
}
function onClick(e: MouseEvent) {
  if (Date.now() > swallowUntil) return
  swallowUntil = 0
  e.stopPropagation()
  e.preventDefault()
}
watch(open, (o) => {
  if (o) {
    clearTimeout(unlisten)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('click', onClick, true)
  } else {
    document.removeEventListener('pointerdown', onPointerDown, true)
    // The click that follows the closing tap still has to be swallowed.
    unlisten = setTimeout(() => document.removeEventListener('click', onClick, true), 1000)
  }
})
onBeforeUnmount(() => {
  stopListening(true)
  clearTimeout(unlisten)
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('click', onClick, true)
})

defineExpose({ openToType, close, isOpen: () => open.value })
</script>

<template>
  <button
    v-if="!open"
    class="btn-primary btn-icon absolute right-4 bottom-4 z-10 [--btn-h:4rem] sm:right-6 sm:bottom-6"
    style="box-shadow: 0 6px 18px rgb(0 113 227 / 0.35)"
    :aria-label="french ? 'Essaie une phrase' : 'Try a sentence'"
    :title="french ? 'Essaie une phrase (C)' : 'Try a sentence (C)'"
    @click="openAndListen"
  >
    <svg viewBox="0 0 24 24" class="h-7 w-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>
  </button>

  <Transition
    enter-active-class="transition duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
    enter-from-class="translate-y-8 opacity-0"
    leave-active-class="transition duration-150 ease-in"
    leave-to-class="translate-y-8 opacity-0"
  >
    <section
      v-if="open"
      ref="panel"
      class="elevated absolute inset-x-0 bottom-0 z-20 flex max-h-[85%] min-h-[55%] flex-col gap-3 overflow-y-auto rounded-[24px] bg-surface p-4 sm:p-5"
      style="box-shadow: var(--pop-shadow), 0 0 0 1px var(--raised-line)"
      role="dialog"
      :aria-label="status"
      @keydown.esc.stop="close"
    >
      <header class="flex items-center gap-2.5">
        <span v-if="listening || busy" class="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full" :class="listening ? 'bg-bad' : 'bg-accent'" />
        <h2 class="flex-1 text-[17px] font-semibold tracking-tight" aria-live="polite">{{ status }}</h2>
        <button class="btn-soft btn-sm btn-icon" :aria-label="french ? 'Fermer' : 'Close'" title="Close (Esc)" @click="close">
          <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>
        </button>
      </header>

      <p v-if="!result && !error && !sentence" class="text-[15px] leading-relaxed text-ink-2">
        {{ french ? 'Dis une phrase avec le mot. Touche le 🎤 quand tu as fini, ou fais une pause de quelques secondes.' : 'Say a sentence with the word. Tap the 🎤 when you’re done, or just pause for a few seconds.' }}
      </p>

      <p v-if="review && !result && !error" class="text-[15px] leading-relaxed text-ink-2">
        {{ french ? 'Je n’étais pas sûr de tout. Corrige les mots faux, puis touche ↑.' : 'I wasn’t sure of every word. Fix anything I got wrong, then tap ↑.' }}
      </p>

      <p v-if="error" class="rounded-2xl bg-bad/10 px-4 py-3 text-[14px] text-bad-ink">{{ error }}</p>

      <div v-if="result" class="flex flex-col gap-2.5" :class="stale ? 'opacity-50' : ''" aria-live="polite">
        <div class="flex flex-wrap items-center gap-2">
          <span class="pill px-3 py-1 text-[14px] font-semibold" :class="VERDICT[result.verdict].cls">{{ VERDICT[result.verdict].label }}</span>
          <span v-if="!result.usesWord" class="text-[13px] text-ink-2">The word isn’t in the sentence</span>
          <span class="ml-auto text-[12px] text-ink-3" title="Checked by AI, which can be wrong">AI check</span>
        </div>
        <p class="text-[16px] leading-relaxed">{{ result.explanation }}</p>
        <div v-if="showCorrected || result.natural" class="flex flex-col divide-y divide-line overflow-hidden rounded-2xl bg-surface-2">
          <div v-if="showCorrected" class="flex items-start gap-3 px-4 py-2.5">
            <span class="min-w-0 flex-1">
              <span class="block text-[12px] font-semibold uppercase tracking-wide text-ink-3">Corrected</span>
              <span class="mt-0.5 block text-[16px] leading-relaxed">{{ result.corrected }}</span>
            </span>
            <SpeakButton :text="result.corrected" />
          </div>
          <div v-if="result.natural" class="flex items-start gap-3 px-4 py-2.5">
            <span class="min-w-0 flex-1">
              <span class="block text-[12px] font-semibold uppercase tracking-wide text-ink-3">More natural</span>
              <span class="mt-0.5 block text-[16px] leading-relaxed">{{ result.natural }}</span>
            </span>
            <SpeakButton :text="result.natural" />
          </div>
        </div>
      </div>

      <!-- Bottom: what you said (editable), and the 🎤 for another take. -->
      <div class="mt-auto flex items-end gap-3 pt-1">
        <div
          class="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-1 rounded-[22px] bg-surface-2 p-1.5 ring-1 transition"
          :class="listening ? 'ring-bad/50' : 'ring-transparent focus-within:ring-accent'"
        >
          <textarea
            ref="input"
            v-model="sentence"
            rows="1"
            :maxlength="MAX_SENTENCE"
            :lang="deck?.lang"
            :placeholder="listening ? (french ? 'J’écoute…' : 'Listening…') : french ? 'Ou écris-la…' : 'Or type it…'"
            :aria-label="french ? 'Une phrase avec le mot' : 'A sentence with the word'"
            class="max-h-40 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-3 py-1.5 text-[17px] leading-relaxed outline-none [field-sizing:content]"
            @keydown="onKey"
          />
          <button
            class="btn-primary btn-sm btn-icon shrink-0 self-end"
            :disabled="!sentence.trim() || busy || listening || !stale && !!result"
            aria-label="Check the sentence"
            title="Check (Enter)"
            @click="check"
          >
            <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            <svg v-else viewBox="0 0 20 20" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16V4.5M5 9.5l5-5 5 5"/></svg>
          </button>
        </div>
        <button
          v-if="Recognizer"
          class="btn-xl btn-icon shrink-0"
          :class="listening ? 'btn-bad animate-pulse' : 'btn-primary'"
          :aria-pressed="listening"
          :aria-label="listening ? 'Stop listening' : 'Say it again'"
          :title="listening ? 'Stop listening' : 'Say it again'"
          :disabled="busy"
          @click="toggleListening"
        >
          <svg viewBox="0 0 24 24" class="h-8 w-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>
        </button>
      </div>
    </section>
  </Transition>
</template>
