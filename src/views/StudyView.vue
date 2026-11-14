<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Card, Mode, Progress } from '@/types'
import { CARDS } from '@/lib/deck'
import { answerCard, filter, now, progress, setProgress, tick } from '@/lib/app'
import { counts, filterCards, nextAhead, nextRandom, nextSrs } from '@/lib/scheduler'
import { go } from '@/lib/router'
import FlashCard from '@/components/FlashCard.vue'

const props = defineProps<{ mode: Mode }>()

const pool = computed(() => filterCards(CARDS, progress.value, filter))
const current = ref<Card | null>(null)
const flipped = ref(false)
const ahead = ref(false)
const nextDueAt = ref<number | null>(null)
const recent: string[] = []
const done = ref(0)
const right = ref(0)
let undoStack: { progress: Progress; card: Card; knew: boolean }[] = []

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
  undoStack = [...undoStack.slice(-19), { progress: progress.value, card: c, knew }]
  answerCard(c.id, knew, props.mode === 'random' || ahead.value ? 'random' : 'srs')
  done.value++
  if (knew) right.value++
  recent.push(c.id)
  if (recent.length > 10) recent.shift()
  pick()
}

function undo() {
  const last = undoStack.pop()
  if (!last) return
  setProgress(last.progress)
  done.value--
  if (last.knew) right.value--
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
  const c = counts(pool.value, progress.value, now())
  return { due: c.due, fresh: c.fresh }
})
const progressPct = computed(() => {
  if (props.mode === 'random') return 0
  const left = remaining.value.due + remaining.value.fresh
  return done.value + left ? (done.value / (done.value + left)) * 100 : 100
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
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key.toLowerCase()
  if (k === ' ' || k === 'enter') {
    e.preventDefault()
    if (current.value && !flipped.value) flipped.value = true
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
    <div class="mb-4 flex items-center justify-between pt-2 text-[13px] text-ink-2">
      <button class="flex items-center gap-1 font-medium text-accent" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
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

    <div v-if="mode === 'srs'" class="mb-6 h-1 overflow-hidden rounded-full bg-surface-2">
      <div class="h-full rounded-full bg-accent transition-all duration-500" :style="{ width: `${progressPct}%` }" />
    </div>

    <template v-if="current">
      <FlashCard
        :key="current.id"
        :card="current"
        :state="progress.cards[current.id]"
        :flipped="flipped"
        @flip="flipped = true"
        @answer="answer"
      />

      <div class="mt-6 grid grid-cols-2 gap-3">
        <template v-if="flipped">
          <button class="btn h-14 bg-bad/12 text-bad hover:bg-bad/18" @click="answer(false)">
            Didn't know <span class="kbd hidden border-bad/30 text-bad/80 sm:inline">←</span>
          </button>
          <button class="btn h-14 bg-good/14 text-good hover:bg-good/20" @click="answer(true)">
            Knew it <span class="kbd hidden border-good/30 text-good/80 sm:inline">→</span>
          </button>
        </template>
        <button v-else class="btn-primary col-span-2 h-14" @click="flipped = true">Show answer</button>
      </div>

      <div class="mt-5 flex items-center justify-between text-[13px] text-ink-3">
        <span class="tabular-nums">
          Session: {{ done }} · {{ done ? Math.round((right / done) * 100) : 0 }}% known
        </span>
        <button v-if="done" class="hover:text-ink-2" @click="undo">Undo <span class="kbd">U</span></button>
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
  </div>
</template>
