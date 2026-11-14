import type { Card } from '@/types'

interface DeckFile {
  chapter: number
  topic: string
  cards: Omit<Card, 'topic' | 'chapter'>[]
}

const files = import.meta.glob<DeckFile>('../data/cards/*.json', { eager: true, import: 'default' })

function load(): Card[] {
  const out: Card[] = []
  const seen = new Set<string>()
  const decks = Object.values(files).sort((a, b) => a.chapter - b.chapter)
  for (const deck of decks) {
    for (const c of deck.cards) {
      if (!c.id || !c.front || !c.back || seen.has(c.id)) {
        console.warn('Skipping invalid or duplicate card', c)
        continue
      }
      seen.add(c.id)
      out.push({ ...c, tags: c.tags ?? [], topic: deck.topic, chapter: deck.chapter })
    }
  }
  return out
}

export const CARDS: Card[] = load()

/** Topics in chapter order. */
export const TOPICS: string[] = [...new Set(CARDS.map((c) => c.topic))]
