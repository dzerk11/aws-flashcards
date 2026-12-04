import { computed, reactive, ref, watch } from 'vue'
import type { CardState, Deck, Direction, Filter, Mode, Progress } from '@/types'
import { dayKey, emptyProgress, record } from './scheduler'
import { CloudStore, LocalStore, applyOpsLocally, flagState, pendingCount, practiceAttempt, syncState, type Op, type ProgressStore } from './store'

export { pendingCount, syncState }
import { authEnabled, initAuth } from './auth'
import { AuthError } from './api'
import { buildDeck } from './deck'
import { loadDeckBundles } from './decks'
import { pronounceAvailable } from './pronounce'
import { recorderSupported } from './recorder'

// In production the server is the only copy of the progress; locally (no sign-in) the browser is.
const store: ProgressStore = authEnabled
  ? new CloudStore((id, p) => {
      if (id === deck.value?.id) progress.value = p
    })
  : new LocalStore()

/* ---------- app status ---------- */

export const status = ref<'loading' | 'signed-out' | 'ready' | 'error'>('loading')
export const errorMessage = ref('')

/* ---------- decks ---------- */

const DECK_KEY = 'flashcards:deck'
export const decks = ref<Deck[]>([])
export const deckId = ref<string>(readLocal(DECK_KEY) ?? '')
export const deck = computed<Deck | undefined>(() => decks.value.find((d) => d.id === deckId.value) ?? decks.value[0])
export const cards = computed(() => deck.value?.cards ?? [])
/** Say it (pronunciation scoring) works on US English vocabulary decks, where the browser can record. */
export const sayAvailable = computed(() => deck.value?.kind === 'vocab' && deck.value.lang === 'en-US' && pronounceAvailable && recorderSupported)
/** From this step on a card of the current deck counts as mastered. */
export const masteredStep = computed(() => deck.value?.schedule.masteredStep ?? 3)

/* ---------- progress of the current deck ---------- */

export const progress = ref<Progress>(emptyProgress())

/** What's needed to take an answer back. */
export interface UndoEntry {
  cardId: string
  prev: CardState | undefined
  day: string
  knew: boolean
}

const opId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

/** Records an answer for the current deck and returns what's needed to undo it. */
export function answerCard(cardId: string, knew: boolean, mode: Mode): UndoEntry | undefined {
  const d = deck.value
  if (!d) return
  const at = now()
  const prev = progress.value.cards[cardId]
  const next = record(progress.value, cardId, knew, at, mode, d.schedule)
  progress.value = next
  const day = dayKey(at)
  store.commit(d.id, next, { kind: 'answer', opId: opId(), cardId, state: next.cards[cardId], day, knew })
  return { cardId, prev, day, knew }
}

/** Takes back an answer: restores the card's previous state and removes it from the day's count. */
export function undoAnswer(u: UndoEntry) {
  const d = deck.value
  if (!d) return
  const cards = { ...progress.value.cards }
  if (u.prev) cards[u.cardId] = u.prev
  else delete cards[u.cardId]
  const days = { ...progress.value.days }
  const today = { ...(days[u.day] ?? { right: 0, wrong: 0 }) }
  if (u.knew) today.right = Math.max(0, today.right - 1)
  else today.wrong = Math.max(0, today.wrong - 1)
  days[u.day] = today
  progress.value = { ...progress.value, cards, days }
  store.commit(d.id, progress.value, { kind: 'undo', opId: opId(), cardId: u.cardId, state: u.prev ?? null, day: u.day, knew: u.knew })
}

/** Records one attempt at a practice question. Practice results don't touch cards or daily stats. */
export function answerPractice(questionId: string, correct: boolean) {
  const d = deck.value
  if (!d) return
  const at = now()
  const practice = { ...(progress.value.practice ?? {}) }
  practice[questionId] = practiceAttempt(practice[questionId], correct, at)
  progress.value = { ...progress.value, practice }
  store.commit(d.id, progress.value, { kind: 'practice', opId: opId(), questionId, correct, at })
}

/** Flags a card for fixing (or clears the flag), with an optional note. Flags don't affect scheduling. */
export function setFlag(cardId: string, on: boolean, note?: string) {
  const d = deck.value
  if (!d) return
  const at = now()
  const flags = { ...(progress.value.flags ?? {}), [cardId]: flagState(on, at, note) }
  progress.value = { ...progress.value, flags }
  store.commit(d.id, progress.value, { kind: 'flag', opId: opId(), cardId, on, note, at })
}

/** Records one scored recording: the card's score (none for a free text) and each sound's score in it. */
export function recordPronunciation(cardId: string | undefined, score: number, sounds: Record<string, number>) {
  const d = deck.value
  if (!d) return
  const op: Op = { kind: 'pron', opId: opId(), ...(cardId ? { cardId } : {}), score, sounds, at: now() }
  progress.value = applyOpsLocally(progress.value, [op])
  store.commit(d.id, progress.value, op)
}

/** Clears the current deck's progress. */
export function resetProgress() {
  const d = deck.value
  if (!d) return
  progress.value = emptyProgress()
  store.commit(d.id, progress.value, { kind: 'reset', opId: opId() })
}

/** Merges an exported progress file into the current deck. */
export async function importProgress(p: Progress) {
  const d = deck.value
  if (!d) return
  progress.value = await store.importMerge(d.id, p)
}

export async function selectDeck(id: string) {
  if (id === deck.value?.id && status.value === 'ready') return
  deckId.value = id
  writeLocal(DECK_KEY, id)
  filter.topics.splice(0)
  filter.tags.splice(0)
  filter.highYield = false
  progress.value = await store.load(id)
}

/** Sends any unsaved answers now (used by the sync indicator). */
export function syncNow() {
  store.retry()
}

/** Signs in (if needed), loads the decks and the current deck's progress. */
export async function init() {
  status.value = 'loading'
  try {
    if (!(await initAuth())) {
      status.value = 'signed-out'
      return
    }
    decks.value = (await loadDeckBundles()).map(buildDeck).sort((a, b) => a.name.localeCompare(b.name))
    if (!decks.value.length) throw new Error('No decks found')
    const current = deck.value!
    deckId.value = current.id
    const valid = filter.topics.filter((t) => current.topics.includes(t))
    filter.topics.splice(0, filter.topics.length, ...valid)
    const tagIds = new Set((current.tags ?? []).map((t) => t.id))
    const validTags = filter.tags.filter((t) => tagIds.has(t))
    filter.tags.splice(0, filter.tags.length, ...validTags)
    if (!current.hasHighYield) filter.highYield = false
    progress.value = await store.load(current.id)
    status.value = 'ready'
  } catch (e) {
    if (e instanceof AuthError) {
      status.value = 'signed-out'
      return
    }
    errorMessage.value = (e as Error).message
    status.value = 'error'
  }
}

/* ---------- clock (with a dev-only offset for testing intervals) ---------- */

export const devMode = new URLSearchParams(location.search).has('dev')
export const timeOffset = ref(0)
/** Ticks every 15 s so "due" counts refresh on their own. */
export const tick = ref(0)
setInterval(() => tick.value++, 15_000)

export function now(): number {
  return Date.now() + timeOffset.value
}

/* ---------- filter, kept per browser ---------- */

const FILTER_KEY = 'flashcards:filter'

function loadFilter(): Filter {
  try {
    const f = JSON.parse(readLocal(FILTER_KEY) ?? '')
    return { topics: f.topics ?? [], weakOnly: !!f.weakOnly, highYield: !!f.highYield, tags: Array.isArray(f.tags) ? f.tags : [] }
  } catch {
    return { topics: [], weakOnly: false, highYield: false, tags: [] }
  }
}

export const filter = reactive<Filter>(loadFilter())

watch(filter, (f) => writeLocal(FILTER_KEY, JSON.stringify(f)))

/** True when any filter narrows the cards. */
export const filtered = computed(() => filter.topics.length > 0 || filter.weakOnly || filter.highYield || filter.tags.length > 0)

/* ---------- vocabulary study settings, kept per browser and per deck ---------- */

export interface VocabPrefs {
  direction: Direction
  /** Show the translation on cards that have a definition (decks without definitions always show it). */
  showTranslation: boolean
  /** Say the word when the card turns. */
  autoSpeak: boolean
  /** Chosen voice name (empty: the best one available for the deck's language). */
  voice: string
  rate: number
}

const PREFS_KEY = 'flashcards:vocab'
const allPrefs = reactive<Record<string, Partial<VocabPrefs>>>(readJson(PREFS_KEY) ?? {})
watch(allPrefs, (p) => writeLocal(PREFS_KEY, JSON.stringify(p)))

/** The current deck's settings, with defaults. Writing to it saves them. */
export const prefs = computed<VocabPrefs>(() => {
  const d = deck.value
  const saved = (d && allPrefs[d.id]) || {}
  const showTranslation = saved.showTranslation ?? d?.showTranslation ?? true
  const directions = d?.directions ?? []
  const fallback = d?.defaultDirection && directions.includes(d.defaultDirection) ? d.defaultDirection : directions[0] ?? 'word'
  return {
    direction: saved.direction && directions.includes(saved.direction) ? saved.direction : fallback,
    showTranslation,
    autoSpeak: saved.autoSpeak ?? true,
    voice: saved.voice ?? '',
    rate: saved.rate ?? 1,
  }
})

/**
 * The directions offered for the current deck. Translation → word stays available even with the
 * translation hidden: that setting only hides the Italian next to the English definition.
 */
export const directions = computed(() => deck.value?.directions ?? [])

/** Whether this card's translation is shown: always without a definition, otherwise as set. */
export const showsTranslation = (c: { definition?: string; translation?: string }) => !!c.translation && (!c.definition || prefs.value.showTranslation)

export function setPref<K extends keyof VocabPrefs>(k: K, v: VocabPrefs[K]) {
  const d = deck.value
  if (!d) return
  allPrefs[d.id] = { ...allPrefs[d.id], [k]: v }
}

/* ---------- helpers ---------- */

function readJson<T>(k: string): T | null {
  try {
    return JSON.parse(readLocal(k) ?? 'null')
  } catch {
    return null
  }
}
function readLocal(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function writeLocal(k: string, v: string) {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* ignore */
  }
}
