import type { CardState, Progress } from '@/types'
import { emptyProgress } from './scheduler'
import { api } from './api'

/**
 * Where a deck's progress lives. LocalStorageStore keeps it in this browser;
 * ApiStore syncs it through API Gateway → Lambda → DynamoDB and keeps a local copy.
 */
export interface ProgressStore {
  load(deckId: string): Promise<Progress>
  save(deckId: string, p: Progress): Promise<void>
}

const key = (deckId: string) => `flashcards:progress:${deckId}`
/** Progress saved before the app supported several decks (it was all AWS SAA). */
const LEGACY_KEY = 'saa-cards:progress:v1'
const LEGACY_DECK = 'aws-saa'

export class LocalStorageStore implements ProgressStore {
  async load(deckId: string): Promise<Progress> {
    try {
      const raw = localStorage.getItem(key(deckId)) ?? (deckId === LEGACY_DECK ? localStorage.getItem(LEGACY_KEY) : null)
      return raw ? parseProgress(raw) : emptyProgress()
    } catch {
      return emptyProgress()
    }
  }

  async save(deckId: string, p: Progress): Promise<void> {
    try {
      localStorage.setItem(key(deckId), JSON.stringify(p))
      if (deckId === LEGACY_DECK) localStorage.removeItem(LEGACY_KEY)
    } catch {
      // Storage full or blocked: progress stays in memory for this tab.
    }
  }
}

export class ApiStore implements ProgressStore {
  private local = new LocalStorageStore()

  async load(deckId: string): Promise<Progress> {
    const local = await this.local.load(deckId)
    let remote = emptyProgress()
    try {
      const res = await api(`/api/progress/${encodeURIComponent(deckId)}`)
      if (res.ok) remote = parseProgress(await res.text())
    } catch (e) {
      console.warn('Could not load synced progress, using this browser’s copy', e)
      return local
    }
    const merged = mergeProgress(local, remote)
    await this.local.save(deckId, merged)
    return merged
  }

  async save(deckId: string, p: Progress): Promise<void> {
    await this.local.save(deckId, p)
    try {
      await api(`/api/progress/${encodeURIComponent(deckId)}`, { method: 'PUT', body: JSON.stringify(p), keepalive: true })
    } catch (e) {
      // The local copy is kept; the next save or load sends it again.
      console.warn('Could not sync progress', e)
    }
  }
}

/** Parses and sanity-checks a progress file. Throws on bad input. */
export function parseProgress(raw: string): Progress {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || typeof data.cards !== 'object' || data.cards === null) {
    throw new Error('Not a Flashcards progress file')
  }
  return { version: 1, cards: data.cards, days: data.days ?? {} }
}

/** Combines two copies of the same deck's progress: per card the most recently answered wins; per day the larger counts win. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const cards: Record<string, CardState> = { ...a.cards }
  for (const [id, s] of Object.entries(b.cards)) {
    const mine = cards[id]
    if (!mine || s.lastAt > mine.lastAt || (s.lastAt === mine.lastAt && s.seen > mine.seen)) cards[id] = s
  }
  const days = { ...a.days }
  for (const [d, s] of Object.entries(b.days)) {
    const mine = days[d]
    days[d] = mine ? { right: Math.max(mine.right, s.right), wrong: Math.max(mine.wrong, s.wrong) } : s
  }
  return { version: 1, cards, days }
}

export function downloadProgress(deckId: string, p: Progress): void {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `flashcards-${deckId}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
