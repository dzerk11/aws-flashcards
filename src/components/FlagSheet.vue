<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Card } from '@/types'
import { progress, setFlag } from '@/lib/app'
import Sheet from './Sheet.vue'
import { plainWord } from '@/lib/headword'

// Flag a card for fixing later (a bad description, a wrong translation…). It doesn't change when the card comes back.
const props = defineProps<{ open: boolean; card: Card | null }>()
const emit = defineEmits<{ close: [] }>()

const REASONS = ['Bad description', 'Wrong translation', 'Bad example', 'Wrong pronunciation', 'Wrong tag', 'Duplicate']
const current = computed(() => (props.card ? progress.value.flags?.[props.card.id] : undefined))
const picked = ref<string[]>([])
const note = ref('')

watch(
  () => [props.open, props.card?.id],
  () => {
    if (!props.open) return
    // Reopening a flagged card shows what was written; reasons are kept at the start of the note.
    const text = current.value?.on ? (current.value.note ?? '') : ''
    const m = text.match(/^\[([^\]]*)\]\s*/)
    picked.value = m ? m[1].split(', ').filter((r) => REASONS.includes(r)) : []
    note.value = m ? text.slice(m[0].length) : text
  },
  { immediate: true },
)

function toggle(r: string) {
  picked.value = picked.value.includes(r) ? picked.value.filter((x) => x !== r) : [...picked.value, r]
}
function save() {
  if (!props.card) return
  const text = `${picked.value.length ? `[${picked.value.join(', ')}] ` : ''}${note.value.trim()}`
  setFlag(props.card.id, true, text)
  emit('close')
}
function clear() {
  if (!props.card) return
  setFlag(props.card.id, false)
  emit('close')
}
</script>

<template>
  <Sheet :open="open" title="Flag for fixing" :subtitle="card ? plainWord(card.front) : ''" @close="emit('close')">
    <div class="flex flex-col gap-5">
      <p class="text-[14px] text-ink-2">What's wrong with this card? Flagged cards are listed in Browse, ready to fix. Studying isn't affected.</p>
      <div class="flex flex-wrap gap-2">
        <button v-for="r in REASONS" :key="r" class="chip" :aria-pressed="picked.includes(r)" @click="toggle(r)">{{ r }}</button>
      </div>
      <textarea
        v-model="note"
        rows="3"
        maxlength="400"
        placeholder="Optional note, e.g. the better definition"
        class="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-[15px] outline-none transition focus:border-accent"
      />
      <div class="flex flex-wrap justify-end gap-2">
        <button v-if="current?.on" class="btn-ghost" @click="clear">Remove flag</button>
        <button class="btn-primary" :disabled="!picked.length && !note.trim()" @click="save">{{ current?.on ? 'Update flag' : 'Flag it' }}</button>
      </div>
    </div>
  </Sheet>
</template>
