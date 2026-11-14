import { computed, reactive, ref, watch } from 'vue'
import type { Deck, Filter, Mode, Progress } from '@/types'
import { emptyProgress, record } from './scheduler'
import { ApiStore, LocalStorageStore, type ProgressStore } from './store'
import { authEnabled, initAuth } from './auth'
import { AuthError } from './api'
import { buildDeck } from './deck'
import { loadDeckBundles } from './decks'

const store: ProgressStore = authEnabled ? new ApiStore() : new LocalStorageStore()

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

let saveTimer: ReturnType<typeof setTimeout> | undefined
let pendingDeck = ''
function flush() {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (pendingDeck) store.save(pendingDeck, progress.value)
  pendingDeck = ''
}
function scheduleSave() {
  pendingDeck = deck.value?.id ?? ''
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flush, authEnabled ? 1500 : 250)
}
// Flush pending writes when the tab is hidden or closed.
addEventListener('pagehide', flush)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush()
})

export function setProgress(p: Progress) {
  progress.value = p
  scheduleSave()
}

export function answerCard(cardId: string, knew: boolean, mode: Mode) {
  setProgress(record(progress.value, cardId, knew, now(), mode))
}

export async function selectDeck(id: string) {
  if (id === deck.value?.id && status.value === 'ready') return
  flush()
  deckId.value = id
  writeLocal(DECK_KEY, id)
  filter.topics.splice(0)
  progress.value = await store.load(id)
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
    return { topics: f.topics ?? [], weakOnly: !!f.weakOnly }
  } catch {
    return { topics: [], weakOnly: false }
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
