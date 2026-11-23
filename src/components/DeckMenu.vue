<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { deck, decks, selectDeck } from '@/lib/app'
import { go, route } from '@/lib/router'
import DeckBadge from './DeckBadge.vue'

// The deck switcher in the header: the current deck's icon and name; tap for the list of decks.
const open = ref(false)
const root = ref<HTMLElement>()

const list = computed(() =>
  decks.value.map((d) => ({
    d,
    detail: d.kind === 'vocab' ? `${d.cards.length} words` : `${d.cards.length} cards${d.practice.length ? ` · ${d.practice.length} questions` : ''}`,
  })),
)

async function pick(id: string) {
  open.value = false
  if (id === deck.value?.id) return
  await selectDeck(id)
  // Practice questions only exist in some decks; anywhere else, stay on the same screen.
  if (route.value !== 'browse' && route.value !== 'stats') go('home')
}

function onDoc(e: Event) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.stopPropagation()
    open.value = false
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onDoc)
  addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDoc)
  removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <div v-if="deck" ref="root" class="relative min-w-0">
    <button
      class="btn-ghost min-w-0 gap-2.5 pr-3 pl-1.5 text-ink hover:text-ink"
      :class="open ? 'bg-surface-2' : ''"
      :aria-expanded="open"
      aria-haspopup="menu"
      :disabled="decks.length < 2"
      @click="open = !open"
    >
      <DeckBadge :deck="deck" />
      <span class="min-w-0 truncate text-[17px] font-semibold tracking-tight">{{ deck.name }}</span>
      <svg v-if="decks.length > 1" viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3 transition" :class="open ? 'rotate-180' : ''" fill="none" stroke="currentColor" stroke-width="2"><path d="m5.5 8 4.5 4.5L14.5 8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1 scale-[.98]"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="opacity-0 -translate-y-1 scale-[.98]"
    >
      <div v-if="open" role="menu" aria-label="Decks" class="popover left-0 w-[min(320px,calc(100vw-32px))] origin-top-left">
        <p class="section-label px-3 pt-2 pb-2">Decks</p>
        <div class="flex flex-col gap-0.5">
          <button
            v-for="{ d, detail } in list"
            :key="d.id"
            role="menuitemradio"
            :aria-checked="d.id === deck.id"
            class="menu-item py-2.5"
            :class="d.id === deck.id ? 'bg-surface-2' : ''"
            @click="pick(d.id)"
          >
            <DeckBadge :deck="d" size="md" />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ d.name }}</span>
              <span class="block truncate text-[13px] text-ink-2 tabular-nums">{{ detail }}</span>
            </span>
            <svg v-if="d.id === deck.id" viewBox="0 0 20 20" class="h-5 w-5 shrink-0 text-accent" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
