import { describe, expect, it } from 'vitest'
import { buildDeck } from './deck'

describe('buildDeck', () => {
  const chapters = [
    { chapter: 2, topic: 'B', cards: [{ id: 'b1', front: 'q', back: 'a', tags: [] }] },
    { chapter: 1, topic: 'A', cards: [{ id: 'a1', front: 'q', back: 'a', tags: [] }, { id: 'a1', front: 'dup', back: 'x', tags: [] }] },
    { chapter: 3, topic: 'C', cards: [{ id: 'c1', front: 'q', back: 'a', tags: [] }] },
  ]

  it('orders cards by chapter and drops duplicates', () => {
    const d = buildDeck({ meta: { id: 'd', name: 'D' }, chapters })
    expect(d.cards.map((c) => c.id)).toEqual(['a1', 'b1', 'c1'])
    expect(d.topics).toEqual(['A', 'B', 'C'])
  })

  it('groups topics, putting unlisted chapters in Other', () => {
    const d = buildDeck({ meta: { id: 'd', name: 'D', groups: [{ name: 'G', chapters: [3, 1] }] }, chapters })
    expect(d.topicGroups).toEqual([
      { name: 'G', topics: ['C', 'A'] },
      { name: 'Other', topics: ['B'] },
    ])
  })

  it('without groups puts every topic in one list', () => {
    expect(buildDeck({ meta: { id: 'd', name: 'D' }, chapters }).topicGroups).toEqual([{ name: 'Topics', topics: ['A', 'B', 'C'] }])
  })
})
