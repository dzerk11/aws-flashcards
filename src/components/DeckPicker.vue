<script setup lang="ts">
import { computed } from 'vue'
import { deck, decks, selectDeck } from '@/lib/app'
import Sheet from './Sheet.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const list = computed(() => decks.value.map((d) => ({ id: d.id, name: d.name, subtitle: d.subtitle, cards: d.cards.length, topics: d.topics.length })))

async function pick(id: string) {
  await selectDeck(id)
  emit('close')
}
</script>

<template>
  <Sheet :open="open" title="Decks" subtitle="Each deck keeps its own progress and stats." @close="emit('close')">
    <ul class="tile divide-y divide-line overflow-hidden">
      <li v-for="d in list" :key="d.id">
        <button class="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface-2/60" @click="pick(d.id)">
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[16px] font-medium">{{ d.name }}</span>
            <span class="block text-[13px] text-ink-2 tabular-nums">
              <template v-if="d.subtitle">{{ d.subtitle }} · </template>{{ d.cards }} cards · {{ d.topics }} topics
            </span>
          </span>
          <span
            class="grid h-6 w-6 shrink-0 place-items-center rounded-full"
            :class="d.id === deck?.id ? 'bg-accent text-white' : 'border border-line'"
          >
            <svg v-if="d.id === deck?.id" viewBox="0 0 16 16" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
          </span>
        </button>
      </li>
    </ul>
    <p class="mt-3 text-[12px] text-ink-3">To add a deck, create a folder in src/data/decks with a deck.json and chapter files, then deploy.</p>
  </Sheet>
</template>
