<script setup lang="ts">
import { computed } from 'vue'
import { cards, now, progress, tick } from '@/lib/app'
import { counts } from '@/lib/scheduler'

withDefaults(defineProps<{ legend?: boolean }>(), { legend: true })

/** Progress through the whole deck (filters ignored): mastered and learning cards out of all of them. */
const c = computed(() => {
  void tick.value
  return counts(cards.value, progress.value, now())
})
const pct = (n: number) => (c.value.total ? (n / c.value.total) * 100 : 0)
const studied = computed(() => c.value.mastered + c.value.learning)
</script>

<template>
  <div class="flex flex-col gap-2 text-[13px]">
    <div class="flex items-baseline justify-between gap-3">
      <span class="text-ink-2">
        <span class="font-medium text-ink tabular-nums">{{ studied }}</span> of {{ c.total }} studied
      </span>
      <span class="tabular-nums text-ink-2">
        <span class="font-medium text-ink">{{ c.fresh }}</span> still to learn
      </span>
    </div>
    <div
      class="flex h-2 overflow-hidden rounded-full bg-surface-2"
      role="img"
      :aria-label="`${c.mastered} mastered, ${c.learning} learning, ${c.fresh} not started, out of ${c.total} cards`"
    >
      <div class="h-full bg-good transition-all duration-500" :style="{ width: `${pct(c.mastered)}%` }" />
      <div class="h-full bg-warn transition-all duration-500" :style="{ width: `${pct(c.learning)}%` }" />
    </div>
    <div v-if="legend" class="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-3">
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-good" />{{ c.mastered }} mastered</span>
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-warn" />{{ c.learning }} learning</span>
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-surface-2 ring-1 ring-line" />{{ c.fresh }} not started</span>
    </div>
  </div>
</template>
