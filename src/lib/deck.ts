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

/** Topics grouped by exam area, for the home screen. Chapters not listed fall into "Other". */
const GROUP_DEFS: { name: string; chapters: number[] }[] = [
  { name: 'Security & identity', chapters: [1, 15] },
  { name: 'Networking & delivery', chapters: [16, 5, 7] },
  { name: 'Compute', chapters: [2, 3, 10, 11] },
  { name: 'Storage & databases', chapters: [6, 8, 4] },
  { name: 'Integration & data', chapters: [9, 12, 13] },
  { name: 'Operations & exam', chapters: [14, 17, 18, 19] },
]

export interface TopicGroup {
  name: string
  topics: string[]
}

function buildGroups(): TopicGroup[] {
  const topicOf = new Map<number, string>()
  for (const c of CARDS) topicOf.set(c.chapter, c.topic)
  const used = new Set<number>()
  const groups = GROUP_DEFS.map((g) => {
    g.chapters.forEach((ch) => used.add(ch))
    return { name: g.name, topics: g.chapters.map((ch) => topicOf.get(ch)).filter((t): t is string => !!t) }
  })
  const rest = [...topicOf.entries()].filter(([ch]) => !used.has(ch)).map(([, t]) => t)
  if (rest.length) groups.push({ name: 'Other', topics: rest })
  return groups.filter((g) => g.topics.length)
}

export const TOPIC_GROUPS: TopicGroup[] = buildGroups()
