<script setup lang="ts">
import { computed } from 'vue'
import { wordParts } from '@/lib/headword'

// A word or phrase with its slots ("[something]") in a lighter italic, without the brackets.
// Verb forms have their own colour: "doing" teal, "to do" violet.
const props = defineProps<{ text: string }>()
const parts = computed(() => wordParts(props.text))
const CLS = { slot: 'font-normal italic text-ink-2', ing: 'font-medium italic text-ing', to: 'font-medium italic text-toinf' }
</script>

<template>
  <template v-for="(p, i) in parts" :key="i">
    <template v-if="p.kind === 'text'">{{ p.text }}</template>
    <span v-else :class="CLS[p.kind]">{{ p.text }}</span>
  </template>
</template>
