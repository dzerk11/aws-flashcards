<script setup lang="ts">
import { computed } from 'vue'
import { cards, deck, directions, prefs, setPref } from '@/lib/app'
import type { Direction } from '@/types'
import { speak, speechSupported, voicesFor } from '@/lib/speech'
import Sheet from './Sheet.vue'

// How a vocabulary deck is studied: what the front shows, and the voice that reads cards aloud.
// Saved in this browser, per deck.
defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const lang = computed(() => deck.value?.lang ?? 'en-US')
const voices = computed(() => voicesFor(lang.value))
const current = computed(() => prefs.value.voice || voices.value[0]?.name)
const sample = computed(() => (lang.value.startsWith('fr') ? 'Bonjour, je lis les cartes à voix haute.' : 'Hi, I read the cards aloud. Water, butter, thirty.'))
const hasTranslation = computed(() => deck.value?.directions.includes('definition') && cards.value.some((c) => c.translation))
const RATES = [
  { v: 0.7, label: 'Slow' },
  { v: 0.85, label: 'Relaxed' },
  { v: 1, label: 'Normal' },
  { v: 1.15, label: 'Fast' },
]

function pick(name: string) {
  setPref('voice', name)
  speak(sample.value, lang.value, { voice: name, rate: prefs.value.rate })
}
function rate(r: number) {
  setPref('rate', r)
  speak(sample.value, lang.value, { voice: prefs.value.voice, rate: r })
}
const DIRECTION: Record<Direction, string> = { definition: 'Definition', translation: 'Translation', word: 'Word' }
const toggle = (k: 'showTranslation' | 'autoSpeak', e: Event) => setPref(k, (e.target as HTMLInputElement).checked)
</script>

<template>
  <Sheet :open="open" title="Card and voice" :subtitle="`${deck?.name} · saved on this device`" @close="emit('close')">
    <div class="flex flex-col gap-6">
      <section v-if="directions.length > 1" class="flex flex-col gap-2">
        <h3 class="section-label">Show first</h3>
        <div class="segmented" role="group" aria-label="What the card shows first">
          <button v-for="d in directions" :key="d" class="segment" :aria-pressed="prefs.direction === d" @click="setPref('direction', d)">
            {{ DIRECTION[d] }}
          </button>
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="section-label">On the card</h3>
        <div class="list-group">
          <label v-if="hasTranslation" class="list-row-btn justify-between gap-4">
            <span>
              <span class="block font-medium">Italian translation</span>
              <span class="block text-[13px] text-ink-2">Show it on the cards, with the definition.</span>
            </span>
            <input type="checkbox" class="switch" :checked="prefs.showTranslation" @change="toggle('showTranslation', $event)" />
          </label>
          <label v-if="speechSupported" class="list-row-btn justify-between gap-4">
            <span>
              <span class="block font-medium">Say the word when the card turns</span>
              <span class="block text-[13px] text-ink-2">Every text also has a 🔊 to replay it.</span>
            </span>
            <input type="checkbox" class="switch" :checked="prefs.autoSpeak" @change="toggle('autoSpeak', $event)" />
          </label>
        </div>
      </section>

      <section v-if="speechSupported" class="flex flex-col gap-2">
        <h3 class="section-label">Speed</h3>
        <div class="segmented" role="group" aria-label="Reading speed">
          <button v-for="r in RATES" :key="r.v" class="segment" :aria-pressed="prefs.rate === r.v" @click="rate(r.v)">{{ r.label }}</button>
        </div>
      </section>

      <section v-if="speechSupported" class="flex flex-col gap-2">
        <h3 class="section-label">Voice · {{ lang }}</h3>
        <p v-if="!voices.length" class="rounded-[20px] bg-surface-2 px-4 py-3 text-[14px] text-ink-2">
          No {{ lang }} voice on this device. On Android: Settings → Text-to-speech → install the language for Google's engine.
        </p>
        <div v-else class="list-group max-h-80 overflow-y-auto">
          <button v-for="(v, i) in voices" :key="v.name" class="list-row-btn justify-between" @click="pick(v.name)">
            <span class="min-w-0">
              <span class="block truncate font-medium">{{ v.name }}</span>
              <span class="block text-[12px] text-ink-3">{{ v.lang }}<template v-if="i === 0"> · best match</template> · tap to hear it</span>
            </span>
            <svg v-if="current === v.name" viewBox="0 0 20 20" class="h-5 w-5 shrink-0 text-accent" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
          </button>
        </div>
      </section>
      <p v-if="!speechSupported" class="text-ink-2">This browser can't read text aloud.</p>
    </div>
  </Sheet>
</template>
