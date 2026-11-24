<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Card, Direction } from '@/types'
import { deck, prefs, showsTranslation } from '@/lib/app'
import { gapped } from '@/lib/hint'
import { PATTERNS } from '@/lib/headword'
import { speak, stopSpeaking } from '@/lib/speech'
import SpeakButton from './SpeakButton.vue'
import Headword from './Headword.vue'

// A word card. The front depends on the direction (definition → word, translation → word, word → meaning);
// the back has everything: the word with its pronunciation, translation, definition, notes and examples,
// each in the deck's language with its own 🔊.
// fabSpace: room at the bottom for the floating 🎤 (the sentence check), so it never covers text.
// verb: the word is (or contains) a verb, so the back offers its conjugation.
const props = defineProps<{ card: Card; flipped: boolean; direction: Direction; flagged: boolean; fabSpace?: boolean; verb?: boolean }>()
const emit = defineEmits<{ flip: []; flag: []; conjugate: [] }>()

const lang = computed(() => deck.value?.lang ?? 'en-US')

// The back keeps the word and translation on top; below, the meaning with its notes right under it
// (the notes often finish the meaning: a figurative sense, the register, a trap). The examples, which
// are looked at less often, wait behind a tab (or, without a definition, a button).
const examples = computed(() => props.card.examples ?? [])
const notes = computed(() => props.card.notes ?? [])
const hasDefinition = computed(() => !!props.card.definition)
type Tab = 'meaning' | 'examples'
const tab = ref<Tab>('meaning')
/** E: the examples, and back. */
function toggleExamples() {
  if (!examples.value.length) return
  tab.value = tab.value === 'examples' ? 'meaning' : 'examples'
}
// "+ -ing" / "+ to do", from the Verb pattern tags.
const patterns = computed(() => PATTERNS.filter((p) => props.card.tags.includes(p.tag)))
const genderTitle = computed(() => ({ m: 'masculin', f: 'féminin', 'm pl': 'masculin pluriel', 'f pl': 'féminin pluriel', 'm/f': 'masculin ou féminin' })[props.card.gender ?? ''] ?? '')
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
defineExpose({ sayWord, sayDefinition: () => props.card.definition && speak(props.card.definition, lang.value, { voice: prefs.value.voice, rate: prefs.value.rate }), toggleHint: () => (hintShown.value = !hintShown.value), toggleExamples })
</script>

<template>
  <div class="relative flex w-full flex-col select-none [perspective:1600px]" @click="emit('flip')">
    <div
      class="relative flex flex-1 cursor-pointer flex-col transition-transform duration-500 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(.2,.8,.2,1)]"
      :class="flipped ? '[transform:rotateY(180deg)]' : ''"
    >
      <!-- front: only what you need to recall the word -->
      <section
        class="tile flex flex-1 min-h-[280px] flex-col p-5 sm:min-h-[340px] lg:min-h-[420px] lg:p-10 [backface-visibility:hidden] sm:p-8"
        :class="[flipped ? 'absolute inset-0 overflow-hidden' : 'relative', fabSpace ? 'pb-24 sm:pb-28 lg:pb-28' : '']"
      >
        <div class="flex items-center justify-between gap-3">
          <span class="text-[13px] font-medium text-ink-3">{{ card.topic }}</span>
        </div>
        <div class="my-auto flex flex-col items-center gap-3 py-5 text-center sm:py-8">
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
              class="btn-tinted btn-sm mt-3"
              :tabindex="flipped ? -1 : 0"
              @pointerdown.stop
              @click.stop="hintShown = true"
            >
              <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 14.5h5M8.5 17h3M10 3a5 5 0 0 0-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 0 0-3-9Z"/></svg>
              Hint
            </button>
          </template>
        </div>
      </section>

      <!-- back: word, translation, then the meaning with its notes; the examples behind a tab -->
      <section
        class="tile flex flex-1 min-h-[280px] flex-col p-5 sm:min-h-[340px] lg:min-h-[420px] lg:p-10 [backface-visibility:hidden] [transform:rotateY(180deg)] sm:p-8"
        :class="[flipped ? 'relative' : 'absolute inset-0 overflow-hidden', fabSpace ? 'pb-24 sm:pb-28 lg:pb-28' : '']"
      >
        <div class="flex items-center justify-between gap-3">
          <span class="min-w-0 truncate text-[13px] font-medium text-ink-3">{{ card.topic }}</span>
          <span class="flex shrink-0 items-center gap-1">
            <button
              v-if="verb"
              class="btn-tinted btn-sm -my-1.5"
              :tabindex="flipped ? 0 : -1"
              :title="lang.startsWith('fr') ? 'Conjugaison (V)' : 'Verb forms (V)'"
              @pointerdown.stop
              @click.stop="emit('conjugate')"
            >
              <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="14" height="13" rx="2.5"/><path d="M3 8h14M3 12h14M8 8v8.5"/></svg>
              {{ lang.startsWith('fr') ? 'Conjuguer' : 'Conjugate' }}
            </button>
            <button
              class="btn-ghost btn-sm btn-icon -my-1.5 -mr-2"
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
          </span>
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

        <div class="mt-5 flex flex-col gap-3 sm:mt-7 sm:gap-4 [@media(max-height:760px)]:mt-3 [@media(max-height:760px)]:gap-2">
          <!-- English: Meaning | Examples. -->
          <div v-if="hasDefinition && examples.length" class="segmented" role="tablist" aria-label="More about the word">
            <button
              v-for="t in [{ id: 'meaning', label: 'Meaning' }, { id: 'examples', label: `Examples · ${examples.length}` }] as const"
              :key="t.id"
              class="segment h-8 text-[13px]"
              role="tab"
              :aria-selected="tab === t.id"
              :aria-pressed="tab === t.id"
              :tabindex="flipped ? 0 : -1"
              @pointerdown.stop
              @click.stop="tab = t.id"
            >
              {{ t.label }}
            </button>
          </div>

          <template v-if="tab === 'meaning' || !hasDefinition">
            <div v-if="hasDefinition" class="flex items-start gap-3">
              <p class="flex-1 text-[18px] leading-relaxed sm:text-[19px] lg:text-[20px] [@media(max-height:760px)]:text-[17px] [@media(max-height:760px)]:leading-snug">{{ card.definition }}</p>
              <SpeakButton :text="card.definition!" />
            </div>
            <ul
              v-if="notes.length"
              class="flex flex-col gap-1.5 text-[15px] leading-relaxed text-ink-2 lg:text-[16px] [@media(max-height:760px)]:gap-1 [@media(max-height:760px)]:text-[14px] [@media(max-height:760px)]:leading-snug"
              :class="[hasDefinition ? 'border-t border-line pt-3 [@media(max-height:760px)]:pt-2' : 'rounded-2xl bg-surface-2 px-4 py-3', notes.length > 1 ? 'list-disc pl-4 marker:text-ink-3' : '']"
              :aria-label="hasDefinition ? 'Notes' : 'Note'"
            >
              <li v-for="(n, i) in notes" :key="`n${i}`">{{ n }}</li>
            </ul>
          </template>

          <!-- French (no definition): the note stays, the examples open below it. -->
          <button
            v-if="!hasDefinition && examples.length"
            class="btn-tinted btn-sm self-center"
            :aria-expanded="tab === 'examples'"
            :tabindex="flipped ? 0 : -1"
            @pointerdown.stop
            @click.stop="toggleExamples"
          >
            {{ tab === 'examples' ? 'Hide examples' : `Examples · ${examples.length}` }}
          </button>

          <div v-if="tab === 'examples'" class="flex flex-col gap-3">
            <div v-for="(ex, i) in examples" :key="`e${i}`" class="flex items-center gap-3 border-l-2 border-line pl-4">
              <p class="flex-1 text-[17px] italic leading-relaxed text-ink-2 lg:text-[18px]">{{ ex }}</p>
              <SpeakButton :text="ex" />
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
