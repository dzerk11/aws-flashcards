import type { Progress } from '@/types'
import { emptyProgress } from './scheduler'

/**
 * Where progress lives. LocalStorageStore today; an ApiStore
 * (API Gateway → Lambda → DynamoDB) can implement the same interface later.
 */
export interface ProgressStore {
  load(): Promise<Progress>
  save(p: Progress): Promise<void>
}

const KEY = 'saa-cards:progress:v1'

export class LocalStorageStore implements ProgressStore {
  async load(): Promise<Progress> {
    try {
      const raw = localStorage.getItem(KEY)
      return raw ? parseProgress(raw) : emptyProgress()
    } catch {
      return emptyProgress()
    }
  }

  async save(p: Progress): Promise<void> {
    try {
      localStorage.setItem(KEY, JSON.stringify(p))
    } catch {
      // Storage full or blocked: progress stays in memory for this tab.
    }
  }
}

/** Parses and sanity-checks an exported progress file. Throws on bad input. */
export function parseProgress(raw: string): Progress {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || typeof data.cards !== 'object' || data.cards === null) {
    throw new Error('Not a SAA Cards progress file')
  }
  return { version: 1, cards: data.cards, days: data.days ?? {} }
}

export function downloadProgress(p: Progress): void {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `saa-progress-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
