import { computed, reactive, ref, watch } from 'vue'
import type { CardState, Deck, Filter, Mode, Progress } from '@/types'
import { dayKey, emptyProgress, record } from './scheduler'
import { CloudStore, LocalStore, pendingCount, practiceAttempt, syncState, type ProgressStore } from './store'

export { pendingCount, syncState }
import { authEnabled, initAuth } from './auth'
import { AuthError } from './api'
import { buildDeck } from './deck'
import { loadDeckBundles } from './decks'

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
  const next = record(progress.value, cardId, knew, at, mode)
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
    return { topics: f.topics ?? [], weakOnly: !!f.weakOnly, highYield: !!f.highYield }
  } catch {
    return { topics: [], weakOnly: false, highYield: false }
  }
}

export const filter = reactive<Filter>(loadFilter())

watch(filter, (f) => writeLocal(FILTER_KEY, JSON.stringify(f)))

/* ---------- helpers ---------- */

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
