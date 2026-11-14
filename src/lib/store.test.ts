import { describe, expect, it } from 'vitest'
import { mergeProgress, parseProgress } from './store'
import { emptyProgress, record } from './scheduler'

describe('parseProgress', () => {
  it('round-trips an exported progress file', () => {
    const p = record(emptyProgress(), 's3-001', false, Date.now(), 'srs')
    expect(parseProgress(JSON.stringify(p))).toEqual(p)
  })

  it('rejects files that are not progress exports', () => {
    expect(() => parseProgress('{"foo":1}')).toThrow('Not a Flashcards progress file')
    expect(() => parseProgress('not json')).toThrow()
  })
})

describe('mergeProgress', () => {
  const T = new Date(2026, 10, 14, 10).getTime()

  it('keeps the most recently answered state of each card', () => {
    const laptop = record(record(emptyProgress(), 'a', true, T, 'srs'), 'b', false, T + 5, 'srs')
    const phone = record(record(emptyProgress(), 'a', false, T + 10, 'srs'), 'c', true, T, 'srs')
    const m = mergeProgress(laptop, phone)
    expect(m.cards.a).toEqual(phone.cards.a)
    expect(m.cards.b).toEqual(laptop.cards.b)
    expect(m.cards.c).toEqual(phone.cards.c)
  })

  it('takes the larger daily counts and is symmetric', () => {
    const a = record(record(emptyProgress(), 'x', true, T, 'srs'), 'y', true, T, 'srs')
    const b = record(emptyProgress(), 'z', false, T, 'srs')
    expect(Object.values(mergeProgress(a, b).days)).toEqual([{ right: 2, wrong: 1 }])
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a))
  })
})
