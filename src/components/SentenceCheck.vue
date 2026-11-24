<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { Card } from '@/types'
import { deck } from '@/lib/app'
import { checkSentence, MAX_SENTENCE, type CheckResult } from '@/lib/check'
import SpeakButton from './SpeakButton.vue'

// "Try a sentence": a round 🎤 in the card's bottom-right corner. Tapping it slides a panel up over
// the lower half of the card and starts listening; the sentence is checked as soon as you stop
// talking. The panel also takes typing (Enter checks). The word itself is never shown here.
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
  return french.value ? 'Essaie une phrase' : 'Try a sentence'
})

async function check() {
  const s = sentence.value.trim()
  if (!s || !deck.value || busy.value) return
  const cardId = props.card.id
  busy.value = true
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
   A new take replaces the text, and the sentence is checked when the take ends. */
type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: (e: any) => void; onend: () => void; onerror: () => void }
const Recognizer: (new () => Recognition) | undefined = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
const listening = ref(false)
let rec: Recognition | null = null
let cancelled = false
function startListening() {
  if (!Recognizer || busy.value || listening.value) return
  sentence.value = ''
  result.value = null
  error.value = ''
  cancelled = false
  let heard = false
  rec = new Recognizer()
  rec.lang = deck.value?.lang ?? 'en-US'
  rec.interimResults = true
  rec.continuous = false
  rec.onresult = (e) => {
    heard = true
    sentence.value = Array.from(e.results as ArrayLike<any>)
      .map((r) => r[0].transcript)
      .join('')
      .slice(0, MAX_SENTENCE)
  }
  rec.onerror = () => {}
  rec.onend = () => {
    listening.value = false
    rec = null
    if (heard && !cancelled) check()
  }
  listening.value = true
  rec.start()
}
/** Ends the take; with `cancel` it isn't checked (the panel closed or the card changed). */
function stopListening(cancel = false) {
  cancelled = cancel
  if (cancel) rec?.abort()
  else rec?.stop()
  if (cancel) listening.value = false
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
onBeforeUnmount(() => stopListening(true))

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
        {{ french ? 'Dis une phrase avec le mot : elle est vérifiée dès que tu t’arrêtes de parler.' : 'Say a sentence with the word. It’s checked as soon as you stop talking.' }}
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
          :aria-label="listening ? 'Stop and check' : 'Say it again'"
          :title="listening ? 'Stop and check' : 'Say it again'"
          :disabled="busy"
          @click="toggleListening"
        >
          <svg viewBox="0 0 24 24" class="h-8 w-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>
        </button>
      </div>
    </section>
  </Transition>
</template>
