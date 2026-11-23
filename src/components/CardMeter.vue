<script setup lang="ts">
import { computed } from 'vue'
import type { CardState } from '@/types'
import { deck, now, tick } from '@/lib/app'
import { isWeak } from '@/lib/scheduler'

// The card's progress: one segment per step of the deck's review ladder, plus its history and next review.
const props = withDefaults(defineProps<{ state?: CardState; detail?: boolean }>(), { detail: false })

const schedule = computed(() => deck.value?.schedule)
const steps = computed(() => schedule.value?.delays.length ?? 3)
const mastered = computed(() => !!props.state && props.state.step >= (schedule.value?.masteredStep ?? 3))
const color = computed(() => {
  const s = props.state
  if (!s) return ''
  if (mastered.value) return 'bg-good'
  if (isWeak(s) || s.step === 0) return 'bg-bad'
  return 'bg-warn'
})
const label = computed(() => {
  const s = props.state
  if (!s) return { text: 'New', cls: 'text-accent' }
  if (mastered.value) return { text: 'Mastered', cls: 'text-good-ink' }
  if (isWeak(s)) return { text: 'Weak', cls: 'text-bad-ink' }
  return { text: 'Learning', cls: s.step === 0 ? 'text-bad-ink' : 'text-warn-ink' }
})

function span(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h`
  const d = Math.round(h / 24)
  if (d < 14) return `${d} day${d === 1 ? '' : 's'}`
  if (d < 60) return `${Math.round(d / 7)} weeks`
  return `${Math.round(d / 30)} months`
}
const history = computed(() => {
  void tick.value
  const s = props.state
  if (!s) return 'Not seen yet'
  const next = s.dueAt - now()
  return `${s.right} ✓ ${s.wrong} ✗ · ${next <= 0 ? 'due now' : `next in ${span(next)}`}`
})
</script>

<template>
  <div class="flex min-w-0 flex-col items-end gap-1">
    <div class="flex items-center gap-2">
      <span class="text-[13px] font-medium" :class="label.cls">{{ label.text }}</span>
      <span class="flex gap-0.5" :aria-label="`Step ${state?.step ?? 0} of ${steps}`">
        <span v-for="i in steps" :key="i" class="h-1.5 w-3 rounded-full" :class="state && i <= state.step ? color : 'bg-surface-2'" />
      </span>
    </div>
    <span v-if="detail" class="text-[12px] tabular-nums text-ink-3">{{ history }}</span>
  </div>
</template>
