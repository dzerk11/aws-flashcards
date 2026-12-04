<script setup lang="ts">
import { computed, ref } from 'vue'
import { cards, deck, filter, filtered, masteredStep, now, prefs, progress, sayAvailable, tick } from '@/lib/app'
import type { Direction } from '@/types'
import { counts, dayKey, filterCards, newCardPace, nextSrs, streak } from '@/lib/scheduler'
import { go } from '@/lib/router'
import TopicGroups from '@/components/TopicGroups.vue'
import DeckProgress from '@/components/DeckProgress.vue'
import TagSheet from '@/components/TagSheet.vue'
import StudySettingsSheet from '@/components/StudySettingsSheet.vue'
import { filterPractice, practiceScore } from '@/lib/practice'

const pool = computed(() => filterCards(cards.value, progress.value, filter))
const c = computed(() => {
  void tick.value
  return counts(pool.value, progress.value, now(), masteredStep.value)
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
  // After the exam day the countdown goes away.
  if (Number.isNaN(exam) || now() > exam + 86_400_000) return null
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
const dateLabel = computed(() => {
  void tick.value
  return new Date(now()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
})
/** "12 due · 30 new", leaving out what is zero. */
const studyDetail = computed(() =>
  [c.value.due && `${c.value.due} due`, c.value.fresh && `${c.value.fresh} new`].filter(Boolean).join(' · '),
)
const unit = computed(() => (deck.value?.kind === 'vocab' ? 'word' : 'card'))
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** What matters most right now, as the page title. */
const title = computed(() => {
  if (!pool.value.length) return 'Nothing matches your filters'
  if (c.value.due) return `${plural(c.value.due, unit.value)} to review`
  if (c.value.fresh) return today.value ? 'Reviews done. Keep going?' : `Ready for new ${unit.value}s`
  return 'All caught up'
})
/** One quiet line under the title: the date, today's answers, the streak and the exam countdown. */
const metaLine = computed(() => {
  const out = [dateLabel.value, `${today.value} answered today`]
  if (days.value > 1) out.push(`🔥 ${days.value}-day streak`)
  if (examDays.value !== null) out.push(examDays.value > 0 ? `${plural(examDays.value, 'day')} to the exam` : 'Exam day')
  return out.join(' · ')
})

const metrics = computed(() => [
  { label: 'Due', value: c.value.due, cls: 'text-bad-ink' },
  { label: 'New', value: c.value.fresh, cls: 'text-accent' },
  { label: 'Learning', value: c.value.learning, cls: 'text-warn-ink' },
  { label: 'Mastered', value: c.value.mastered, cls: 'text-good-ink' },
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
const tagsOpen = ref(false)
const settingsOpen = ref(false)

const vocab = computed(() => deck.value?.kind === 'vocab')
const tagLabel = (id: string) => deck.value?.tags?.find((t) => t.id === id)?.label ?? id
const summary = (items: string[], none: string) => (!items.length ? none : items.length <= 2 ? items.join(', ') : `${items[0]} +${items.length - 1}`)
const topicSummary = computed(() => {
  const s = summary(filter.topics, vocab.value ? 'All' : 'All topics')
  return filter.highYield ? (filter.topics.length ? `${s}, high-yield` : 'High-yield') : s
})
const tagSummary = computed(() => summary(filter.tags.map(tagLabel), 'Any'))

/* Vocabulary decks: which side of the card comes first. */
const DIRECTION: Record<Direction, string> = { definition: 'Definition', translation: 'Translation', word: 'Word' }
const settingsSummary = computed(() => {
  const rate = { 0.7: 'Slow', 0.85: 'Relaxed', 1: 'Normal', 1.15: 'Fast' }[prefs.value.rate] ?? 'Normal'
  return `${DIRECTION[prefs.value.direction]} first · ${prefs.value.autoSpeak ? 'speaks' : 'silent'}${rate === 'Normal' ? '' : ` · ${rate.toLowerCase()}`}`
})

/* Say it: the weakest sounds so far, or what it does. */
const saySummary = computed(() => {
  const weak = Object.entries(progress.value.sounds ?? {})
    .filter(([, s]) => s.n >= 3)
    .sort((a, b) => a[1].avg - b[1].avg)
    .slice(0, 2)
  return weak.length ? `Weakest: ${weak.map(([ipa, s]) => `/${ipa}/ ${Math.round(s.avg)}`).join(' · ')}` : 'Read aloud, scored sound by sound'
})

function resetFilters() {
  filter.topics.splice(0)
  filter.weakOnly = false
  filter.highYield = false
  filter.tags.splice(0)
}
</script>

<template>
  <div class="flex flex-col gap-4 pt-2 sm:gap-7 sm:pt-4 lg:gap-10 lg:pt-10">
    <!-- What matters now -->
    <header>
      <h1 class="text-[24px] font-bold leading-tight tracking-tight text-balance sm:text-[30px] lg:text-[38px]">{{ title }}</h1>
      <p class="mt-1 text-[14px] sm:mt-1.5 text-ink-2 tabular-nums first-letter:uppercase">{{ metaLine }}</p>
    </header>

    <div class="grid items-start gap-4 sm:gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-10">
      <!-- Study -->
      <section class="tile flex flex-col gap-4 p-4 sm:gap-6 sm:p-7">
        <div class="grid grid-cols-4">
          <div v-for="(m, i) in metrics" :key="m.label" class="text-center" :class="i ? 'border-l border-line' : ''">
            <div class="text-[28px] font-semibold tabular-nums tracking-tight sm:text-[32px]" :class="m.value ? m.cls : 'text-ink-3'">{{ m.value }}</div>
            <div class="text-[13px] text-ink-2">{{ m.label }}</div>
          </div>
        </div>

        <DeckProgress compact />

        <div v-if="pace" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-surface-2 px-4 py-3 text-[13px]">
          <template v-if="pace.left">
            <span class="text-ink-2"><span class="font-medium text-ink">{{ pace.perDay }} new a day</span> to see every card by {{ paceTarget }}</span>
            <span class="tabular-nums" :class="pace.today >= pace.perDay ? 'font-medium text-good-ink' : 'text-ink-2'">
              Today {{ pace.today }} / {{ pace.perDay }}<template v-if="pace.today >= pace.perDay"> ✓</template>
            </span>
          </template>
          <span v-else class="text-ink-2">You’ve seen every card. Now focus on due reviews and weak cards.</span>
        </div>

        <div class="flex gap-3">
          <button class="btn-primary btn-lg flex-1" :disabled="!pool.length" @click="go('study')">
            <template v-if="c.due || c.fresh">Study<span class="font-normal opacity-80">· {{ studyDetail }}</span></template>
            <template v-else-if="nextIn">All caught up · next in {{ nextIn }}</template>
            <template v-else>Study</template>
          </button>
          <button class="btn-soft btn-lg max-sm:btn-icon" :disabled="!pool.length" aria-label="Random order" title="Random order" @click="go('random')">
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>
            <span class="max-sm:hidden">Random</span>
          </button>
        </div>
      </section>

      <div class="flex flex-col gap-4 sm:gap-7">
        <!-- Which cards -->
        <section class="flex flex-col gap-2">
          <div class="flex h-7 items-center justify-between gap-3">
            <h2 class="section-label">Focus on</h2>
            <span class="mr-auto text-[13px] text-ink-3 tabular-nums">{{ pool.length === cards.length ? `all ${cards.length} ${unit}s` : `${pool.length} of ${cards.length} ${unit}s` }}</span>
            <button v-if="filtered" class="btn-plain btn-xs mr-1" @click="resetFilters">Reset</button>
          </div>
          <div class="list-group">
            <button class="list-row-btn" @click="topicsOpen = true">
              <span class="row-icon bg-accent/12 text-accent">
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z"/></svg>
              </span>
              <span class="flex-1 font-medium">{{ vocab ? 'Levels' : 'Topics' }}</span>
              <span class="max-w-[55%] truncate text-[15px]" :class="filter.topics.length || filter.highYield ? 'font-medium text-accent' : 'text-ink-2'">{{ topicSummary }}</span>
              <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <button v-if="deck?.tags?.length" class="list-row-btn" @click="tagsOpen = true">
              <span class="row-icon bg-[hsl(280_70%_60%/.14)] text-[hsl(280_65%_60%)]">
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9-8-8Z"/><circle cx="8.5" cy="8.5" r="1.5"/></svg>
              </span>
              <span class="flex-1 font-medium">Tags</span>
              <span class="max-w-[55%] truncate text-[15px]" :class="filter.tags.length ? 'font-medium text-accent' : 'text-ink-2'">{{ tagSummary }}</span>
              <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <label class="list-row-btn">
              <span class="row-icon bg-bad/12 text-bad-ink">
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v6M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg>
              </span>
              <span class="flex-1 font-medium">Only weak {{ unit }}s</span>
              <input v-model="filter.weakOnly" type="checkbox" class="switch" />
            </label>
          </div>
        </section>

        <!-- How the card looks (vocabulary) -->
        <section v-if="vocab" class="flex flex-col gap-2">
          <h2 class="section-label flex h-7 items-center max-sm:sr-only">Card</h2>
          <div class="list-group">
            <button class="list-row-btn" @click="settingsOpen = true">
              <span class="row-icon bg-good/14 text-good-ink">
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>
              </span>
              <span class="shrink-0 font-medium whitespace-nowrap">Card and voice</span>
              <span class="min-w-0 flex-1 truncate text-right text-[15px] text-ink-2">{{ settingsSummary }}</span>
              <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </section>

        <!-- Pronunciation (US English vocabulary) -->
        <section v-if="sayAvailable" class="flex flex-col gap-2">
          <h2 class="section-label flex h-7 items-center">Pronunciation</h2>
          <div class="list-group">
            <button class="list-row-btn" @click="go('say')">
              <span class="row-icon bg-bad/12 text-bad-ink">
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block font-medium">Say it</span>
                <span class="block truncate text-[13px] text-ink-2">{{ saySummary }}</span>
              </span>
              <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </section>

        <!-- Exam practice (AWS) -->
        <section v-if="practice.all" class="flex flex-col gap-2">
          <h2 class="section-label flex h-7 items-center">Exam practice</h2>
          <div class="list-group">
            <button class="list-row-btn" @click="go('practice')">
              <span class="row-icon bg-good/14 text-good-ink">
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11.5l2 2 4-4.5"/><rect x="4" y="3.5" width="16" height="17" rx="2.5"/></svg>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block font-medium">Scenario questions</span>
                <span class="block truncate text-[13px] text-ink-2">{{ practiceSummary }}</span>
              </span>
              <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </section>
      </div>
    </div>

    <TopicGroups :open="topicsOpen" @close="topicsOpen = false" />
    <TagSheet :open="tagsOpen" @close="tagsOpen = false" />
    <StudySettingsSheet :open="settingsOpen" @close="settingsOpen = false" />
  </div>
</template>
