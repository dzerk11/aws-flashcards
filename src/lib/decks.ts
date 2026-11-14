import type { DeckBundle } from '@/types'
// Resolved by vite.config.ts: the real loader in local dev, an empty stub in builds that use the API.
import { loadLocal } from '@local-decks'
import { authEnabled } from './auth'
import { api } from './api'

/**
 * Loads every deck. In production (auth on) the cards come from the API, so they are
 * never part of the public JS bundle. In local dev they are read straight from src/data.
 */
export async function loadDeckBundles(): Promise<DeckBundle[]> {
  if (authEnabled) {
    const res = await api('/api/decks')
    if (!res.ok) throw new Error(`Could not load decks (${res.status})`)
    return res.json()
  }
  return loadLocal()
}
