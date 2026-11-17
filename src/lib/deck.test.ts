import { describe, expect, it } from 'vitest'
import { buildDeck, LOW_PRIORITY_FACTOR } from './deck'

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

  it('weights cards by chapter and priority', () => {
    const d = buildDeck({
      meta: { id: 'd', name: 'D', weights: { '1': 3 } },
      chapters: [{ chapter: 1, topic: 'A', cards: [{ id: 'x', front: 'q', back: 'a', tags: [] }, { id: 'y', front: 'q2', back: 'a', tags: [], priority: 'low' }] }, chapters[0]],
    })
    expect(Object.fromEntries(d.cards.map((c) => [c.id, c.weight]))).toEqual({ x: 3, y: 3 * LOW_PRIORITY_FACTOR, b1: 1 })
  })

  it('without groups puts every topic in one list', () => {
    expect(buildDeck({ meta: { id: 'd', name: 'D' }, chapters }).topicGroups).toEqual([{ name: 'Topics', topics: ['A', 'B', 'C'] }])
  })

  it('marks the top-weight topics as high-yield, without low-priority cards', () => {
    const ch = [
      { chapter: 1, topic: 'A', cards: [{ id: 'a1', front: 'q', back: 'a', tags: [] }, { id: 'a2', front: 'q2', back: 'a', tags: [], priority: 'low' as const }] },
      { chapter: 2, topic: 'B', cards: [{ id: 'b1', front: 'q', back: 'a', tags: [] }] },
    ]
    const d = buildDeck({ meta: { id: 'd', name: 'D', weights: { '1': 3, '2': 1 } }, chapters: ch })
    expect(d.hasHighYield).toBe(true)
    expect(d.cards.filter((c) => c.highYield).map((c) => c.id)).toEqual(['a1'])
    // Without weights every topic is equal, so the filter is hidden.
    expect(buildDeck({ meta: { id: 'd', name: 'D' }, chapters: ch }).hasHighYield).toBe(false)
  })
})
