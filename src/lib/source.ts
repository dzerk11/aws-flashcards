import type { Card, Deck } from '@/types'
import { api } from './api'
import { authEnabled } from './auth'

/** The page of the deck's source a card cites ("Guide p.17" → 17), or null. Same rule as scripts/validate-deck.mjs. */
export function sourcePage(card: Pick<Card, 'src'>, deck: Deck | null | undefined): number | null {
  const source = deck?.source
  const m = card.src?.match(/^(.+?) p\.\s*(\d+)/)
  if (!source || !m || m[1] !== source.label) return null
  const page = Number(m[2])
  return page >= 1 && page <= source.pages ? page : null
}

const cache = new Map<string, Promise<string>>()

/** Loads one page image (behind the sign-in in production) and returns an object URL for <img>. Cached per session. */
export function loadSourcePage(deckId: string, page: number): Promise<string> {
  const key = `${deckId}/${page}`
  let p = cache.get(key)
  if (!p) {
    const path = `/api/source/${encodeURIComponent(deckId)}/${page}`
    p = (authEnabled ? api(path) : fetch(path))
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 404 ? 'This page isn’t available yet.' : `Could not load the page (${res.status})`)
        return URL.createObjectURL(await res.blob())
      })
      .catch((e) => {
        cache.delete(key)
        throw e
      })
    cache.set(key, p)
  }
  return p
}
