<script setup lang="ts">
import { computed } from 'vue'
import { CARDS } from '@/lib/deck'
import { filter, now, progress, tick } from '@/lib/app'
import { counts, dayKey, filterCards, nextSrs, streak } from '@/lib/scheduler'
import { go } from '@/lib/router'
import TopicChips from '@/components/TopicChips.vue'

const pool = computed(() => filterCards(CARDS, progress.value, filter))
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
const examDays = computed(() => {
  void tick.value
  const exam = new Date(2026, 10, 20, 9, 0, 0).getTime()
  return Math.max(0, Math.ceil((exam - now()) / 86_400_000))
})

const tiles = computed(() => [
  { label: 'Due now', value: c.value.due, cls: 'text-bad' },
  { label: 'New', value: c.value.fresh, cls: 'text-accent' },
  { label: 'Learning', value: c.value.learning, cls: 'text-warn' },
  { label: 'Mastered', value: c.value.mastered, cls: 'text-good' },
])
</script>

<template>
  <div class="grid gap-6 pt-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10 lg:pt-8">
    <div class="flex flex-col gap-6">
    <section>
      <p class="text-[13px] font-medium uppercase tracking-wide text-ink-3">
        {{ examDays > 0 ? `${examDays} day${examDays === 1 ? '' : 's'} to the exam` : 'Exam day. You’ve got this.' }}
        · {{ today }} today<template v-if="days > 1"> · 🔥 {{ days }}-day streak</template>
      </p>
      <h1 class="mt-1 text-[34px] font-bold leading-tight tracking-tight lg:text-[44px]">Solutions Architect</h1>
    </section>

    <section class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div v-for="t in tiles" :key="t.label" class="tile px-5 py-4">
        <div class="text-[30px] font-semibold tabular-nums tracking-tight lg:text-[36px]" :class="t.cls">{{ t.value }}</div>
        <div class="text-[13px] text-ink-2">{{ t.label }}</div>
      </div>
    </section>

    <section class="grid gap-3 sm:grid-cols-[2fr_1fr]">
      <button class="btn-primary h-16 text-[17px]" :disabled="!pool.length" @click="go('study')">
        <template v-if="c.due || c.fresh">Study · {{ c.due }} due<template v-if="c.fresh">, {{ c.fresh }} new</template></template>
        <template v-else-if="nextIn">All caught up · next in {{ nextIn }}</template>
        <template v-else>Study</template>
      </button>
      <button class="btn-soft h-16 text-[17px]" :disabled="!pool.length" @click="go('random')">
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>
        Random
      </button>
    </section>
    </div>

    <section class="flex flex-col gap-3 lg:pt-[52px]">
      <div class="flex items-center justify-between">
        <h2 class="text-[20px] font-semibold tracking-tight">Focus</h2>
        <span class="text-[13px] text-ink-3 tabular-nums">{{ pool.length }} of {{ CARDS.length }} cards</span>
      </div>
      <div class="tile divide-y divide-line">
        <label class="flex cursor-pointer items-center justify-between px-5 py-3.5">
          <span>
            <span class="block font-medium">Numbers only</span>
            <span class="block text-[13px] text-ink-2">Limits, throughput, timeouts, retention</span>
          </span>
          <input v-model="filter.numbersOnly" type="checkbox" class="switch" />
        </label>
        <label class="flex cursor-pointer items-center justify-between px-5 py-3.5">
          <span>
            <span class="block font-medium">Weak cards</span>
            <span class="block text-[13px] text-ink-2">Missed at least as often as known</span>
          </span>
          <input v-model="filter.weakOnly" type="checkbox" class="switch" />
        </label>
      </div>
      <TopicChips />
    </section>

    <p class="pb-2 text-center text-[12px] text-ink-3 lg:col-span-2">
      <span class="kbd">Space</span> reveal · <span class="kbd">←</span>/<span class="kbd">J</span> didn't know ·
      <span class="kbd">→</span>/<span class="kbd">K</span> knew it · <span class="kbd">U</span> undo
    </p>
  </div>
</template>

<style scoped>
.switch {
  appearance: none;
  position: relative;
  width: 51px;
  height: 31px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--surface-2);
  transition: background 0.2s;
  cursor: pointer;
}
.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 27px;
  height: 27px;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.2);
  transition: transform 0.2s;
}
.switch:checked {
  background: var(--good);
}
.switch:checked::after {
  transform: translateX(20px);
}
</style>
