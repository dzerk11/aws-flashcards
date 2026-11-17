<script setup lang="ts">
import { computed, ref } from 'vue'
import { cards, deck, decks, filter, now, progress, tick } from '@/lib/app'
import { counts, dayKey, filterCards, newCardPace, nextSrs, streak } from '@/lib/scheduler'
import { go } from '@/lib/router'
import TopicGroups from '@/components/TopicGroups.vue'
import DeckPicker from '@/components/DeckPicker.vue'
import DeckProgress from '@/components/DeckProgress.vue'
import { filterPractice, practiceScore } from '@/lib/practice'

const pool = computed(() => filterCards(cards.value, progress.value, filter))
const c = computed(() => {
  void tick.value
  return counts(pool.value, progress.value, now())
})
const today = computed(() => {
  void tick.value
  const d = progress.value.days[dayKey(now())]
  return d ? d.right + d.wrong : 0
})
const days = computed(() => streak(progress.value, now()))
const nextIn = computed(() => {
  void tick.value
  if (c.value.due || c.value.fresh) return null
  const r = nextSrs(pool.value, progress.value, now())
  if (r.card || r.nextDueAt === null) return null
  const min = Math.max(1, Math.ceil((r.nextDueAt - now()) / 60_000))
  return min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} d`
})
const examDays = computed<number | null>(() => {
  void tick.value
  if (!deck.value?.examDate) return null
  const exam = new Date(deck.value.examDate).getTime()
  if (Number.isNaN(exam)) return null
  return Math.max(0, Math.ceil((exam - now()) / 86_400_000))
})
// Daily target for new cards, across the whole deck (filters ignored), so every card is seen before the exam.
const pace = computed(() => {
  void tick.value
  if (!deck.value?.examDate) return null
  const exam = new Date(deck.value.examDate).getTime()
  if (Number.isNaN(exam) || exam < now()) return null
  return newCardPace(cards.value, progress.value, now(), exam)
})
const paceTarget = computed(() =>
  pace.value?.target.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }),
)
const headline = computed(() => {
  const parts: string[] = []
  if (examDays.value !== null) {
    parts.push(examDays.value > 0 ? `${examDays.value} day${examDays.value === 1 ? '' : 's'} to the exam` : 'Exam day. You’ve got this.')
  }
  parts.push(`${today.value} answered today`)
  if (days.value > 1) parts.push(`🔥 ${days.value}-day streak`)
  return parts.join(' · ')
})
const decksOpen = ref(false)

const metrics = computed(() => [
  { label: 'Due now', value: c.value.due, cls: 'text-bad' },
  { label: 'New', value: c.value.fresh, cls: 'text-accent' },
  { label: 'Learning', value: c.value.learning, cls: 'text-warn' },
  { label: 'Mastered', value: c.value.mastered, cls: 'text-good' },
])

const practice = computed(() => {
  const all = deck.value?.practice ?? []
  const qs = filterPractice(all, filter)
  return { all: all.length, ...practiceScore(qs, progress.value.practice) }
})
const practiceSummary = computed(() => {
  const p = practice.value
  if (!p.total) return 'No questions for these topics yet'
  if (!p.answered) return `${p.total} questions in the style of the real exam`
  return `${p.answered} of ${p.total} answered · ${Math.round((p.right / p.answered) * 100)}% right`
})

const topicsOpen = ref(false)

const filtered = computed(() => filter.topics.length > 0 || filter.weakOnly || filter.highYield)
const highYieldTopics = computed(() => [...new Set(cards.value.filter((c) => c.highYield).map((c) => c.topic))])
const scope = computed(() => {
  const parts: string[] = []
  parts.push(filter.topics.length ? `${filter.topics.length} topic${filter.topics.length === 1 ? '' : 's'}` : 'All topics')
  if (filter.highYield) parts.push('high-yield')
  if (filter.weakOnly) parts.push('weak cards')
  return parts.join(' · ')
})
const topicSummary = computed(() => {
  const t = filter.topics
  if (!t.length) return 'All topics'
  return t.length <= 2 ? t.join(', ') : `${t.slice(0, 2).join(', ')} +${t.length - 2}`
})

function resetFilters() {
  filter.topics.splice(0)
  filter.weakOnly = false
  filter.highYield = false
}
</script>

<template>
  <div class="flex flex-col gap-8 pt-4 lg:gap-10 lg:pt-8">
    <!-- Heading -->
    <header>
      <p class="text-[13px] font-medium uppercase tracking-wide text-ink-3">{{ headline }}</p>
      <div class="mt-1 flex flex-wrap items-end gap-x-4 gap-y-2">
        <h1 class="text-[34px] font-bold leading-tight tracking-tight lg:text-[44px]">{{ deck?.name }}</h1>
        <button
          v-if="decks.length > 1"
          class="mb-1.5 inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-medium text-ink transition hover:brightness-95"
          @click="decksOpen = true"
        >
          Change deck
          <svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 7.5 5 5 5-5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
    </header>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
      <!-- Study card -->
      <section class="tile flex flex-col gap-5 p-5 sm:p-6">
        <div class="grid grid-cols-4 divide-x divide-line">
          <div v-for="m in metrics" :key="m.label" class="px-2 text-center first:pl-0 last:pr-0">
            <div class="text-[26px] font-semibold tabular-nums tracking-tight sm:text-[32px]" :class="m.cls">{{ m.value }}</div>
            <div class="text-[12px] text-ink-2 sm:text-[13px]">{{ m.label }}</div>
          </div>
        </div>

        <DeckProgress :legend="false" />

        <div v-if="pace" class="-mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-surface-2 px-4 py-3 text-[13px]">
          <template v-if="pace.left">
            <span class="text-ink-2">
              <span class="font-medium text-ink">{{ pace.perDay }} new cards a day</span> to see every card by {{ paceTarget }}
            </span>
            <span class="tabular-nums" :class="pace.today >= pace.perDay ? 'font-medium text-good' : 'text-ink-2'">
              Today {{ pace.today }} / {{ pace.perDay }}<template v-if="pace.today >= pace.perDay"> ✓</template>
            </span>
          </template>
          <span v-else class="text-ink-2">You’ve seen every card. Now focus on due reviews and weak cards.</span>
        </div>

        <div class="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <button class="btn-primary h-14 text-[17px]" :disabled="!pool.length" @click="go('study')">
            <template v-if="c.due || c.fresh">Study · {{ c.due }} due<template v-if="c.fresh">, {{ c.fresh }} new</template></template>
            <template v-else-if="nextIn">All caught up · next in {{ nextIn }}</template>
            <template v-else>Study</template>
          </button>
          <button class="btn-soft h-14 text-[17px]" :disabled="!pool.length" @click="go('random')">
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>
            Random
          </button>
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-line pt-4 text-[13px]">
          <span class="text-ink-2">
            <span class="font-medium text-ink tabular-nums">{{ pool.length }}</span> of {{ cards.length }} cards · {{ scope }}
          </span>
          <button v-if="filtered" class="shrink-0 font-medium text-accent hover:underline" @click="resetFilters">Reset filters</button>
        </div>
      </section>

      <!-- Filters -->
      <section class="flex flex-col gap-3">
        <template v-if="practice.all">
          <h2 class="px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Exam practice</h2>
          <button class="tile flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:brightness-[.98]" @click="go('practice')">
            <span class="min-w-0">
              <span class="block font-medium">Scenario questions</span>
              <span class="block text-[13px] text-ink-2">{{ practiceSummary }}</span>
            </span>
            <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </template>
        <button class="tile flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:brightness-[.98]" @click="go('browse')">
          <span class="min-w-0">
            <span class="block font-medium">Browse cards</span>
            <span class="block text-[13px] text-ink-2">Read every card by topic, with answers</span>
          </span>
          <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <h2 class="mt-3 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Filters</h2>
        <div class="tile divide-y divide-line">
          <button class="flex w-full items-center justify-between gap-4 px-5 py-4 text-left" @click="topicsOpen = true">
            <span class="min-w-0">
              <span class="block font-medium">Topics</span>
              <span class="block truncate text-[13px] text-ink-2">{{ topicSummary }}</span>
            </span>
            <span class="flex shrink-0 items-center gap-1 text-[13px] text-ink-3">
              <span v-if="filter.topics.length" class="rounded-full bg-accent/12 px-2 py-0.5 font-medium text-accent tabular-nums">{{ filter.topics.length }}</span>
              <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </span>
          </button>
          <label v-if="deck?.hasHighYield" class="flex cursor-pointer items-center justify-between gap-4 px-5 py-4">
            <span class="min-w-0">
              <span class="block font-medium">High-yield topics</span>
              <span class="block text-[13px] text-ink-2" :title="highYieldTopics.join(', ')">
                The {{ highYieldTopics.length }} most-tested topics, without low-priority cards
              </span>
            </span>
            <input v-model="filter.highYield" type="checkbox" class="switch" />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-4 px-5 py-4">
            <span>
              <span class="block font-medium">Weak cards</span>
              <span class="block text-[13px] text-ink-2">Missed at least as often as known</span>
            </span>
            <input v-model="filter.weakOnly" type="checkbox" class="switch" />
          </label>
        </div>
        <p class="hidden px-1 text-[12px] text-ink-3 sm:block">
          <span class="kbd">Space</span> flip · <span class="kbd">←</span> didn't know ·
          <span class="kbd">→</span> knew it · <span class="kbd">U</span> undo · <span class="kbd">G</span> source page
        </p>
      </section>
    </div>

    <TopicGroups :open="topicsOpen" @close="topicsOpen = false" />
    <DeckPicker :open="decksOpen" @close="decksOpen = false" />
  </div>
</template>
