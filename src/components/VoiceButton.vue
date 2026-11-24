<script setup lang="ts">
import { computed } from 'vue'
import { deck, prefs } from '@/lib/app'
import { phraseKey, say, voiceAvailable, voiceLoading, voicePlaying, type Phrase } from '@/lib/voice'

// 🔊 for a phrase read by the verb voice (lib/voice.ts): tap to hear it, tap again to stop.
const props = withDefaults(defineProps<{ phrase: Phrase; label: string; size?: 'sm' | 'md' | 'xl' }>(), { size: 'sm' })
const lang = computed(() => deck.value?.lang ?? 'en-US')
const key = computed(() => phraseKey(lang.value, props.phrase, prefs.value.rate))
const playing = computed(() => voicePlaying.value === key.value)
const loading = computed(() => voiceLoading.value === key.value)
defineExpose({ play: () => playing.value || loading.value || say(props.phrase, lang.value, prefs.value.rate) })
</script>

<template>
  <button
    v-if="voiceAvailable"
    type="button"
    class="btn-icon"
    :class="[size === 'xl' ? 'btn-xl' : size === 'md' ? '' : 'btn-sm', playing || loading || size === 'xl' ? 'btn-primary' : 'btn-tinted']"
    :aria-label="playing ? 'Stop' : `Listen: ${label}`"
    :aria-busy="loading"
    @pointerdown.stop
    @click.stop="say(phrase, lang, prefs.rate)"
  >
    <span v-if="loading" class="animate-spin rounded-full border-2 border-white/40 border-t-white" :class="size === 'xl' ? 'h-7 w-7' : 'h-4 w-4'" />
    <svg v-else viewBox="0 0 24 24" :class="size === 'xl' ? 'h-9 w-9' : size === 'md' ? 'h-5 w-5' : 'h-4 w-4'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" stroke="none" />
      <path v-if="!playing" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      <path v-else d="M16 9h2v6h-2zM20 9h2v6h-2z" fill="currentColor" stroke="none" />
    </svg>
  </button>
</template>
