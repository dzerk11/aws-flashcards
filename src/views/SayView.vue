<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Card } from '@/types'
import { cards, deck, filter, progress, recordPronunciation } from '@/lib/app'
import { filterCards, nextRandom } from '@/lib/scheduler'
import { go } from '@/lib/router'
import { say, stopVoice } from '@/lib/voice'
import { MAX_SECONDS, Recorder, type Recording } from '@/lib/recorder'
import { MAX_TEXT, pronounce, sayMode as mode, scoreClass, soundScores, spokenWord, weakSounds, type PronounceResult, type SayMode, type Target, type WordScore } from '@/lib/pronounce'
import { soundInfo } from '@/lib/sounds'
import VoiceButton from '@/components/VoiceButton.vue'

// Say it: read a word, an example or your own text aloud, and Azure scores it sound by sound.
// Uses the Home filters, so a sound tag (th, flap-t…) drills one sound. Scores go to the progress
// (per card and per sound) and never change the review schedule.

const MODES: { id: SayMode; label: string }[] = [
  { id: 'word', label: 'Words' },
  { id: 'example', label: 'Sentences' },
  { id: 'text', label: 'Your text' },
]
const setMode = (m: SayMode) => (mode.value = m)
const TEXT_KEY = 'flashcards:say-text'
const DEFAULT_TEXT = 'Last Thursday, my brother Matthew and I took a thirty-minute walk through the city to a little café near the water.'

const ownText = ref(readLocal(TEXT_KEY) || DEFAULT_TEXT)
watch(ownText, (t) => writeLocal(TEXT_KEY, t))

const lang = computed(() => deck.value?.lang ?? 'en-US')
const pool = computed(() => {
  const all = filterCards(cards.value, progress.value, filter)
  return mode.value === 'example' ? all.filter((c) => c.examples?.length) : all
})
const tagLabel = (id: string) => deck.value?.tags?.find((t) => t.id === id)?.label ?? id
const filterNote = computed(() => (filter.tags.length ? filter.tags.map(tagLabel).join(', ') : ''))

const card = ref<Card | null>(null)
const exampleIdx = ref(0)
const recent: string[] = []

function nextCard() {
  reset()
  const c = nextRandom(pool.value, recent)
  card.value = c
  if (c) {
    recent.push(c.id)
    if (recent.length > 20) recent.shift()
    exampleIdx.value = Math.floor(Math.random() * (c.examples?.length || 1))
  }
}

/** What to read, and what the server scores it against. */
const target = computed<Target | null>(() => {
  if (mode.value === 'text') {
    const text = ownText.value.replace(/\s+/g, ' ').trim()
    return text && text.length <= MAX_TEXT ? { text } : null
  }
  const c = card.value
  if (!c) return null
  if (mode.value === 'example') {
    const ex = c.examples?.[exampleIdx.value]
    return ex ? { cardId: c.id, example: exampleIdx.value, text: ex } : null
  }
  return { cardId: c.id, text: spokenWord(c.front) }
})
const phrase = computed(() => (target.value ? [{ text: target.value.text }] : []))

/* ---------- recording ---------- */

type State = 'idle' | 'recording' | 'scoring' | 'done'
const state = ref<State>('idle')
const level = ref(0)
const elapsed = ref(0)
const error = ref('')
const recording = ref<Recording | null>(null)
const result = ref<PronounceResult | null>(null)
const recorder = new Recorder()
let clock: ReturnType<typeof setInterval> | undefined
let ownTake: HTMLAudioElement | null = null
const playingTake = ref(false)

function reset() {
  recorder.cancel()
  clearInterval(clock)
  if (recording.value) URL.revokeObjectURL(recording.value.url)
  recording.value = null
  result.value = null
  error.value = ''
  state.value = 'idle'
  openWord.value = null
  stopTake()
}

async function start() {
  reset()
  stopVoice()
  try {
    await recorder.start(
      (l) => (level.value = l),
      () => void finish(),
    )
  } catch (e) {
    const name = (e as DOMException)?.name
    error.value =
      name === 'NotAllowedError'
        ? 'The microphone is blocked. Allow it for this site in the browser settings, then try again.'
        : name === 'NotFoundError'
          ? 'No microphone found.'
          : `Could not start the microphone: ${(e as Error).message}`
    return
  }
  state.value = 'recording'
  const t0 = Date.now()
  elapsed.value = 0
  clock = setInterval(() => (elapsed.value = (Date.now() - t0) / 1000), 100)
}

async function finish() {
  if (state.value !== 'recording') return
  clearInterval(clock)
  level.value = 0
  const rec = await recorder.stop()
  recording.value = rec
  const t = target.value
  if (rec.seconds < 0.4 || !t) {
    state.value = 'idle'
    error.value = 'That was too short. Tap the microphone, read, then tap again to stop.'
    return
  }
  state.value = 'scoring'
  try {
    const r = await pronounce(deck.value!.id, t, rec)
    result.value = r
    state.value = 'done'
    if (!r.stub && r.scores.overall !== null) {
      recordPronunciation('cardId' in t ? t.cardId : undefined, r.scores.overall, soundScores(r))
    }
  } catch (e) {
    state.value = 'idle'
    error.value = (e as Error).message
  }
}

function toggleRecord() {
  if (state.value === 'recording') void finish()
  else if (state.value !== 'scoring') void start()
}

function playTake() {
  if (!recording.value) return
  if (playingTake.value) return stopTake()
  stopVoice()
  ownTake = new Audio(recording.value.url)
  ownTake.onended = ownTake.onerror = () => (playingTake.value = false)
  playingTake.value = true
  void ownTake.play()
}
function stopTake() {
  ownTake?.pause()
  ownTake = null
  playingTake.value = false
}

/* ---------- results ---------- */

const weak = computed(() => (result.value ? weakSounds(result.value).slice(0, 4) : []))
const openWord = ref<number | null>(null)
const SCORES = [
  { key: 'accuracy', label: 'Accuracy', hint: 'How close each sound is to General American' },
  { key: 'fluency', label: 'Fluency', hint: 'Pace and pauses' },
  { key: 'completeness', label: 'Completeness', hint: 'How much of the text you said' },
] as const
const wordClass = (w: WordScore) =>
  w.error === 'Omission' ? 'text-ink-3 line-through' : w.error === 'Insertion' ? 'text-ink-3 italic' : scoreClass(w.accuracy)
const wordTitle = (w: WordScore) =>
  w.error === 'Omission' ? 'Not said' : w.error === 'Insertion' ? 'Said, but not in the text' : `${w.accuracy} / 100`

watch(mode, () => (mode.value === 'text' ? reset() : nextCard()))
watch(ownText, () => {
  if (mode.value === 'text' && state.value !== 'recording') reset()
})

function onKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement
  if (el.closest('textarea, input, select') || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === ' ') {
    e.preventDefault()
    toggleRecord()
  } else if (e.key === 'Enter' && state.value === 'done' && mode.value !== 'text') {
    e.preventDefault()
    nextCard()
  }
}
onMounted(() => {
  if (mode.value !== 'text') nextCard()
  addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  reset()
  stopVoice()
  removeEventListener('keydown', onKey)
})

function readLocal(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function writeLocal(k: string, v: string) {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-2xl flex-1 flex-col lg:pt-6">
    <div class="mb-3 flex h-11 items-center gap-2 pt-1 text-[14px] text-ink-2">
      <button class="btn-plain btn-sm -ml-2 pl-1.5" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <div class="segmented mx-auto" role="group" aria-label="What to say">
        <button v-for="m in MODES" :key="m.id" class="segment h-8 px-3 text-[13px] sm:px-4" :aria-pressed="mode === m.id" @click="setMode(m.id)">{{ m.label }}</button>
      </div>
      <span class="min-w-14" />
    </div>

    <p v-if="mode !== 'text' && filterNote" class="mb-3 text-center text-[13px] text-ink-2">
      Drilling <span class="font-medium text-accent">{{ filterNote }}</span> · {{ pool.length }} {{ mode === 'word' ? 'words' : 'cards with examples' }}
    </p>

    <p v-if="mode !== 'text' && !card" class="m-auto py-16 text-center text-ink-2">Nothing matches your filters. Change them on the Study tab.</p>

    <section v-else class="tile card-in flex flex-col gap-5 p-5 sm:p-8" :lang="lang">
      <!-- What to read -->
      <div v-if="mode === 'text'" class="flex flex-col gap-2">
        <label for="say-text" class="text-[13px] font-medium text-ink-2">Type or paste what you'll read (up to {{ MAX_SECONDS }} seconds, about two sentences)</label>
        <textarea
          id="say-text"
          v-model="ownText"
          rows="4"
          :maxlength="MAX_TEXT"
          class="w-full resize-y rounded-2xl bg-surface-2 p-4 text-[18px] leading-relaxed outline-none ring-1 ring-transparent transition focus:ring-accent"
          :readonly="state === 'recording' || state === 'scoring'"
          spellcheck="false"
        />
        <div class="flex items-center justify-between text-[12px] text-ink-3">
          <button class="btn-plain btn-xs -ml-2" :disabled="ownText === DEFAULT_TEXT" @click="ownText = DEFAULT_TEXT">Sample text</button>
          <span class="tabular-nums">{{ ownText.length }} / {{ MAX_TEXT }}</span>
        </div>
      </div>
      <div v-else-if="target" class="flex flex-col items-center gap-2 text-center">
        <p :class="mode === 'word' ? 'text-[32px] font-semibold tracking-tight sm:text-[38px]' : 'text-[22px] font-medium leading-snug sm:text-[26px]'">{{ target.text }}</p>
        <p v-if="mode === 'word' && card?.ipa" class="font-mono text-[17px] text-ink-2">{{ card.ipa }}</p>
        <p v-else-if="mode === 'example'" class="text-[14px] text-ink-3">with <span class="font-medium text-ink-2">{{ spokenWord(card!.front) }}</span></p>
      </div>

      <!-- Listen to the model, then record -->
      <div class="flex items-center justify-center gap-3">
        <div class="flex flex-col items-center gap-1">
          <VoiceButton v-if="target" :phrase="phrase" :label="target.text" size="md" />
          <span class="text-[12px] text-ink-3">Listen</span>
        </div>
        <div class="flex flex-col items-center gap-1">
          <button class="btn-soft btn-icon text-[12px] font-semibold" :disabled="!target" aria-label="Listen slowly" @click="say(phrase, lang, 0.7)">0.7×</button>
          <span class="text-[12px] text-ink-3">Slow</span>
        </div>

        <div class="mx-2 flex flex-col items-center gap-1">
          <button
            class="btn-icon btn-xl relative"
            :class="state === 'recording' ? 'btn-bad' : 'btn-primary'"
            :disabled="!target || state === 'scoring'"
            :aria-label="state === 'recording' ? 'Stop recording' : 'Record'"
            :aria-pressed="state === 'recording'"
            @click="toggleRecord"
          >
            <span v-if="state === 'recording'" class="absolute inset-0 rounded-full bg-bad/40 transition-transform duration-75" :style="{ transform: `scale(${1 + level * 0.5})` }" />
            <span v-if="state === 'scoring'" class="h-7 w-7 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            <svg v-else-if="state === 'recording'" viewBox="0 0 24 24" class="relative h-8 w-8" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
            <svg v-else viewBox="0 0 24 24" class="h-9 w-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
          </button>
          <span class="text-[12px] tabular-nums" :class="state === 'recording' ? 'font-medium text-bad-ink' : 'text-ink-3'">
            {{ state === 'recording' ? `${elapsed.toFixed(1)} s · tap to stop` : state === 'scoring' ? 'Scoring…' : 'Record' }}
          </span>
        </div>

        <div class="flex flex-col items-center gap-1">
          <button class="btn-icon" :class="playingTake ? 'btn-primary' : 'btn-tinted'" :disabled="!recording" :aria-label="playingTake ? 'Stop' : 'Play your take'" @click="playTake">
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor"><path v-if="!playingTake" d="M8 5.5v13l10.5-6.5L8 5.5Z" /><path v-else d="M7 6h3.5v12H7zM13.5 6H17v12h-3.5z" /></svg>
          </button>
          <span class="text-[12px] text-ink-3">You</span>
        </div>
      </div>

      <p v-if="error" class="rounded-2xl bg-bad/10 px-4 py-3 text-center text-[14px] text-bad-ink" role="alert">{{ error }}</p>
      <p v-else-if="state === 'idle' && !result" class="text-center text-[13px] text-ink-3">Listen first if you like, then tap the microphone and read at your normal speed.</p>

      <!-- Scores -->
      <div v-if="result" class="flex flex-col gap-4" aria-live="polite">
        <p v-if="result.stub" class="rounded-xl border border-dashed border-warn px-3 py-2 text-center text-[12px] text-warn-ink">Local stub: made-up scores. Real scoring needs the Azure key.</p>

        <div class="grid grid-cols-4 items-end rounded-2xl bg-surface-2 px-2 py-4">
          <div class="text-center">
            <div class="text-[34px] font-bold leading-none tabular-nums tracking-tight" :class="scoreClass(result.scores.overall)">{{ result.scores.overall ?? '—' }}</div>
            <div class="mt-1 text-[12px] font-medium text-ink-2">Overall</div>
          </div>
          <div v-for="s in SCORES" :key="s.key" class="border-l border-line text-center" :title="s.hint">
            <div class="text-[22px] font-semibold leading-none tabular-nums" :class="scoreClass(result.scores[s.key])">{{ result.scores[s.key] ?? '—' }}</div>
            <div class="mt-1 text-[12px] text-ink-2">{{ s.label }}</div>
          </div>
        </div>

        <!-- Each word, coloured by score; tap one for its sounds -->
        <div>
          <div class="flex flex-wrap gap-x-1.5 gap-y-1 text-[20px] leading-relaxed">
            <button
              v-for="(w, i) in result.words"
              :key="i"
              class="rounded-lg px-1 font-medium transition hover:bg-surface-2"
              :class="[wordClass(w), openWord === i ? 'bg-surface-2' : '']"
              :title="wordTitle(w)"
              :aria-expanded="openWord === i"
              @click="openWord = openWord === i ? null : i"
            >{{ w.word }}</button>
          </div>
          <div v-if="openWord !== null && result.words[openWord]" class="mt-2 flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface-2 p-3">
            <span class="mr-1 text-[14px] font-medium">{{ result.words[openWord].word }}</span>
            <span class="text-[13px] tabular-nums" :class="scoreClass(result.words[openWord].accuracy)">{{ wordTitle(result.words[openWord]) }}</span>
            <span class="basis-full" />
            <span v-for="(p, j) in result.words[openWord].phonemes" :key="j" class="pill bg-surface px-2.5 py-1 font-mono text-[15px]" :class="scoreClass(p.accuracy)" :title="`${p.accuracy} / 100${p.heard ? `, sounded like /${p.heard}/` : ''}`">
              /{{ p.ipa }}/ <span class="font-sans text-[12px] tabular-nums opacity-80">{{ p.accuracy }}</span>
            </span>
            <span v-if="!result.words[openWord].phonemes.length" class="text-[13px] text-ink-3">No sounds to show.</span>
          </div>
          <p v-if="result.transcript" class="mt-2 text-[12px] text-ink-3">Azure heard: “{{ result.transcript }}”</p>
        </div>

        <!-- The sounds to work on -->
        <div v-if="weak.length" class="flex flex-col gap-2">
          <h3 class="section-label">Work on</h3>
          <div class="list-group">
            <div v-for="s in weak" :key="s.ipa" class="flex items-start gap-3 px-4 py-3">
              <span class="w-12 shrink-0 font-mono text-[20px] font-semibold" :class="scoreClass(s.accuracy)">/{{ s.ipa }}/</span>
              <div class="min-w-0 flex-1 text-[14px]">
                <p class="font-medium">
                  <template v-if="soundInfo(s.ipa)">as in {{ soundInfo(s.ipa)!.example }}</template>
                  <span class="font-normal text-ink-2"> · in {{ s.words.join(', ') }}</span>
                </p>
                <p v-if="s.heard" class="text-ink-2">Sounded like <span class="font-mono">/{{ s.heard }}/</span></p>
                <p v-if="soundInfo(s.ipa)" class="text-ink-2">{{ soundInfo(s.ipa)!.tip }}</p>
              </div>
              <span class="shrink-0 text-[13px] tabular-nums" :class="scoreClass(s.accuracy)">{{ s.accuracy }}</span>
            </div>
          </div>
        </div>
        <p v-else-if="(result.scores.accuracy ?? 0) >= 80" class="text-center text-[14px] font-medium text-good-ink">Every sound scored 60 or more. Nice.</p>

        <div class="grid gap-3" :class="mode === 'text' ? 'grid-cols-1' : 'grid-cols-2'">
          <button class="btn-soft btn-lg" @click="start">Try again</button>
          <button v-if="mode !== 'text'" class="btn-primary btn-lg" @click="nextCard">Next</button>
        </div>
      </div>
    </section>

    <p class="mt-4 hidden text-center text-[12px] text-ink-3 sm:block">
      <kbd class="kbd">Space</kbd> record / stop<template v-if="mode !== 'text'"> · <kbd class="kbd">Enter</kbd> next</template>
    </p>
  </div>
</template>
