<script setup lang="ts">
import { computed } from 'vue'
import { cards, deck, filter, masteredStep, progress } from '@/lib/app'
import Sheet from './Sheet.vue'

// Pick the topics (AWS) or levels (vocabulary) to study. None picked means all of them.
defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const stats = computed(() => {
  const m: Record<string, { total: number; mastered: number; learning: number }> = {}
  for (const c of cards.value) {
    const t = (m[c.topic] ??= { total: 0, mastered: 0, learning: 0 })
    t.total++
    const s = progress.value.cards[c.id]
    if (s) {
      if (s.step >= masteredStep.value) t.mastered++
      else t.learning++
    }
  }
  return m
})
const pct = (t: string, k: 'mastered' | 'learning') => (stats.value[t] ? (stats.value[t][k] / stats.value[t].total) * 100 : 0)

const custom = computed(() => filter.topics.length > 0)
const vocab = computed(() => deck.value?.kind === 'vocab')
const noun = computed(() => (vocab.value ? 'level' : 'topic'))
const groups = computed(() => deck.value?.topicGroups ?? [])
const isOn = (t: string) => filter.topics.includes(t)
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
    :title="vocab ? 'Levels' : 'Topics'"
    :subtitle="custom ? `${filter.topics.length} selected` : `All ${noun}s. Tap one to focus on it.`"
    :wide="groups.length > 1"
    @close="emit('close')"
  >
    <template #actions>
      <button v-if="custom" class="btn-ghost btn-sm" @click="filter.topics.splice(0)">Show all</button>
    </template>

    <div v-if="deck?.hasHighYield" class="list-group mb-6">
      <label class="list-row-btn">
        <span class="min-w-0 flex-1">
          <span class="block font-medium">{{ deck.highYieldLabel }} only</span>
          <span class="block text-[13px] text-ink-2">The most-tested topics, without low-priority cards</span>
        </span>
        <input v-model="filter.highYield" type="checkbox" class="switch" />
      </label>
    </div>

    <div class="grid items-start gap-6" :class="groups.length > 1 ? 'sm:grid-cols-2 lg:grid-cols-3' : ''">
      <section v-for="g in groups" :key="g.name" class="flex flex-col gap-2">
        <div class="flex h-7 items-center justify-between gap-2">
          <h3 class="section-label">{{ g.name }}</h3>
          <button class="btn-plain btn-xs" @click="toggleGroup(g.topics)">
            {{ groupAllOn(g.topics) ? 'Clear' : 'Select all' }}
          </button>
        </div>
        <div class="list-group">
          <button v-for="t in g.topics" :key="t" class="list-row-btn" :aria-pressed="isOn(t)" @click="toggle(t)">
            <span
              class="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-[1.5px] transition"
              :class="isOn(t) ? 'border-accent bg-accent text-white' : 'border-ink-3/60'"
            >
              <svg v-if="isOn(t)" viewBox="0 0 16 16" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[15px] font-medium">{{ t }}</span>
              <span class="mt-1.5 flex h-1 overflow-hidden rounded-full bg-surface-2">
                <span class="block h-full bg-good transition-all" :style="{ width: `${pct(t, 'mastered')}%` }" />
                <span class="block h-full bg-warn transition-all" :style="{ width: `${pct(t, 'learning')}%` }" />
              </span>
            </span>
            <span class="w-16 shrink-0 text-right text-[13px] tabular-nums text-ink-3">{{ stats[t]?.mastered ?? 0 }}/{{ stats[t]?.total ?? 0 }}</span>
          </button>
        </div>
      </section>
    </div>
    <p class="mt-4 px-4 text-[12px] text-ink-3">Green: mastered · yellow: learning · number: mastered out of total</p>
  </Sheet>
</template>
