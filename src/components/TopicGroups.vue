<script setup lang="ts">
import { computed } from 'vue'
import { CARDS, TOPIC_GROUPS } from '@/lib/deck'
import { filter, progress } from '@/lib/app'
import { MASTERED_STEP } from '@/lib/scheduler'

const stats = computed(() => {
  const m: Record<string, { total: number; mastered: number; seen: number }> = {}
  for (const c of CARDS) {
    const t = (m[c.topic] ??= { total: 0, mastered: 0, seen: 0 })
    t.total++
    const s = progress.value.cards[c.id]
    if (s) {
      t.seen++
      if (s.step >= MASTERED_STEP) t.mastered++
    }
  }
  return m
})

const custom = computed(() => filter.topics.length > 0)
const isOn = (t: string) => filter.topics.includes(t)
const groupTotal = (topics: string[]) => topics.reduce((n, t) => n + (stats.value[t]?.total ?? 0), 0)
const groupAllOn = (topics: string[]) => topics.every(isOn)

function toggle(t: string) {
  const i = filter.topics.indexOf(t)
  if (i >= 0) filter.topics.splice(i, 1)
  else filter.topics.push(t)
}

function toggleGroup(topics: string[]) {
  if (groupAllOn(topics)) {
    for (const t of topics) {
      const i = filter.topics.indexOf(t)
      if (i >= 0) filter.topics.splice(i, 1)
    }
  } else {
    for (const t of topics) if (!isOn(t)) filter.topics.push(t)
  }
}
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-[20px] font-semibold tracking-tight">Topics</h2>
        <p class="text-[13px] text-ink-2">
          {{ custom ? `${filter.topics.length} selected. Tap a topic to add or remove it.` : 'Studying every topic. Tap one to focus on it.' }}
        </p>
      </div>
      <button
        v-if="custom"
        class="rounded-full bg-surface-2 px-3.5 py-1.5 text-[13px] font-medium text-ink transition hover:brightness-95"
        @click="filter.topics.splice(0)"
      >
        Show all topics
      </button>
    </div>

    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="g in TOPIC_GROUPS" :key="g.name" class="tile overflow-hidden">
        <div class="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
          <div>
            <div class="text-[12px] font-semibold uppercase tracking-wide text-ink-2">{{ g.name }}</div>
            <div class="text-[12px] text-ink-3 tabular-nums">{{ groupTotal(g.topics) }} cards</div>
          </div>
          <button
            class="rounded-full px-2.5 py-1 text-[12px] font-medium transition"
            :class="groupAllOn(g.topics) ? 'bg-accent/12 text-accent' : 'text-accent hover:bg-accent/8'"
            @click="toggleGroup(g.topics)"
          >
            {{ groupAllOn(g.topics) ? 'Remove all' : 'Select all' }}
          </button>
        </div>
        <ul class="divide-y divide-line">
          <li v-for="t in g.topics" :key="t">
            <button
              class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2/60"
              :class="custom && !isOn(t) ? 'opacity-55 hover:opacity-100' : ''"
              :aria-pressed="isOn(t)"
              @click="toggle(t)"
            >
              <span
                class="grid h-5 w-5 shrink-0 place-items-center rounded-full border transition"
                :class="isOn(t) ? 'border-accent bg-accent text-white' : 'border-line'"
              >
                <svg v-if="isOn(t)" viewBox="0 0 16 16" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[15px] font-medium">{{ t }}</span>
                <span class="mt-1 block h-1 overflow-hidden rounded-full bg-surface-2">
                  <span
                    class="block h-full rounded-full bg-good transition-all"
                    :style="{ width: `${stats[t] ? (stats[t].mastered / stats[t].total) * 100 : 0}%` }"
                  />
                </span>
              </span>
              <span class="w-14 shrink-0 text-right text-[12px] tabular-nums text-ink-3">
                {{ stats[t]?.mastered ?? 0 }}/{{ stats[t]?.total ?? 0 }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>
    <p class="text-[12px] text-ink-3">Green bar and count: cards mastered out of the topic's total.</p>
  </section>
</template>
