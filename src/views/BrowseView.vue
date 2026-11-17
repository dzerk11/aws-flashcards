<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Card, CardState } from '@/types'
import { cards, deck, filter, progress } from '@/lib/app'
import { isWeak, MASTERED_STEP } from '@/lib/scheduler'
import { sourcePage } from '@/lib/source'
import { go } from '@/lib/router'
import SourceSheet from '@/components/SourceSheet.vue'

// Read every card of a topic, like a cheat sheet: question, answer, and on tap the Why and the guide page.
type Status = 'all' | 'new' | 'learning' | 'mastered' | 'weak'
const STATUSES: { id: Status; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'Not seen' },
  { id: 'learning', label: 'Learning' },
  { id: 'mastered', label: 'Mastered' },
  { id: 'weak', label: 'Weak' },
]
const KEY = 'flashcards:browse'

function readSaved(): { topic?: string; answers?: boolean } {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}
const saved = readSaved()
const topics = computed(() => deck.value?.topics ?? [])
const topic = ref<string>(
  filter.topics.length === 1 ? filter.topics[0] : saved.topic && topics.value.includes(saved.topic) ? saved.topic : topics.value[0] ?? '',
)
const status = ref<Status>('all')
const query = ref('')
const showAnswers = ref(saved.answers ?? true)
const open = ref<Set<string>>(new Set())
const sourceFor = ref<Card | null>(null)

watch([topic, showAnswers], () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ topic: topic.value, answers: showAnswers.value }))
  } catch {
    /* ignore */
  }
  open.value = new Set()
  scrollTo({ top: 0 })
})

const stateOf = (c: Card): CardState | undefined => progress.value.cards[c.id]
function statusOf(c: Card): Exclude<Status, 'all' | 'weak'> {
  const s = stateOf(c)
  if (!s) return 'new'
  return s.step >= MASTERED_STEP ? 'mastered' : 'learning'
}

const inTopic = computed(() => cards.value.filter((c) => c.topic === topic.value))
const countBy = computed(() => {
  const n = { all: inTopic.value.length, new: 0, learning: 0, mastered: 0, weak: 0 }
  for (const c of inTopic.value) {
    n[statusOf(c)]++
    if (isWeak(stateOf(c))) n.weak++
  }
  return n
})
const topicCount = (t: string) => cards.value.filter((c) => c.topic === t).length

const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  const base = q ? cards.value : inTopic.value // a search looks across all topics
  return base.filter((c) => {
    if (status.value === 'weak' ? !isWeak(stateOf(c)) : status.value !== 'all' && statusOf(c) !== status.value) return false
    return !q || `${c.front} ${c.back} ${c.why ?? ''}`.toLowerCase().includes(q)
  })
})

function toggle(id: string) {
  const next = new Set(open.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  open.value = next
}

const badge = (c: Card) => {
  const s = statusOf(c)
  if (isWeak(stateOf(c))) return { label: 'Weak', cls: 'bg-bad/10 text-bad' }
  if (s === 'mastered') return { label: 'Mastered', cls: 'bg-good/10 text-good' }
  if (s === 'learning') return { label: 'Learning', cls: 'bg-warn/10 text-warn' }
  return { label: 'Not seen', cls: 'bg-surface-2 text-ink-3' }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !sourceFor.value && document.activeElement?.tagName !== 'INPUT') go('home')
}
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-1 flex-col lg:pt-6">
    <div class="mb-4 flex items-center justify-between gap-3 pt-2 text-[13px] text-ink-2">
      <button class="flex items-center gap-1 font-medium text-accent" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <span class="font-medium">Browse cards</span>
      <span class="tabular-nums">{{ shown.length }} shown</span>
    </div>

    <!-- Topic picker: a scrollable row of chips -->
    <div class="-mx-4 mb-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div class="flex w-max gap-2 pb-1 sm:w-auto sm:flex-wrap">
        <button
          v-for="t in topics"
          :key="t"
          class="shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition"
          :class="t === topic && !query ? 'bg-accent text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'"
          @click="(topic = t), (query = '')"
        >
          {{ t }} <span class="tabular-nums opacity-70">{{ topicCount(t) }}</span>
        </button>
      </div>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        v-model="query"
        type="search"
        placeholder="Search all cards…"
        class="h-10 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-[14px] outline-none focus:border-accent"
      />
      <div class="flex max-w-full overflow-x-auto rounded-full bg-surface-2 p-1 text-[12px] font-medium">
        <button
          v-for="s in STATUSES"
          :key="s.id"
          class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 transition"
          :class="status === s.id ? 'bg-surface text-ink card-shadow' : 'text-ink-2'"
          @click="status = s.id"
        >
          {{ s.label }}<span v-if="!query" class="ml-1 tabular-nums opacity-60">{{ countBy[s.id] }}</span>
        </button>
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
        <input v-model="showAnswers" type="checkbox" class="switch" />
        Answers
      </label>
    </div>

    <p v-if="query" class="mb-3 px-1 text-[13px] text-ink-3">Searching every topic for “{{ query }}”.</p>

    <ol class="flex flex-col gap-2.5">
      <li v-for="c in shown" :key="c.id">
        <button class="tile w-full p-4 text-left transition hover:brightness-[.98] sm:p-5" :aria-expanded="open.has(c.id)" @click="toggle(c.id)">
          <span class="flex items-start justify-between gap-3">
            <span class="min-w-0">
              <span v-if="query" class="mb-1 block text-[12px] font-medium text-ink-3">{{ c.topic }}</span>
              <span class="block font-semibold leading-snug">{{ c.front }}</span>
            </span>
            <span class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium" :class="badge(c).cls">{{ badge(c).label }}</span>
          </span>
          <span v-if="showAnswers || open.has(c.id)" class="mt-2 block whitespace-pre-line text-[15px] leading-relaxed text-ink">{{ c.back }}</span>
          <span v-else class="mt-2 block text-[13px] text-ink-3">Tap to show the answer</span>
          <span v-if="open.has(c.id)" class="mt-3 flex flex-col gap-2">
            <span v-if="c.why" class="block text-[14px] leading-relaxed text-ink-2"><span class="font-semibold text-accent">Why · </span>{{ c.why }}</span>
            <span class="flex flex-wrap items-center gap-1.5">
              <span v-for="t in c.tags" :key="t" class="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-3">{{ t }}</span>
              <span
                v-if="sourcePage(c, deck)"
                role="button"
                tabindex="0"
                class="ml-auto inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-3 py-1 text-[13px] font-medium text-accent hover:bg-accent/15"
                @click.stop="sourceFor = c"
                @keydown.enter.stop="sourceFor = c"
              >
                {{ c.src }}
              </span>
              <span v-else-if="c.src" class="ml-auto text-[12px] text-ink-3">{{ c.src }}</span>
            </span>
          </span>
        </button>
      </li>
    </ol>

    <p v-if="!shown.length" class="m-auto py-16 text-center text-ink-2">No cards match.</p>

    <SourceSheet :open="!!sourceFor" :page="sourceFor ? sourcePage(sourceFor, deck) : null" @close="sourceFor = null" />
  </div>
</template>
