<script setup lang="ts">
import { computed } from 'vue'
import { cards, deck, filter, filtered, masteredStep, now, progress, tick } from '@/lib/app'
import { counts, filterCards, type Counts } from '@/lib/scheduler'

// compact: only the bar for the cards in play (with the filter's name when filtered); no counts or legend.
const props = withDefaults(defineProps<{ legend?: boolean; compact?: boolean }>(), { legend: true, compact: false })

/**
 * Progress through the deck: mastered and learning cards out of all of them. When filters are on,
 * a bar for the filtered cards comes first, and the whole-deck bar stays underneath for context.
 */

const filterLabel = computed(() => {
  const parts: string[] = []
  if (filter.highYield) parts.push(deck.value?.highYieldLabel ?? 'High-yield')
  if (filter.tags.length === 1) parts.push(deck.value?.tags?.find((t) => t.id === filter.tags[0])?.label ?? filter.tags[0])
  else if (filter.tags.length > 1) parts.push(`${filter.tags.length} tags`)
  if (filter.topics.length && filter.topics.length <= 2) parts.push(filter.topics.join(', '))
  else if (filter.topics.length > 2) parts.push(`${filter.topics.length} ${deck.value?.kind === 'vocab' ? 'levels' : 'topics'}`)
  if (filter.weakOnly) parts.push('Weak cards')
  return parts.join(' · ')
})

interface Bar {
  label: string | null
  c: Counts
  primary: boolean
}

const bars = computed<Bar[]>(() => {
  void tick.value
  const whole = counts(cards.value, progress.value, now(), masteredStep.value)
  if (!filtered.value) return [{ label: null, c: whole, primary: true }]
  const scoped = counts(filterCards(cards.value, progress.value, filter), progress.value, now(), masteredStep.value)
  const primary = { label: filterLabel.value, c: scoped, primary: true }
  return props.compact ? [primary] : [primary, { label: 'Whole deck', c: whole, primary: false }]
})
const legendCounts = computed(() => bars.value[0].c)

const pct = (c: Counts, n: number) => (c.total ? (n / c.total) * 100 : 0)
const studied = (c: Counts) => c.mastered + c.learning
</script>

<template>
  <div class="flex flex-col gap-2 text-[13px]">
    <div v-for="b in bars" :key="b.label ?? 'deck'" class="flex flex-col gap-2" :class="b.primary ? '' : 'opacity-70'">
      <div v-if="compact && b.label" class="flex items-baseline justify-between gap-3 text-[12px] text-ink-3">
        <span class="min-w-0 truncate"><span class="font-medium text-accent">{{ b.label }}</span> · {{ studied(b.c) }} of {{ b.c.total }} studied</span>
        <span class="shrink-0 tabular-nums">{{ b.c.mastered }} mastered</span>
      </div>
      <template v-else-if="compact" />
      <div v-else class="flex items-baseline justify-between gap-3">
        <span class="min-w-0 truncate text-ink-2">
          <span v-if="b.label" class="font-medium" :class="b.primary ? 'text-accent' : 'text-ink-2'">{{ b.label }} · </span>
          <span class="font-medium text-ink tabular-nums">{{ studied(b.c) }}</span> of {{ b.c.total }} studied
        </span>
        <span class="shrink-0 tabular-nums text-ink-2">
          <span class="font-medium text-ink">{{ b.c.fresh }}</span> still to learn
        </span>
      </div>
      <div
        class="flex overflow-hidden rounded-full bg-surface-2"
        :class="b.primary ? 'h-2' : 'h-1.5'"
        role="img"
        :aria-label="`${b.label ?? 'Deck'}: ${b.c.mastered} mastered, ${b.c.learning} learning, ${b.c.fresh} not started, out of ${b.c.total} cards`"
      >
        <div class="h-full bg-good transition-all duration-500" :style="{ width: `${pct(b.c, b.c.mastered)}%` }" />
        <div class="h-full bg-warn transition-all duration-500" :style="{ width: `${pct(b.c, b.c.learning)}%` }" />
      </div>
    </div>
    <div v-if="legend && !compact" class="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-3">
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-good" />{{ legendCounts.mastered }} mastered</span>
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-warn" />{{ legendCounts.learning }} learning</span>
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-surface-2 ring-1 ring-line" />{{ legendCounts.fresh }} not started</span>
      <span v-if="bars.length > 1" class="text-ink-3">({{ filterLabel }})</span>
    </div>
  </div>
</template>
