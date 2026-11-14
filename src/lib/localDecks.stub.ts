import type { DeckBundle } from '@/types'

/** Used in builds with sign-in: the cards come only from the API, never from the bundle. */
export async function loadLocal(): Promise<DeckBundle[]> {
  throw new Error('This build loads decks from the API')
}
