<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { deck } from '@/lib/app'
import type { PracticeMode } from '@/lib/verbDeck'
import { enChantPhrase, enInUse, enPhrase, frPhrase, frTensePhrase, type VerbEntry } from '@/lib/verbs'
import { EN_FORMS, enFormText } from '@/lib/conjugate/en'
import { FR_TENSES, frLine, type FrTense } from '@/lib/conjugate/fr'
import { stopVoice } from '@/lib/voice'
import Sheet from './Sheet.vue'
import VoiceButton from './VoiceButton.vue'

// A verb's forms, each with 🔊 read by a voice that knows "address" is a verb here: French one tense
// at a time (persons in rows), English the five forms and the verb in use. Opened from the Verbs tab
// and from a verb card's back. A card with two verbs ("suggest / recommend") switches between them.
// `practice`: offer "Practice this verb" (not during a study session, which it would leave).
const props = withDefaults(defineProps<{ open: boolean; verbs: VerbEntry[]; practice?: boolean }>(), { practice: true })
const emit = defineEmits<{ close: []; practice: [mode: PracticeMode, verb: string] }>()

const index = ref(0)
const verb = computed<VerbEntry | undefined>(() => props.verbs[index.value] ?? props.verbs[0])
const tense = ref<FrTense>('present')
const hidden = ref(false)
const revealed = ref(new Set<string>())
// A new verb (or the sheet closing) starts again from the first verb and the present.
watch(
  () => `${props.open} ${props.verbs.map((v) => v.name).join('|')}`,
  () => {
    index.value = 0
    tense.value = 'present'
    if (!props.open) stopVoice()
  },
)
watch([verb, tense, hidden], () => (revealed.value = new Set()))

const forms = computed(() => (verb.value?.fr ? verb.value.fr.tenses[tense.value] : []))
const tenses = computed(() => (verb.value?.fr ? FR_TENSES.filter((t) => verb.value!.fr!.tenses[t.id].length) : []))
const GROUP = { 1: '1er groupe', 2: '2e groupe', 3: '3e groupe' } as const
/** The IPA from the verb's own card, when it is just the verb ("lean", not "lean on"). */
const ipa = computed(() => {
  const v = verb.value
  return v?.en && v.cards.find((c) => c.front.split(/[\s[(/]/)[0].toLowerCase() === v.name && c.ipa && !/\s/.test(c.ipa.replace(/^\/|\/$/g, '').trim()))?.ipa
})
const isHidden = (id: string) => hidden.value && !revealed.value.has(id)
function reveal(id: string) {
  if (hidden.value) revealed.value = new Set(revealed.value).add(id)
}
const EN_SOUND = { t: 'The -ed sounds /t/', d: 'The -ed sounds /d/', ɪd: 'The -ed is a syllable: /ɪd/' }
const S_SOUND = { s: 'The -s sounds /s/', z: 'The -s sounds /z/', ɪz: 'The -s is a syllable: /ɪz/' }
</script>

<template>
  <Sheet :open="open && !!verb" :title="verb?.name ?? ''" :subtitle="verb?.translation ?? ''" @close="emit('close')">
    <div v-if="verb" class="flex flex-col gap-5" :lang="deck?.lang">
      <!-- Two verbs on one card ("suggest / recommend"): pick one -->
      <div v-if="verbs.length > 1" class="segmented" role="group" aria-label="Verb">
        <button v-for="(v, i) in verbs" :key="v.name" class="segment h-8 text-[14px]" :aria-pressed="i === index" @click="index = i">{{ v.name }}</button>
      </div>

      <!-- What kind of verb it is, and the word itself -->
      <div class="flex flex-wrap items-center gap-2">
        <VoiceButton :phrase="[{ text: verb.name, ...(verb.en ? { role: 'verb' as const } : {}) }]" :label="verb.name" size="md" />
        <span v-if="ipa" class="font-mono text-[15px] text-ink-2">{{ ipa }}</span>
        <template v-if="verb.fr">
          <span class="pill px-2.5 py-1 text-[13px]" :class="verb.irregular ? 'bg-warn/12 text-warn-ink' : 'bg-surface-2 text-ink-2'">{{ GROUP[verb.fr.group] }}</span>
          <span class="pill bg-surface-2 px-2.5 py-1 text-[13px] text-ink-2">avec {{ verb.fr.aux }}</span>
        </template>
        <span v-else class="pill px-2.5 py-1 text-[13px]" :class="verb.irregular ? 'bg-warn/12 text-warn-ink' : 'bg-surface-2 text-ink-2'">{{ verb.irregular ? 'Irregular' : 'Regular' }}</span>
        <label class="ml-auto flex cursor-pointer items-center gap-2 text-[13px] text-ink-2" title="Hide the forms to test yourself; tap one to see it">
          <input v-model="hidden" type="checkbox" class="switch" />
          Hide
        </label>
      </div>

      <!-- French: one tense at a time -->
      <template v-if="verb.fr">
        <div class="-mx-5 overflow-x-auto px-5 sm:-mx-7 sm:px-7">
          <div class="flex w-max gap-2 pb-1">
            <button v-for="t in tenses" :key="t.id" class="chip" :aria-pressed="tense === t.id" @click="tense = t.id">{{ t.label }}</button>
          </div>
        </div>
        <div>
          <div class="mb-2 flex items-center justify-between gap-3 px-1">
            <h3 class="section-label px-0">{{ FR_TENSES.find((t) => t.id === tense)?.label }}</h3>
            <span class="flex items-center gap-2 text-[13px] text-ink-2">
              All
              <VoiceButton :phrase="frTensePhrase(forms)" :label="`${verb.name}, ${tense}`" />
            </span>
          </div>
          <ul class="list-group">
            <li v-for="f in forms" :key="`${tense}${f.person}`" class="list-row">
              <span class="w-[5.75rem] shrink-0 text-[15px] text-ink-3">{{ f.subject || ['', 'tu', '', 'nous', 'vous'][f.person] }}</span>
              <button
                class="min-w-0 flex-1 text-left text-[18px] transition"
                :class="isHidden(`${tense}${f.person}`) ? 'cursor-pointer rounded-lg bg-surface-2 text-transparent select-none' : 'cursor-default'"
                :tabindex="isHidden(`${tense}${f.person}`) ? 0 : -1"
                :aria-label="isHidden(`${tense}${f.person}`) ? 'Show this form' : undefined"
                @click="reveal(`${tense}${f.person}`)"
              >
                {{ f.form }}
              </button>
              <VoiceButton :phrase="frPhrase(f)" :label="frLine(f).text" />
            </li>
          </ul>
        </div>
      </template>

      <!-- English: the five forms, then the verb in use -->
      <template v-else-if="verb.en">
        <div>
          <div class="mb-2 flex items-center justify-between gap-3 px-1">
            <h3 class="section-label px-0">Forms</h3>
            <span class="flex items-center gap-2 text-[13px] text-ink-2">
              {{ verb.en.base }} · {{ verb.en.past[0] }} · {{ verb.en.participle[0] }}
              <VoiceButton :phrase="enChantPhrase(verb.en)" :label="`${verb.en.base}, ${verb.en.past[0]}, ${verb.en.participle[0]}`" />
            </span>
          </div>
          <ul class="list-group">
            <li v-for="f in EN_FORMS" :key="f.id" class="list-row">
              <span class="w-[6.5rem] shrink-0 text-[13px] leading-tight text-ink-3">{{ f.label }}</span>
              <button
                class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left transition"
                :class="isHidden(f.id) ? 'cursor-pointer rounded-lg bg-surface-2 text-transparent select-none [&_*]:invisible' : 'cursor-default'"
                :tabindex="isHidden(f.id) ? 0 : -1"
                :aria-label="isHidden(f.id) ? 'Show this form' : undefined"
                @click="reveal(f.id)"
              >
                <span class="text-[18px]">{{ enFormText(verb.en, f.id) }}</span>
                <span v-if="f.id === 'third' && verb.en.base !== 'be'" class="pill bg-accent/10 font-mono text-[12px] text-accent" :title="S_SOUND[verb.en.s]">/{{ verb.en.s }}/</span>
                <span v-if="(f.id === 'past' || f.id === 'participle') && verb.en.ed" class="pill bg-accent/10 font-mono text-[12px] text-accent" :title="EN_SOUND[verb.en.ed]">/{{ verb.en.ed }}/</span>
              </button>
              <VoiceButton :phrase="enPhrase(verb.en, f.id)" :label="enFormText(verb.en, f.id)" />
            </li>
          </ul>
          <p v-if="verb.en.ed" class="mt-2 px-1 text-[13px] text-ink-3">{{ EN_SOUND[verb.en.ed] }}{{ verb.en.ed === 'ɪd' ? ' (after t and d).' : ', never a syllable of its own.' }}</p>
        </div>
        <div>
          <h3 class="section-label mb-2 px-1">In use</h3>
          <ul class="list-group">
            <li v-for="u in enInUse(verb.en)" :key="u.label" class="list-row">
              <span class="w-[6.5rem] shrink-0 text-[13px] leading-tight text-ink-3">{{ u.label }}</span>
              <span class="min-w-0 flex-1 text-[17px]">{{ u.text }}</span>
              <VoiceButton :phrase="u.phrase" :label="u.text" />
            </li>
          </ul>
        </div>
      </template>

      <div>
        <h3 class="section-label mb-2 px-1">In your cards</h3>
        <div class="flex flex-wrap gap-2">
          <span v-for="c in verb.cards" :key="c.id" class="pill bg-surface-2 px-3 py-1 text-[14px] font-normal text-ink-2">{{ c.front }}</span>
        </div>
      </div>

      <div v-if="practice" class="grid grid-cols-2 gap-3">
        <button class="btn-soft [--btn-px:0.75rem]" @click="emit('practice', 'write', verb.name)">Practice this verb</button>
        <button class="btn-soft [--btn-px:0.75rem]" @click="emit('practice', 'listen', verb.name)">Listen to it</button>
      </div>
    </div>
  </Sheet>
</template>
