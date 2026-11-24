import { computed, ref } from 'vue'
import { cards, deck } from './app'
import { verbsOf } from './verbs'

/** The current deck's verbs (vocabulary decks only). */
export const deckVerbs = computed(() => (deck.value?.kind === 'vocab' ? verbsOf(cards.value, deck.value.lang) : []))
export const hasVerbs = computed(() => deckVerbs.value.length > 0)

/** How the next practice starts: writing the form, or writing what you hear; and on one verb only. */
export type PracticeMode = 'write' | 'listen'
export const practiceMode = ref<PracticeMode>('write')
export const practiceVerb = ref<string | null>(null)
