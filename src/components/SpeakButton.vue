<script setup lang="ts">
import { computed } from 'vue'
import { deck, prefs } from '@/lib/app'
import { speak, speakable, speaking, speechSupported } from '@/lib/speech'

// 🔊 for one piece of text in the deck's language. Tap to hear it, tap again to stop; it replays any time.
// `word`: the text is a headword, so glosses in parentheses aren't read.
const props = withDefaults(defineProps<{ text: string; size?: 'sm' | 'md'; word?: boolean }>(), { size: 'sm', word: false })
const active = computed(() => speaking.value === speakable(props.text, props.word))
function say() {
  speak(props.text, deck.value?.lang ?? 'en-US', { voice: prefs.value.voice, rate: prefs.value.rate, word: props.word })
}
</script>

<template>
  <button
    v-if="speechSupported"
    type="button"
    class="btn-icon"
    :class="[size === 'md' ? '' : 'btn-sm', active ? 'btn-primary' : 'btn-tinted']"
    :aria-label="active ? 'Stop' : `Listen: ${text}`"
    @pointerdown.stop
    @click.stop="say"
  >
    <svg viewBox="0 0 24 24" :class="size === 'md' ? 'h-5 w-5' : 'h-4 w-4'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" stroke="none" />
      <path v-if="!active" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      <path v-else d="M16 9h2v6h-2zM20 9h2v6h-2z" fill="currentColor" stroke="none" />
    </svg>
  </button>
</template>
