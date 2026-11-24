<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Card, Mode } from '@/types'
import { answerCard, cards, deck, filter, now, prefs, progress, tick, undoAnswer, type UndoEntry } from '@/lib/app'
import { sourcePage } from '@/lib/source'
import { filterCards, nextAhead, nextRandom, nextSrs } from '@/lib/scheduler'
import { go } from '@/lib/router'
import FlashCard from '@/components/FlashCard.vue'
import SourceSheet from '@/components/SourceSheet.vue'
import VocabCard from '@/components/VocabCard.vue'
import FlagSheet from '@/components/FlagSheet.vue'
import SentenceCheck from '@/components/SentenceCheck.vue'
import VerbSheet from '@/components/VerbSheet.vue'
import { deckVerbs } from '@/lib/verbDeck'
import { checkAvailable } from '@/lib/check'

const props = defineProps<{ mode: Mode }>()

const pool = computed(() => filterCards(cards.value, progress.value, filter))
const current = ref<Card | null>(null)
const flipped = ref(false)
const ahead = ref(false)
const nextDueAt = ref<number | null>(null)
const recent: string[] = []
const done = ref(0)
const sourceOpen = ref(false)
const flagOpen = ref(false)
/** The verbs in the current card ("suggest / recommend" has two), for its Conjugate button. */
const cardVerbs = computed(() => (current.value ? deckVerbs.value.filter((v) => v.cards.some((c) => c.id === current.value!.id)) : []))
const verbOpen = ref(false)
/** The keyboard shortcuts, behind a ⌨ button on larger screens. */
const keysOpen = ref(false)
const keysRoot = ref<HTMLElement>()
function onDocDown(e: Event) {
  if (keysOpen.value && !keysRoot.value?.contains(e.target as Node)) keysOpen.value = false
}
/** The AI sentence check: vocabulary decks, on the deployed app. */
const canCheck = computed(() => vocab.value && checkAvailable)
const vocab = computed(() => deck.value?.kind === 'vocab')
const vocabCard = ref<InstanceType<typeof VocabCard>>()
const sentenceBox = ref<InstanceType<typeof SentenceCheck>>()
const flagged = computed(() => !!(current.value && progress.value.flags?.[current.value.id]?.on))
const page = computed(() => (current.value ? sourcePage(current.value, deck.value) : null))
let undoStack: { entry: UndoEntry; card: Card; knew: boolean }[] = []

function pick() {
  flipped.value = false
  const last = recent[recent.length - 1]
  if (props.mode === 'random') {
    current.value = nextRandom(pool.value, recent)
    return
  }
  if (ahead.value) {
    // Leave "study ahead" as soon as something real is due.
    const r = nextSrs(pool.value, progress.value, now(), last)
    if (r.card) {
      ahead.value = false
      current.value = r.card
    } else current.value = nextAhead(pool.value, progress.value, now(), recent)
    return
  }
  const r = nextSrs(pool.value, progress.value, now(), last)
  current.value = r.card
  nextDueAt.value = r.card ? null : r.nextDueAt
}

function answer(knew: boolean) {
  const c = current.value
  if (!c || !flipped.value) return
  const entry = answerCard(c.id, knew, props.mode === 'random' || ahead.value ? 'random' : 'srs')
  if (entry) undoStack = [...undoStack.slice(-19), { entry, card: c, knew }]
  // A short tap for "knew it", a double one for a miss (phones that support it; others ignore it).
  try {
    navigator.vibrate?.(knew ? 10 : [12, 60, 12])
  } catch {}
  done.value++
  recent.push(c.id)
  if (recent.length > 10) recent.shift()
  pick()
}

function undo() {
  const last = undoStack.pop()
  if (!last) return
  undoAnswer(last.entry)
  done.value--
  recent.pop()
  current.value = last.card
  flipped.value = true
}

function startAhead() {
  ahead.value = true
  pick()
}

const waitLabel = computed(() => {
  void tick.value
  if (nextDueAt.value === null) return null
  const ms = nextDueAt.value - now()
  const min = Math.max(1, Math.ceil(ms / 60_000))
  if (min < 60) return `${min} min`
  if (min < 60 * 24) return `${Math.round(min / 60)} h`
  return `${Math.round(min / 60 / 24)} days`
})

// When the queue is empty, re-check as time passes so due cards appear on their own.
watch(tick, () => {
  if (!current.value) pick()
})

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || sourceOpen.value || flagOpen.value || verbOpen.value) return
  // Typing a sentence: the keys are text, not shortcuts.
  if ((e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]')) return
  const k = e.key.toLowerCase()
  if (vocab.value && current.value) {
    if (k === 's') return e.shiftKey ? vocabCard.value?.sayDefinition() : vocabCard.value?.sayWord()
    if (k === 'h' && !flipped.value) return vocabCard.value?.toggleHint()
    if (k === 'e' && flipped.value) return vocabCard.value?.toggleExamples()
    if (k === 'f' && flipped.value) return void (flagOpen.value = true)
    if (k === 'v' && flipped.value && cardVerbs.value.length) return void (verbOpen.value = true)
    if (k === 'c' && canCheck.value) {
      e.preventDefault()
      return sentenceBox.value?.openToType()
    }
  }
  if (k === 'g' && flipped.value && page.value) {
    sourceOpen.value = true
    return
  }
  if (k === ' ' || k === 'enter') {
    e.preventDefault()
    if (current.value) flipped.value = !flipped.value
  } else if (k === 'arrowleft' || k === 'j') answer(false)
  else if (k === 'arrowright' || k === 'k') answer(true)
  else if (k === 'u' || k === 'backspace') undo()
  else if (k === 'escape') {
    // Esc closes the sentence panel first, then leaves the session.
    if (sentenceBox.value?.isOpen()) sentenceBox.value.close()
    else go('home')
  }
}

onMounted(() => {
  addEventListener('keydown', onKey)
  document.addEventListener('pointerdown', onDocDown)
  pick()
})
onBeforeUnmount(() => {
  removeEventListener('keydown', onKey)
  document.removeEventListener('pointerdown', onDocDown)
})
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-1 flex-col lg:pt-6">
    <!-- On a phone the whole session fits one screen: the app header is hidden, and Undo lives up here. -->
    <div class="mb-2 flex h-11 items-center gap-2 pt-1 text-[14px] text-ink-2 sm:mb-3">
      <button class="btn-plain btn-sm -ml-2 pl-1.5" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <span class="hidden flex-1 text-center font-medium sm:block">
        {{ mode === 'random' ? 'Random' : ahead ? 'Studying ahead' : 'Spaced repetition' }}
      </span>
      <span class="flex-1 sm:hidden" />
      <div ref="keysRoot" class="relative hidden sm:block">
        <button class="btn-ghost btn-sm btn-icon text-ink-3" :aria-expanded="keysOpen" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" @click="keysOpen = !keysOpen">
          <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8"/></svg>
        </button>
        <div v-if="keysOpen" class="popover right-0 w-60 p-3 text-[13px] text-ink-2">
          <dl class="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
            <dt><span class="kbd">Space</span></dt><dd>flip</dd>
            <dt><span class="kbd">←</span> <span class="kbd">→</span></dt><dd>didn't know / knew it</dd>
            <dt><span class="kbd">U</span></dt><dd>undo</dd>
            <template v-if="vocab">
              <dt><span class="kbd">S</span></dt><dd>say the word (<span class="kbd">⇧S</span> the definition)</dd>
              <dt><span class="kbd">H</span></dt><dd>hint</dd>
              <dt><span class="kbd">E</span></dt><dd>examples</dd>
              <dt><span class="kbd">F</span></dt><dd>flag</dd>
              <dt><span class="kbd">V</span></dt><dd>verb forms</dd>
            </template>
            <template v-if="canCheck"><dt><span class="kbd">C</span></dt><dd>write a sentence</dd></template>
            <template v-else-if="page"><dt><span class="kbd">G</span></dt><dd>source page</dd></template>
            <dt><span class="kbd">Esc</span></dt><dd>done</dd>
          </dl>
        </div>
      </div>
      <button class="btn-ghost btn-sm -mr-2" :class="done ? '' : 'invisible'" :tabindex="done ? 0 : -1" aria-label="Undo the last answer" title="Undo (U)" @click="undo">
        <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 5 4 8.5 7.5 12"/><path d="M4.5 8.5H12a4 4 0 0 1 0 8h-2"/></svg>
        <span class="max-sm:hidden">Undo</span>
      </button>
    </div>


    <template v-if="current">
      <!-- The card fills the space on a phone; the sentence check's 🎤 and panel sit on top of it. -->
      <div class="relative flex flex-col max-sm:flex-1">
        <VocabCard
          v-if="vocab"
          ref="vocabCard"
          :key="`v-${current.id}`"
          :card="current"
          :flipped="flipped"
          :direction="prefs.direction"
          :flagged="flagged"
          :fab-space="canCheck"
          :verb="cardVerbs.length > 0"
          class="card-in flex-1"
          @flag="flagOpen = true"
          @conjugate="verbOpen = true"
          @flip="flipped = !flipped"
        />
        <FlashCard
          v-else
          :key="current.id"
          :card="current"
          :flipped="flipped"
          :source-page="page"
          class="card-in flex-1"
          @source="sourceOpen = true"
          @flip="flipped = !flipped"
        />
        <SentenceCheck v-if="canCheck" ref="sentenceBox" :card="current" />
      </div>

      <!-- Under the thumb: the answer. -->
      <div class="mt-3 grid grid-cols-2 gap-3 sm:mt-6">
        <template v-if="flipped">
          <button class="btn-bad btn-xl [--btn-px:0.5rem]" @click="answer(false)">
            <svg viewBox="0 0 20 20" class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>
            Didn't know
          </button>
          <button class="btn-good btn-xl [--btn-px:0.5rem]" @click="answer(true)">
            <svg viewBox="0 0 20 20" class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8"/></svg>
            Knew it
          </button>
        </template>
        <!-- The card itself is the button; this keeps the slot so nothing moves when it flips. -->
        <p v-else class="col-span-2 flex h-[4.5rem] items-center justify-center gap-2 text-[15px] text-ink-3 select-none">
          <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 9V4.5a1.5 1.5 0 0 1 3 0V9m0-1.5a1.5 1.5 0 0 1 3 0V10m0-1a1.5 1.5 0 0 1 3 0v3.5a5 5 0 0 1-5 5H11a5 5 0 0 1-4.2-2.3L4.5 11.6a1.4 1.4 0 0 1 2.2-1.7L7.5 11"/></svg>
          Tap the card to see the answer
        </p>
      </div>
    </template>

    <div v-else class="tile flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div class="text-5xl">{{ pool.length ? '🎉' : '🔍' }}</div>
      <h2 class="text-[22px] font-semibold tracking-tight">
        {{ pool.length ? 'All caught up' : 'No cards match your filters' }}
      </h2>
      <p v-if="pool.length && waitLabel" class="text-ink-2">Next card is due in {{ waitLabel }}.</p>
      <p v-if="done" class="text-ink-2">You reviewed {{ done }} cards this session.</p>
      <div class="mt-3 flex flex-wrap justify-center gap-3">
        <button v-if="pool.length && mode === 'srs'" class="btn-primary" @click="startAhead">Study ahead</button>
        <button v-if="pool.length" class="btn-soft" @click="go('random')">Random mode</button>
        <button class="btn-soft" @click="go('home')">Back</button>
      </div>
    </div>

    <SourceSheet :open="sourceOpen" :page="page" @close="sourceOpen = false" />
    <FlagSheet :open="flagOpen" :card="current" @close="flagOpen = false" />
    <VerbSheet :open="verbOpen" :verbs="cardVerbs" :practice="false" @close="verbOpen = false" />
  </div>
</template>
