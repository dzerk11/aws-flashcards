<script setup lang="ts">
import { computed } from 'vue'
import { cards, deck, filter, progress } from '@/lib/app'
import { MASTERED_STEP } from '@/lib/scheduler'
import Sheet from './Sheet.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const stats = computed(() => {
  const m: Record<string, { total: number; mastered: number; learning: number }> = {}
  for (const c of cards.value) {
    const t = (m[c.topic] ??= { total: 0, mastered: 0, learning: 0 })
    t.total++
    const s = progress.value.cards[c.id]
    if (s) {
      if (s.step >= MASTERED_STEP) t.mastered++
      else t.learning++
    }
  }
  return m
})
const pct = (t: string, k: 'mastered' | 'learning') => (stats.value[t] ? (stats.value[t][k] / stats.value[t].total) * 100 : 0)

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
  <Sheet
    :open="open"
    title="Topics"
    :subtitle="custom ? `${filter.topics.length} selected. Tap a topic to add or remove it.` : 'Studying every topic. Tap one to focus on it.'"
    wide
    @close="emit('close')"
  >
    <template #actions>
      <button
        v-if="custom"
        class="rounded-full bg-surface-2 px-3.5 py-1.5 text-[13px] font-medium text-ink transition hover:brightness-95"
        @click="filter.topics.splice(0)"
      >
        Show all
      </button>
    </template>
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="g in deck?.topicGroups ?? []" :key="g.name" class="tile overflow-hidden">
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
                <span class="mt-1 flex h-1 overflow-hidden rounded-full bg-surface-2">
                  <span class="block h-full bg-good transition-all" :style="{ width: `${pct(t, 'mastered')}%` }" />
                  <span class="block h-full bg-warn transition-all" :style="{ width: `${pct(t, 'learning')}%` }" />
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
    <p class="mt-3 text-[12px] text-ink-3">Bar: green = mastered, yellow = learning. Count: cards mastered out of the topic's total.</p>
  </Sheet>
</template>
