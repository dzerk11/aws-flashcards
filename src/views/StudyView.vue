<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Card, Mode } from '@/types'
import { answerCard, cards, deck, filter, masteredStep, now, prefs, progress, tick, undoAnswer, type UndoEntry } from '@/lib/app'
import { sourcePage } from '@/lib/source'
import { counts, filterCards, nextAhead, nextRandom, nextSrs } from '@/lib/scheduler'
import { go } from '@/lib/router'
import FlashCard from '@/components/FlashCard.vue'
import DeckProgress from '@/components/DeckProgress.vue'
import SourceSheet from '@/components/SourceSheet.vue'
import VocabCard from '@/components/VocabCard.vue'
import FlagSheet from '@/components/FlagSheet.vue'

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
const vocab = computed(() => deck.value?.kind === 'vocab')
const vocabCard = ref<InstanceType<typeof VocabCard>>()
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

const remaining = computed(() => {
  void tick.value
  const c = counts(pool.value, progress.value, now(), masteredStep.value)
  return { due: c.due, fresh: c.fresh }
})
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
  if (e.metaKey || e.ctrlKey || e.altKey || sourceOpen.value || flagOpen.value) return
  const k = e.key.toLowerCase()
  if (vocab.value && current.value) {
    if (k === 's') return e.shiftKey ? vocabCard.value?.sayDefinition() : vocabCard.value?.sayWord()
    if (k === 'h' && !flipped.value) return vocabCard.value?.toggleHint()
    if (k === 'f' && flipped.value) return void (flagOpen.value = true)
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
  else if (k === 'escape') go('home')
}

onMounted(() => {
  addEventListener('keydown', onKey)
  pick()
})
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-1 flex-col lg:pt-6">
    <div class="mb-3 flex h-11 items-center justify-between gap-3 pt-1 text-[14px] text-ink-2">
      <button class="btn-plain btn-sm -ml-2 pl-1.5" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <span class="font-medium">
        {{ mode === 'random' ? 'Random' : ahead ? 'Studying ahead' : 'Spaced repetition' }}
      </span>
      <span class="tabular-nums">
        <template v-if="mode === 'srs'">{{ remaining.due }} due · {{ remaining.fresh }} new</template>
        <template v-else>{{ pool.length }} cards</template>
      </span>
    </div>

    <DeckProgress class="mb-5" compact />

    <template v-if="current">
      <VocabCard
        v-if="vocab"
        ref="vocabCard"
        :key="`v-${current.id}`"
        :card="current"
        :state="progress.cards[current.id]"
        :flipped="flipped"
        :direction="prefs.direction"
        :flagged="flagged"
        @flag="flagOpen = true"
        @flip="flipped = !flipped"
        @answer="answer"
      />
      <FlashCard
        v-else
        :key="current.id"
        :card="current"
        :state="progress.cards[current.id]"
        :flipped="flipped"
        :source-page="page"
        @source="sourceOpen = true"
        @flip="flipped = !flipped"
        @answer="answer"
      />

      <div class="mt-6 grid grid-cols-2 gap-3">
        <template v-if="flipped">
          <button class="btn-bad btn-lg" @click="answer(false)">
            Didn't know <span class="kbd hidden border-bad/30 text-bad-ink/80 sm:inline">←</span>
          </button>
          <button class="btn-good btn-lg" @click="answer(true)">
            Knew it <span class="kbd hidden border-good/30 text-good-ink/80 sm:inline">→</span>
          </button>
        </template>
        <button v-else class="btn-primary btn-lg col-span-2" @click="flipped = true">Show answer <span class="kbd hidden border-white/40 text-white/80 sm:inline">Space</span></button>
      </div>

      <div class="mt-5 flex items-center justify-between gap-4 text-[13px] text-ink-3">
        <p class="hidden min-w-0 sm:block">
          <span class="kbd">Space</span> flip · <span class="kbd">←</span> didn't know · <span class="kbd">→</span> knew it
          <template v-if="vocab"> · <span class="kbd">S</span> say · <span class="kbd">H</span> hint · <span class="kbd">F</span> flag</template>
          <template v-else-if="page"> · <span class="kbd">G</span> source page</template>
        </p>
        <button v-if="done" class="btn-ghost btn-xs ml-auto" @click="undo">
          <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 5 4 8.5 7.5 12"/><path d="M4.5 8.5H12a4 4 0 0 1 0 8h-2"/></svg>
          Undo <span class="kbd hidden sm:inline">U</span>
        </button>
      </div>
      <p class="mt-2 text-center text-[12px] text-ink-3 sm:hidden">
        On a phone: swipe the revealed card right if you knew it, left if you didn't.
      </p>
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
  </div>
</template>
