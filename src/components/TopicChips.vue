<script setup lang="ts">
import { computed } from 'vue'
import { CARDS, TOPICS } from '@/lib/deck'
import { filter } from '@/lib/app'

const countByTopic = computed(() => {
  const m: Record<string, number> = {}
  for (const c of CARDS) m[c.topic] = (m[c.topic] ?? 0) + 1
  return m
})

function toggle(t: string) {
  const i = filter.topics.indexOf(t)
  if (i >= 0) filter.topics.splice(i, 1)
  else filter.topics.push(t)
}
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <button
      class="rounded-full px-3.5 py-1.5 text-[13px] font-medium transition"
      :class="filter.topics.length === 0 ? 'bg-ink text-bg' : 'bg-surface text-ink-2 card-shadow hover:text-ink'"
      @click="filter.topics.splice(0)"
    >
      All topics
    </button>
    <button
      v-for="t in TOPICS"
      :key="t"
      class="rounded-full px-3.5 py-1.5 text-[13px] font-medium transition"
      :class="filter.topics.includes(t) ? 'bg-accent text-white' : 'bg-surface text-ink-2 card-shadow hover:text-ink'"
      @click="toggle(t)"
    >
      {{ t }} <span class="opacity-60 tabular-nums">{{ countByTopic[t] }}</span>
    </button>
  </div>
</template>
