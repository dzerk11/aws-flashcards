import { describe, expect, it } from 'vitest'
import { applyOpsLocally, mergeProgress, parseProgress, type Op } from './store'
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

describe('applyOpsLocally (mirrors the server rules)', () => {
  const T = new Date(2026, 10, 15, 9).getTime()
  const answered = (id: string, knew: boolean, at: number): Op => {
    const p = record(emptyProgress(), id, knew, at, 'srs')
    return { kind: 'answer', opId: `${id}-${at}`, cardId: id, state: p.cards[id], day: '2026-11-15', knew }
  }

  it('adds pending answers on top of the server copy', () => {
    const server = record(emptyProgress(), 'a', true, T, 'srs')
    const view = applyOpsLocally(server, [answered('b', false, T + 1)])
    expect(Object.keys(view.cards).sort()).toEqual(['a', 'b'])
    expect(view.days['2026-11-15']).toEqual({ right: 1, wrong: 1 })
  })

  it('keeps a newer server answer over an older pending one', () => {
    const server = record(emptyProgress(), 'a', true, T + 100, 'srs')
    expect(applyOpsLocally(server, [answered('a', false, T)]).cards.a.lastAt).toBe(T + 100)
  })

  it('undo restores, reset clears', () => {
    const a = answered('a', true, T)
    const undone = applyOpsLocally(emptyProgress(), [a, { kind: 'undo', opId: 'u', cardId: 'a', state: null, day: a.day, knew: true }])
    expect(undone.cards).toEqual({})
    expect(undone.days['2026-11-15']).toEqual({ right: 0, wrong: 0 })
    expect(applyOpsLocally(record(emptyProgress(), 'x', true, T, 'srs'), [{ kind: 'reset', opId: 'r' }])).toEqual(emptyProgress())
  })
})

describe('practice results', () => {
  it('pending practice attempts show on top of the server copy, and parse keeps them', () => {
    const ops: Op[] = [
      { kind: 'practice', opId: '1', questionId: 'q1', correct: true, at: 5 },
      { kind: 'practice', opId: '2', questionId: 'q1', correct: false, at: 9 },
    ]
    const view = applyOpsLocally(emptyProgress(), ops)
    expect(view.practice?.q1).toEqual({ seen: 2, right: 1, wrong: 1, lastAt: 9, last: false })
    expect(parseProgress(JSON.stringify(view)).practice?.q1.seen).toBe(2)
  })
})

describe('flags', () => {
  it('pending flags show on top of the server copy, the newest wins, and parse keeps them', () => {
    const server: Progress = { version: 1, cards: {}, days: {}, flags: { c: { on: true, at: 50 } } }
    const view = applyOpsLocally(server, [
      { kind: 'flag', opId: '1', cardId: 'c', on: false, at: 40 }, // older than the server's
      { kind: 'flag', opId: '2', cardId: 'd', on: true, note: ' wrong translation ', at: 60 },
    ])
    expect(view.flags).toEqual({ c: { on: true, at: 50 }, d: { on: true, at: 60, note: 'wrong translation' } })
    expect(parseProgress(JSON.stringify(view)).flags).toEqual(view.flags)
    expect(mergeProgress(view, { version: 1, cards: {}, days: {}, flags: { c: { on: false, at: 70 } } }).flags?.c).toEqual({ on: false, at: 70 })
  })
})
