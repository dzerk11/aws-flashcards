import { reactive, ref, watch } from 'vue'
import type { Filter, Mode, Progress } from '@/types'
import { emptyProgress, record } from './scheduler'
import { LocalStorageStore, type ProgressStore } from './store'

const store: ProgressStore = new LocalStorageStore()

export const progress = ref<Progress>(emptyProgress())
export const loaded = ref(false)

store.load().then((p) => {
  progress.value = p
  loaded.value = true
})

let saveTimer: ReturnType<typeof setTimeout> | undefined
function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => store.save(progress.value), 250)
}
// Flush pending writes when the tab is hidden or closed.
addEventListener('pagehide', () => {
  clearTimeout(saveTimer)
  store.save(progress.value)
})

export function setProgress(p: Progress) {
  progress.value = p
  scheduleSave()
}

export function answerCard(cardId: string, knew: boolean, mode: Mode) {
  setProgress(record(progress.value, cardId, knew, now(), mode))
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

const FILTER_KEY = 'saa-cards:filter'

function loadFilter(): Filter {
  try {
    const f = JSON.parse(localStorage.getItem(FILTER_KEY) ?? '')
    return { topics: f.topics ?? [], numbersOnly: !!f.numbersOnly, weakOnly: !!f.weakOnly }
  } catch {
    return { topics: [], numbersOnly: false, weakOnly: false }
  }
}

export const filter = reactive<Filter>(loadFilter())

watch(filter, (f) => {
  try {
    localStorage.setItem(FILTER_KEY, JSON.stringify(f))
  } catch {
    /* ignore */
  }
})
