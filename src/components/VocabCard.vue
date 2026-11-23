<script lang="ts">
import { ref as shared } from 'vue'
/** Whether "More" is open; shared by every card in this session. */
const moreOpen = shared(false)
</script>

<script setup lang="ts">
import { computed, onMounted, ref, toRef, watch } from 'vue'
import type { Card, CardState, Direction } from '@/types'
import { deck, prefs, showsTranslation } from '@/lib/app'
import { useSwipe } from '@/lib/useSwipe'
import { gapped } from '@/lib/hint'
import { PATTERNS } from '@/lib/headword'
import { speak, stopSpeaking } from '@/lib/speech'
import CardMeter from './CardMeter.vue'
import SpeakButton from './SpeakButton.vue'
import Headword from './Headword.vue'

// A word card. The front depends on the direction (definition → word, translation → word, word → meaning);
// the back has everything: the word with its pronunciation, translation, definition, notes and examples,
// each in the deck's language with its own 🔊.
const props = defineProps<{ card: Card; state?: CardState; flipped: boolean; direction: Direction; flagged: boolean }>()
const emit = defineEmits<{ flip: []; answer: [knew: boolean]; flag: [] }>()

const { down, move, up, click, tint, style } = useSwipe(toRef(props, 'flipped'), {
  answer: (knew) => emit('answer', knew),
  flip: () => emit('flip'),
})

const lang = computed(() => deck.value?.lang ?? 'en-US')

// The back shows the essentials (word, translation, definition, one example); notes and the other
// examples are behind "More". Once opened it stays open for the next cards, until closed.
const extraExamples = computed(() => props.card.examples?.slice(1) ?? [])
const notes = computed(() => props.card.notes ?? [])
// "+ -ing" / "+ to do", from the Verb pattern tags.
const patterns = computed(() => PATTERNS.filter((p) => props.card.tags.includes(p.tag)))
const genderTitle = computed(() => ({ m: 'masculin', f: 'féminin', 'm pl': 'masculin pluriel', 'f pl': 'féminin pluriel', 'm/f': 'masculin ou féminin' })[props.card.gender ?? ''] ?? '')
const moreLabel = computed(() => {
  const parts: string[] = []
  if (extraExamples.value.length) parts.push(`${extraExamples.value.length} more example${extraExamples.value.length === 1 ? '' : 's'}`)
  if (notes.value.length) parts.push(`${notes.value.length} note${notes.value.length === 1 ? '' : 's'}`)
  return parts.join(' · ')
})
const frontText = computed(() => {
  const c = props.card
  // Many definitions mention the word itself, so it's blanked on the front.
  if (props.direction === 'definition') return gapped(c.definition ?? c.back, c.front)
  if (props.direction === 'translation') return c.translation ?? c.back
  return c.front
})
// The translation goes with the definition on the front unless switched off.
const frontTranslation = computed(() =>
  props.direction === 'definition' && showsTranslation(props.card) ? props.card.translation : undefined,
)

const hintShown = ref(false)
const hint = computed(() => {
  const ex = props.card.examples?.[0]
  return ex && props.direction !== 'word' ? gapped(ex, props.card.front) : null
})

function sayWord() {
  speak(props.card.front, lang.value, { voice: prefs.value.voice, rate: prefs.value.rate, word: true })
}
watch(
  () => props.flipped,
  (f) => {
    if (f && prefs.value.autoSpeak) sayWord()
    else if (!f) stopSpeaking()
  },
)
onMounted(() => {
  if (props.flipped && prefs.value.autoSpeak) sayWord()
})
defineExpose({ sayWord, sayDefinition: () => props.card.definition && speak(props.card.definition, lang.value, { voice: prefs.value.voice, rate: prefs.value.rate }), toggleHint: () => (hintShown.value = !hintShown.value) })
</script>

<template>
  <div
    class="relative w-full select-none touch-pan-y [perspective:1600px]"
    :style="style"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @click="click"
  >
    <div
      class="relative cursor-pointer transition-transform duration-500 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(.2,.8,.2,1)]"
      :class="flipped ? '[transform:rotateY(180deg)]' : ''"
    >
      <!-- front: only what you need to recall the word -->
      <section
        class="tile flex min-h-[340px] flex-col p-6 lg:min-h-[420px] lg:p-10 [backface-visibility:hidden] sm:p-8"
        :class="flipped ? 'absolute inset-0 overflow-hidden' : 'relative'"
        :style="{ boxShadow: tint || undefined }"
      >
        <div class="flex items-center justify-between gap-3">
          <span class="text-[13px] font-medium text-ink-3">{{ card.topic }}</span>
          <CardMeter :state="state" />
        </div>
        <div class="my-auto flex flex-col items-center gap-3 py-8 text-center">
          <p
            class="font-semibold leading-snug tracking-tight text-balance whitespace-pre-line"
            :class="direction === 'definition' ? 'text-[22px] sm:text-[25px] lg:text-[28px]' : 'text-[28px] sm:text-[32px] lg:text-[38px]'"
          >
            <Headword v-if="direction === 'word'" :text="card.front" />
            <template v-else>{{ frontText }}</template>
          </p>
          <p v-if="frontTranslation" class="text-[17px] italic text-ink-2 lg:text-[18px]">{{ frontTranslation }}</p>
          <div v-if="direction === 'word'" class="flex items-center gap-2">
            <span v-if="card.gender" class="pill bg-surface-2 text-[13px] text-ink-2" :title="genderTitle">{{ card.gender }}</span>
            <span v-if="card.ipa" class="font-mono text-[16px] text-ink-3">{{ card.ipa }}</span>
            <SpeakButton :text="card.front" word />
          </div>
          <template v-if="hint">
            <p v-if="hintShown" class="mt-3 max-w-prose rounded-2xl bg-surface-2 px-4 py-2.5 text-[17px] text-ink-2">{{ hint }}</p>
            <button
              v-else
              class="btn-ghost btn-sm mt-3"
              :tabindex="flipped ? -1 : 0"
              @pointerdown.stop
              @click.stop="hintShown = true"
            >
              Hint
            </button>
          </template>
        </div>
      </section>

      <!-- back: word, translation, definition, one example; the rest under "More" -->
      <section
        class="tile flex min-h-[340px] flex-col p-6 lg:min-h-[420px] lg:p-10 [backface-visibility:hidden] [transform:rotateY(180deg)] sm:p-8"
        :class="flipped ? 'relative' : 'absolute inset-0 overflow-hidden'"
        :style="{ boxShadow: tint || undefined }"
      >
        <div class="flex items-start justify-between gap-3">
          <button
            class="btn-ghost btn-sm btn-icon -mt-1 -ml-2"
            :class="flagged ? 'bg-warn/15 text-warn-ink hover:bg-warn/20 hover:text-warn-ink' : 'text-ink-3'"
            :tabindex="flipped ? 0 : -1"
            :aria-pressed="flagged"
            :aria-label="flagged ? 'Flagged for fixing' : 'Flag for fixing'"
            :title="flagged ? 'Flagged for fixing (F)' : 'Flag for fixing (F)'"
            @pointerdown.stop
            @click.stop="emit('flag')"
          >
            <svg viewBox="0 0 20 20" class="h-4 w-4" :fill="flagged ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4.5 17.5v-14m0 0h9l-2 3.5 2 3.5h-9"/></svg>
          </button>
          <CardMeter :state="state" detail />
        </div>

        <div class="mt-2 flex flex-col items-center gap-1 text-center">
          <div class="flex items-center gap-3">
            <p class="text-[28px] font-semibold leading-tight tracking-tight text-balance sm:text-[32px] lg:text-[36px] whitespace-pre-line"><Headword :text="card.front" /></p>
            <span v-if="card.gender" class="pill bg-surface-2 text-[13px] text-ink-2" :title="genderTitle">{{ card.gender }}</span>
            <SpeakButton :text="card.front" size="md" word />
          </div>
          <div v-if="card.ipa || patterns.length" class="flex flex-wrap items-center justify-center gap-2">
            <span v-if="card.ipa" class="font-mono text-[15px] text-ink-3">{{ card.ipa }}</span>
            <span v-for="p in patterns" :key="p.tag" class="pill text-[13px]" :class="p.kind === 'ing' ? 'bg-ing/14 text-ing' : 'bg-toinf/14 text-toinf'">{{ p.label }}</span>
          </div>
          <p v-if="showsTranslation(card)" class="mt-1 text-[17px] italic text-ink-2 lg:text-[18px]">{{ card.translation }}</p>
        </div>

        <div class="my-auto flex flex-col gap-4 pt-6 pb-2">
          <div v-if="card.definition" class="flex items-start gap-3">
            <p class="flex-1 text-[19px] leading-relaxed lg:text-[20px]">{{ card.definition }}</p>
            <SpeakButton :text="card.definition" />
          </div>
          <div v-if="card.examples?.length" class="flex items-center gap-3 border-l-2 border-accent/40 pl-4">
            <p class="flex-1 text-[17px] italic leading-relaxed text-ink-2 lg:text-[18px]">{{ card.examples[0] }}</p>
            <SpeakButton :text="card.examples[0]" />
          </div>

          <template v-if="moreLabel">
            <div v-if="moreOpen" class="flex flex-col gap-3">
              <div v-for="(ex, i) in extraExamples" :key="`e${i}`" class="flex items-center gap-3 border-l-2 border-line pl-4">
                <p class="flex-1 text-[17px] italic leading-relaxed text-ink-2 lg:text-[18px]">{{ ex }}</p>
                <SpeakButton :text="ex" />
              </div>
              <ul v-if="notes.length" class="flex flex-col gap-1.5 rounded-2xl bg-surface-2 px-4 py-3 text-[15px] leading-relaxed text-ink-2 lg:text-[16px]">
                <li v-for="(n, i) in notes" :key="`n${i}`">{{ n }}</li>
              </ul>
            </div>
            <button
              class="btn-ghost btn-sm self-center"
              :tabindex="flipped ? 0 : -1"
              :aria-expanded="moreOpen"
              @pointerdown.stop
              @click.stop="moreOpen = !moreOpen"
            >
              {{ moreOpen ? 'Less' : `More · ${moreLabel}` }}
            </button>
          </template>
        </div>
      </section>
    </div>
  </div>
</template>
