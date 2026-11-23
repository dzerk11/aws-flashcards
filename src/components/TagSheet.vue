<script setup lang="ts">
import { computed } from 'vue'
import { cards, deck, filter } from '@/lib/app'
import Sheet from './Sheet.vue'

// Pick tags (phrasal verbs, work, a hard sound…). Cards with any picked tag are included; none picked means all.
// Without v-model it edits the study filter; Browse passes its own list with v-model.
const props = defineProps<{ open: boolean; modelValue?: string[]; subtitle?: string }>()
const emit = defineEmits<{ close: []; 'update:modelValue': [tags: string[]] }>()

const selected = computed(() => props.modelValue ?? filter.tags)
function set(tags: string[]) {
  if (props.modelValue) emit('update:modelValue', tags)
  else filter.tags.splice(0, filter.tags.length, ...tags)
}

const count = computed(() => {
  const n: Record<string, number> = {}
  for (const c of cards.value) for (const t of c.tags) n[t] = (n[t] ?? 0) + 1
  return n
})
const groups = computed(() => {
  const out: { name: string; tags: { id: string; label: string }[] }[] = []
  for (const t of deck.value?.tags ?? []) {
    if (!count.value[t.id]) continue
    let g = out.find((x) => x.name === t.group)
    if (!g) out.push((g = { name: t.group, tags: [] }))
    g.tags.push(t)
  }
  return out
})
function toggle(id: string) {
  const s = selected.value
  set(s.includes(id) ? s.filter((t) => t !== id) : [...s, id])
}
</script>

<template>
  <Sheet :open="open" title="Tags" :subtitle="selected.length ? `${selected.length} selected · cards with any of them` : (subtitle ?? 'Study only cards with these tags')" @close="emit('close')">
    <template #actions>
      <button v-if="selected.length" class="btn-ghost btn-sm" @click="set([])">Clear</button>
    </template>
    <div class="flex flex-col gap-6">
      <section v-for="g in groups" :key="g.name" class="flex flex-col gap-2.5">
        <h3 class="section-label px-1">{{ g.name }}</h3>
        <div class="flex flex-wrap gap-2">
          <button v-for="t in g.tags" :key="t.id" class="chip" :aria-pressed="selected.includes(t.id)" @click="toggle(t.id)">
            {{ t.label }}<span class="tabular-nums opacity-60">{{ count[t.id] }}</span>
          </button>
        </div>
      </section>
    </div>
  </Sheet>
</template>
