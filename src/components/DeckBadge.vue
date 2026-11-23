<script setup lang="ts">
import { computed } from 'vue'
import type { DeckMeta } from '@/types'

// The deck's icon: its badge letters on a colour of its own, so decks are told apart at a glance.
const props = withDefaults(defineProps<{ deck: Pick<DeckMeta, 'name' | 'badge' | 'hue'>; size?: 'sm' | 'md' }>(), { size: 'sm' })
const text = computed(() => props.deck.badge ?? props.deck.name.slice(0, 2).toUpperCase())
const fontSize = computed(() =>
  props.size === 'md' ? (text.value.length > 2 ? 'text-[11px]' : 'text-[14px]') : text.value.length > 2 ? 'text-[8.5px]' : 'text-[11px]',
)
const style = computed(() => {
  const h = props.deck.hue ?? 212
  return { background: `linear-gradient(135deg, hsl(${h} 85% 58%), hsl(${(h + 25) % 360} 80% 46%))` }
})
</script>

<template>
  <span
    class="grid shrink-0 place-items-center font-bold tracking-tight text-white shadow-sm"
    :class="[size === 'md' ? 'h-10 w-10 rounded-[12px]' : 'h-7 w-7 rounded-[8px]', fontSize]"
    :style="style"
    aria-hidden="true"
  >
    {{ text }}
  </span>
</template>
