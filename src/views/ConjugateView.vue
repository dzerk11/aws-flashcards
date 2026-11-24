<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { deck, prefs } from '@/lib/app'
import { go } from '@/lib/router'
import { deckVerbs, practiceMode, practiceVerb, type PracticeMode } from '@/lib/verbDeck'
import { enFrame, enFramedPhrase, frPhrase, type VerbEntry } from '@/lib/verbs'
import { EN_FORMS, enAnswers, type EnForm } from '@/lib/conjugate/en'
import { FR_TENSES, frAnswers, frLine, type FrTense } from '@/lib/conjugate/fr'
import { say, stopVoice, type Phrase } from '@/lib/voice'
import { checkAnswer, type Verdict } from '@/lib/answer'
import VoiceButton from '@/components/VoiceButton.vue'

// Conjugation practice. Write: a verb, a tense and a person are shown; write the form.
// Listen: the form is read aloud (by the verb voice, so "nous portions" and "read" sound right);
// write what you hear. Nothing here changes the cards' review schedule.
const french = computed(() => deck.value?.lang?.startsWith('fr') ?? false)
const lang = computed(() => deck.value?.lang ?? 'en-US')
const mode = ref<PracticeMode>(practiceMode.value)
const only = ref<string | null>(practiceVerb.value)
const pool = computed(() => (only.value ? deckVerbs.value.filter((v) => v.name === only.value) : deckVerbs.value))

/* Which tenses (French) or forms (English) to ask, kept per deck in this browser. */
type Pick = FrTense | EnForm
const KEY = 'flashcards:conjugate'
const CHOICES = computed<{ id: Pick; label: string }[]>(() =>
  french.value ? FR_TENSES : EN_FORMS.filter((f) => f.id !== 'base').map((f) => ({ id: f.id, label: f.label })),
)
const DEFAULTS: Record<string, Pick[]> = { fr: ['present', 'passeCompose', 'imparfait', 'futur'], en: ['third', 'past', 'participle', 'ing'] }
function readPicks(): Pick[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')[deck.value?.id ?? '']
    if (Array.isArray(saved) && saved.length) return saved
  } catch {
    /* ignore */
  }
  return DEFAULTS[french.value ? 'fr' : 'en']
}
const picks = ref<Pick[]>(readPicks().filter((p) => CHOICES.value.some((c) => c.id === p)))
watch(picks, (p) => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    localStorage.setItem(KEY, JSON.stringify({ ...all, [deck.value?.id ?? '']: p }))
  } catch {
    /* ignore */
  }
})
function toggle(id: Pick) {
  if (picks.value.includes(id)) {
    if (picks.value.length > 1) picks.value = picks.value.filter((p) => p !== id)
  } else picks.value = [...picks.value, id]
  next()
}

/* ---------- questions ---------- */
interface Question {
  verb: VerbEntry
  /** "Imparfait", "Past participle". */
  what: string
  /** Shown before the blank: "nous", "que j'", "she has". */
  lead: string
  answers: string[]
  /** The whole answer as shown afterwards, and as read aloud. */
  full: string
  phrase: Phrase
}
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
/** Irregular verbs come up more often: they're the ones to drill. */
function pickVerb(): VerbEntry | undefined {
  const list = pool.value
  const total = list.reduce((n, v) => n + (v.irregular ? 3 : 1), 0)
  let r = Math.random() * total
  for (const v of list) if ((r -= v.irregular ? 3 : 1) < 0) return v
  return list.at(-1)
}
function makeQuestion(avoid?: Question): Question | null {
  for (let tries = 0; tries < 20; tries++) {
    const verb = pickVerb()
    if (!verb) return null
    let q: Question | null = null
    if (verb.fr) {
      const tenses = (picks.value as FrTense[]).filter((t) => verb.fr!.tenses[t]?.length)
      if (!tenses.length) continue
      const t = rand(tenses)
      const f = rand(verb.fr.tenses[t])
      const line = frLine(f)
      q = {
        verb,
        what: FR_TENSES.find((x) => x.id === t)!.label,
        lead: f.subject || `(${['', 'tu', '', 'nous', 'vous'][f.person]})`,
        answers: frAnswers(f.form),
        full: line.text,
        phrase: frPhrase(f),
      }
    } else if (verb.en) {
      const form = rand(picks.value as EnForm[])
      // "yesterday she ___": was, not were.
      const options = verb.en.base === 'be' && form === 'past' ? ['was'] : enAnswers(verb.en, form)
      const word = rand(options)
      q = {
        verb,
        what: EN_FORMS.find((x) => x.id === form)!.label,
        lead: enFrame(form),
        answers: options,
        full: `${enFrame(form)} ${word}`,
        phrase: enFramedPhrase(verb.en, form, word),
      }
    }
    if (q && !(avoid && q.full === avoid.full && pool.value.length > 1)) return q
  }
  return null
}

const q = ref<Question | null>(null)
const answer = ref('')
const verdict = ref<Verdict | null>(null)
const score = ref({ right: 0, total: 0 })
const input = ref<HTMLInputElement>()
const listenButton = ref<InstanceType<typeof VoiceButton>>()

function next() {
  stopVoice()
  q.value = makeQuestion(q.value ?? undefined)
  answer.value = ''
  verdict.value = null
  nextTick(() => {
    input.value?.focus()
    if (mode.value === 'listen') listenButton.value?.play()
  })
}
function check() {
  if (!q.value || verdict.value || !answer.value.trim()) return
  verdict.value = checkAnswer(answer.value, q.value.answers, q.value.lead)
  score.value = { right: score.value.right + (verdict.value === 'right' ? 1 : 0), total: score.value.total + 1 }
  try {
    navigator.vibrate?.(verdict.value === 'right' ? 10 : [12, 60, 12])
  } catch {
    /* ignore */
  }
  // Hear the right form: always when writing, and after a miss when listening.
  if (mode.value === 'write' || verdict.value !== 'right') say(q.value.phrase, lang.value, prefs.value.rate)
}
function submit() {
  if (verdict.value) next()
  else check()
}
function setMode(m: PracticeMode) {
  mode.value = m
  next()
}
/** Accents for keyboards without them. */
const ACCENTS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'î', 'ô', 'û', 'ù', 'ë', 'ï', 'œ']
function insert(ch: string) {
  const el = input.value
  if (!el || verdict.value) return
  const [a, b] = [el.selectionStart ?? answer.value.length, el.selectionEnd ?? answer.value.length]
  answer.value = answer.value.slice(0, a) + ch + answer.value.slice(b)
  nextTick(() => {
    el.focus()
    el.setSelectionRange(a + ch.length, a + ch.length)
  })
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') go('verbs')
  else if (e.key === 'Enter' && document.activeElement !== input.value && verdict.value) {
    e.preventDefault()
    next()
  }
}
onMounted(() => {
  practiceVerb.value = null
  addEventListener('keydown', onKey)
  next()
})
onBeforeUnmount(() => {
  removeEventListener('keydown', onKey)
  stopVoice()
})
const VERDICT = {
  right: { label: 'Correct', cls: 'bg-good/14 text-good-ink' },
  accents: { label: 'Almost: check the accents', cls: 'bg-warn/15 text-warn-ink' },
  wrong: { label: 'Not quite', cls: 'bg-bad/12 text-bad-ink' },
} as const
</script>

<template>
  <div class="mx-auto flex w-full max-w-2xl flex-1 flex-col lg:pt-6">
    <div class="mb-2 flex h-11 items-center gap-2 pt-1 text-[14px] text-ink-2 sm:mb-3">
      <button class="btn-plain btn-sm -ml-2 pl-1.5" @click="go('verbs')">
        <svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <div class="segmented mx-auto" role="group" aria-label="Practice">
        <button class="segment h-8 px-4 text-[13px]" :aria-pressed="mode === 'write'" @click="setMode('write')">Write</button>
        <button class="segment h-8 px-4 text-[13px]" :aria-pressed="mode === 'listen'" @click="setMode('listen')">Listen</button>
      </div>
      <span class="min-w-14 text-right font-medium tabular-nums" :title="`${score.right} right out of ${score.total}`">{{ score.right }}/{{ score.total }}</span>
    </div>

    <!-- What to ask: tenses or forms -->
    <div class="-mx-4 mb-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div class="flex w-max gap-2 pb-1 sm:w-auto sm:flex-wrap">
        <button v-if="only" class="chip" aria-pressed="true" :aria-label="`Only ${only}: show all verbs`" @click="(only = null), next()">
          {{ only }}
          <svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 8 8M14 6l-8 8" /></svg>
        </button>
        <button v-for="c in CHOICES" :key="c.id" class="chip" :aria-pressed="picks.includes(c.id)" @click="toggle(c.id)">{{ c.label }}</button>
      </div>
    </div>

    <p v-if="!q" class="m-auto py-16 text-center text-ink-2">No verbs to practice in this deck.</p>

    <section v-else class="tile card-in flex flex-col gap-5 p-5 sm:p-8" :lang="lang">
      <!-- The question -->
      <div v-if="mode === 'write' || verdict" class="flex flex-col items-center gap-2 text-center">
        <div class="flex items-center gap-2">
          <p class="text-[28px] font-semibold tracking-tight sm:text-[32px]">{{ q.verb.name }}</p>
          <VoiceButton :phrase="[{ text: q.verb.name, ...(q.verb.en ? { role: 'verb' as const } : {}) }]" :label="q.verb.name" />
        </div>
        <p v-if="q.verb.translation" class="text-[15px] text-ink-2" lang="it">{{ q.verb.translation }}</p>
        <span class="pill bg-accent/10 px-3 py-1 text-[14px] text-accent">{{ q.what }}</span>
      </div>
      <div v-else class="flex flex-col items-center gap-3 py-2 text-center">
        <VoiceButton ref="listenButton" :phrase="q.phrase" label="the form to write" size="xl" />
        <p class="text-[15px] text-ink-2">{{ french ? 'Écoute, puis écris le verbe.' : 'Listen, then write the verb.' }}</p>
      </div>

      <!-- The answer -->
      <form class="flex flex-col gap-3" @submit.prevent="submit">
        <label class="flex items-center gap-3 rounded-[22px] bg-surface-2 p-1.5 pl-4 ring-1 transition" :class="verdict ? 'ring-transparent' : 'ring-transparent focus-within:ring-accent'">
          <span class="shrink-0 text-[18px] text-ink-3">{{ q.lead }}</span>
          <input
            ref="input"
            v-model="answer"
            class="h-12 min-w-0 flex-1 bg-transparent text-[20px] outline-none"
            :readonly="!!verdict"
            autocapitalize="off"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
            enterkeyhint="done"
            :aria-label="`${q.lead} …`"
            :placeholder="mode === 'listen' ? (french ? 'ce que tu entends' : 'what you hear') : '…'"
          />
        </label>
        <div v-if="french && !verdict" class="flex flex-wrap justify-center gap-1.5">
          <button v-for="a in ACCENTS" :key="a" type="button" class="btn-soft btn-xs btn-icon text-[15px] font-medium" @pointerdown.prevent @click="insert(a)">{{ a }}</button>
        </div>

        <div v-if="verdict" class="flex flex-col gap-2 rounded-2xl bg-surface-2 p-4" aria-live="polite">
          <span class="pill self-start px-3 py-1 text-[14px] font-semibold" :class="VERDICT[verdict].cls">{{ VERDICT[verdict].label }}</span>
          <div class="flex items-center gap-3">
            <p class="min-w-0 flex-1 text-[20px] font-medium">{{ q.full }}</p>
            <VoiceButton :phrase="q.phrase" :label="q.full" />
          </div>
          <p v-if="q.answers.length > 1 && q.verb.en" class="text-[13px] text-ink-3">Also right: {{ q.answers.join(', ') }}</p>
          <p v-if="mode === 'listen'" class="text-[13px] text-ink-2">{{ q.verb.name }} · {{ q.what }}</p>
        </div>

        <button type="submit" class="btn-primary btn-xl w-full" :disabled="!verdict && !answer.trim()">
          {{ verdict ? 'Next' : 'Check' }}
        </button>
      </form>
    </section>
  </div>
</template>
