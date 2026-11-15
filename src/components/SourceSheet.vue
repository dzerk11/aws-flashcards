<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { deck } from '@/lib/app'
import { loadSourcePage } from '@/lib/source'
import Sheet from './Sheet.vue'

// One page of the deck's source (e.g. the study guide), opened from a flipped card.
// Arrows step to the neighbouring pages, since a topic often runs across a page break.
const props = defineProps<{ open: boolean; page: number | null }>()
const emit = defineEmits<{ close: [] }>()

const current = ref(1)
const url = ref<string | null>(null)
const error = ref('')
const zoomed = ref(false)
const pages = computed(() => deck.value?.source?.pages ?? 0)
const label = computed(() => deck.value?.source?.label ?? 'Source')

let request = 0
async function show(page: number) {
  const id = deck.value?.id
  if (!id) return
  current.value = page
  error.value = ''
  const mine = ++request
  url.value = null
  try {
    const u = await loadSourcePage(id, page)
    if (mine === request) url.value = u
    // Warm up the neighbours so the arrows feel instant.
    for (const n of [page - 1, page + 1]) if (n >= 1 && n <= pages.value) loadSourcePage(id, n).catch(() => {})
  } catch (e) {
    if (mine === request) error.value = e instanceof Error ? e.message : String(e)
  }
}

watch(
  () => [props.open, props.page] as const,
  ([open, page]) => {
    if (open && page) {
      zoomed.value = false
      void show(page)
    }
  },
  { immediate: true },
)

function step(by: number) {
  const n = current.value + by
  if (n >= 1 && n <= pages.value) void show(n)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowLeft') step(-1)
  else if (e.key === 'ArrowRight') step(1)
  else return
  e.preventDefault()
  e.stopPropagation()
}
</script>

<template>
  <Sheet
    :open="open"
    :title="`${label} · p.${current}`"
    :subtitle="current === page ? 'The page this card comes from · tap to zoom' : `This card cites p.${page}`"
    wide
    @close="emit('close')"
    @keydown="onKey"
  >
    <template #actions>
      <div class="flex items-center rounded-full bg-surface-2 p-0.5 text-[13px] font-medium">
        <button class="rounded-full px-2.5 py-1 disabled:opacity-30" :disabled="current <= 1" aria-label="Previous page" @click="step(-1)">‹</button>
        <button class="rounded-full px-2.5 py-1 disabled:opacity-30" :disabled="current >= pages" aria-label="Next page" @click="step(1)">›</button>
      </div>
      <button
        class="hidden rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-medium sm:inline-flex"
        :aria-pressed="zoomed"
        @click="zoomed = !zoomed"
      >
        {{ zoomed ? 'Fit' : 'Zoom' }}
      </button>
    </template>

    <div class="-mx-5 overflow-x-auto sm:-mx-7">
      <div v-if="error" class="grid min-h-[50vh] place-items-center px-6 text-center text-ink-2">{{ error }}</div>
      <div v-else-if="!url" class="grid min-h-[50vh] place-items-center">
        <span class="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent" />
      </div>
      <img
        v-else
        :src="url"
        :alt="`${label}, page ${current}`"
        class="mx-auto block max-w-none bg-white"
        :class="zoomed ? 'w-[180%] cursor-zoom-out sm:w-[160%]' : 'w-full cursor-zoom-in'"
        @click="zoomed = !zoomed"
      />
    </div>
  </Sheet>
</template>
