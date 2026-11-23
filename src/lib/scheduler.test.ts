import { describe, expect, it } from 'vitest'
import type { Card, Progress } from '@/types'
import {
  DAY, DEFAULT_SCHEDULE, HOUR, MINUTE, answer, counts, emptyProgress, filterCards,
  newCardPace, nextAhead, nextRandom, nextSrs, pickWeighted, record, streak, toSchedule,
} from './scheduler'

const AGAIN_DELAY = DEFAULT_SCHEDULE.again
const MASTERED_STEP = DEFAULT_SCHEDULE.masteredStep

const NOW = new Date(2026, 10, 14, 10, 0, 0).getTime()

function card(id: string, extra: Partial<Card> = {}): Card {
  return { id, topic: 'S3', chapter: 6, front: id, back: id, tags: [], weight: 1, highYield: true, ...extra }
}

describe('answer', () => {
  it('new card known → step 1, due in 1 hour', () => {
    const s = answer(undefined, true, NOW)
    expect(s).toMatchObject({ step: 1, dueAt: NOW + HOUR, seen: 1, right: 1, wrong: 0 })
  })

  it('known again → 1 day, then 3 days, then stays mastered', () => {
    let s = answer(undefined, true, NOW)
    s = answer(s, true, NOW)
    expect(s).toMatchObject({ step: 2, dueAt: NOW + DAY })
    s = answer(s, true, NOW)
    expect(s).toMatchObject({ step: MASTERED_STEP, dueAt: NOW + 3 * DAY })
    s = answer(s, true, NOW)
    expect(s).toMatchObject({ step: MASTERED_STEP, dueAt: NOW + 3 * DAY, right: 4 })
  })

  it("didn't know → step 0, due in 10 minutes", () => {
    let s = answer(undefined, true, NOW)
    s = answer(s, true, NOW)
    s = answer(s, false, NOW)
    expect(s).toMatchObject({ step: 0, dueAt: NOW + AGAIN_DELAY, wrong: 1, seen: 3 })
    expect(AGAIN_DELAY).toBe(10 * 60_000)
  })

  it('random mode: known on a scheduled card only updates counts', () => {
    const s0 = answer(undefined, true, NOW)
    const s = answer(s0, true, NOW + 5000, 'random')
    expect(s).toMatchObject({ step: 1, dueAt: NOW + HOUR, right: 2, seen: 2 })
  })

  it('random mode: known on a new card schedules it like SRS', () => {
    expect(answer(undefined, true, NOW, 'random')).toMatchObject({ step: 1, dueAt: NOW + HOUR })
  })

  it('random mode: wrong resets the schedule to 10 minutes', () => {
    let s = answer(undefined, true, NOW)
    s = answer(s, true, NOW)
    s = answer(s, false, NOW, 'random')
    expect(s).toMatchObject({ step: 0, dueAt: NOW + AGAIN_DELAY })
  })

  it('does not mutate the previous state', () => {
    const s0 = answer(undefined, true, NOW)
    answer(s0, false, NOW)
    expect(s0.step).toBe(1)
  })
})

describe('nextSrs', () => {
  const cards = [card('a'), card('b'), card('c')]

  it('serves a random new card when nothing is due', () => {
    expect(nextSrs(cards, emptyProgress(), NOW, undefined, () => 0).card?.id).toBe('a')
    expect(nextSrs(cards, emptyProgress(), NOW, undefined, () => 0.99).card?.id).toBe('c')
    const picked = new Set(Array.from({ length: 200 }, () => nextSrs(cards, emptyProgress(), NOW).card?.id))
    expect(picked).toEqual(new Set(['a', 'b', 'c']))
  })

  it('serves due cards before new ones, most overdue first', () => {
    const p: Progress = emptyProgress()
    p.cards.c = answer(undefined, false, NOW - 20 * 60_000) // due 10 min ago
    p.cards.b = answer(undefined, false, NOW - 15 * 60_000) // due 5 min ago
    expect(nextSrs(cards, p, NOW).card?.id).toBe('c')
  })

  it('skips the card just shown when another is available', () => {
    const p = emptyProgress()
    p.cards.a = answer(undefined, false, NOW - 20 * 60_000)
    expect(['b', 'c']).toContain(nextSrs(cards, p, NOW, 'a').card?.id)
    expect(nextSrs([cards[0]], p, NOW, 'a').card?.id).toBe('a')
  })

  it('returns the next due time when nothing is due and nothing is new', () => {
    let p = emptyProgress()
    p = record(p, 'a', false, NOW, 'srs')
    p = record(p, 'b', true, NOW, 'srs')
    p = record(p, 'c', true, NOW, 'srs')
    const r = nextSrs(cards, p, NOW + 1000)
    expect(r.card).toBeNull()
    if (!r.card) expect(r.nextDueAt).toBe(NOW + AGAIN_DELAY)
    expect(nextSrs(cards, p, NOW + AGAIN_DELAY).card?.id).toBe('a')
  })
})

describe('nextRandom / nextAhead', () => {
  const cards = ['a', 'b', 'c', 'd'].map((id) => card(id))

  it('never returns a recent card while others are left', () => {
    for (let i = 0; i < 50; i++) {
      const c = nextRandom(cards, ['a', 'b', 'c'])
      expect(c?.id).toBe('d')
    }
  })

  it('falls back to anything but the last card when all are recent', () => {
    for (let i = 0; i < 50; i++) {
      expect(nextRandom(cards, ['a', 'b', 'c', 'd'])?.id).not.toBe('d')
    }
  })

  it('handles empty and single-card decks', () => {
    expect(nextRandom([], [])).toBeNull()
    expect(nextRandom([cards[0]], ['a'])?.id).toBe('a')
  })

  it('study ahead only picks studied cards that are not due', () => {
    let p = emptyProgress()
    p = record(p, 'b', true, NOW, 'srs')
    expect(nextAhead(cards, p, NOW + 1, [])?.id).toBe('b')
  })
})

describe('filters, counts, streak', () => {
  it('filters by topic and weak', () => {
    const cards = [card('a', { tags: ['numbers'] }), card('b', { topic: 'VPC' }), card('c')]
    let p = emptyProgress()
    p = record(p, 'c', false, NOW, 'srs')
    expect(filterCards(cards, p, { topics: ['VPC'], weakOnly: false, highYield: false }).map((c) => c.id)).toEqual(['b'])
    expect(filterCards(cards, p, { topics: [], weakOnly: true, highYield: false }).map((c) => c.id)).toEqual(['c'])
  })

  it('counts due / new / learning / mastered', () => {
    const cards = ['a', 'b', 'c'].map((id) => card(id))
    const p = emptyProgress()
    p.cards.a = { step: 3, dueAt: NOW + DAY, seen: 3, right: 3, wrong: 0, lastAt: NOW }
    p.cards.b = { step: 0, dueAt: NOW - 1, seen: 1, right: 0, wrong: 1, lastAt: NOW }
    expect(counts(cards, p, NOW)).toEqual({ total: 3, due: 1, fresh: 1, learning: 1, mastered: 1 })
  })

  it('records daily stats and computes the streak', () => {
    let p = emptyProgress()
    p = record(p, 'a', true, NOW - 2 * DAY, 'srs')
    p = record(p, 'a', true, NOW - DAY, 'srs')
    expect(streak(p, NOW)).toBe(2) // nothing today yet, streak runs to yesterday
    p = record(p, 'a', false, NOW, 'srs')
    expect(streak(p, NOW)).toBe(3)
    expect(Object.values(p.days).reduce((n, d) => n + d.right + d.wrong, 0)).toBe(3)
  })
})

describe('weighted picks', () => {
  it('picks in proportion to weight', () => {
    const cards = [card('heavy', { weight: 3 }), card('light', { weight: 1 })]
    const n = 4000
    let heavy = 0
    for (let i = 0; i < n; i++) if (pickWeighted(cards)?.id === 'heavy') heavy++
    expect(heavy / n).toBeGreaterThan(0.7)
    expect(heavy / n).toBeLessThan(0.8)
  })

  it('maps the random number across the weights', () => {
    const cards = [card('a', { weight: 1 }), card('b', { weight: 3 })]
    expect(pickWeighted(cards, () => 0.2)?.id).toBe('a')
    expect(pickWeighted(cards, () => 0.3)?.id).toBe('b')
    expect(pickWeighted([], () => 0.5)).toBeNull()
  })

  it('new SRS cards favour heavy topics but still show light ones', () => {
    const cards = [card('h', { weight: 3 }), card('l', { weight: 0.3 })]
    const seen = new Set(Array.from({ length: 300 }, () => nextSrs(cards, emptyProgress(), NOW).card?.id))
    expect(seen).toEqual(new Set(['h', 'l']))
  })
})

describe('newCardPace', () => {
  // NOW is Sat 14 Nov 2026 10:00; exam Fri 20 Nov 09:00 → new cards by Wed 18 → 5 days (14–18).
  const exam = new Date(2026, 10, 20, 9, 0, 0).getTime()

  it('spreads the unseen cards over the days left before the target day', () => {
    const cards = Array.from({ length: 23 }, (_, i) => card(`c${i}`))
    const pace = newCardPace(cards, emptyProgress(), NOW, exam)
    expect(pace).toMatchObject({ perDay: 5, today: 0, left: 23 })
    expect(pace.target).toEqual(new Date(2026, 10, 18))
  })

  it('counts cards first seen today towards today, not yesterday ones', () => {
    const cards = Array.from({ length: 10 }, (_, i) => card(`c${i}`))
    let p = record(emptyProgress(), 'c0', true, NOW - DAY, 'srs')
    p = record(p, 'c1', false, NOW, 'srs')
    p = record(p, 'c1', true, NOW + 1, 'srs')
    const pace = newCardPace(cards, p, NOW, exam)
    expect(pace).toMatchObject({ today: 1, left: 8, perDay: 2 }) // (8 + 1) / 5 → 2
  })

  it('puts everything on today once the target day has passed', () => {
    const cards = Array.from({ length: 7 }, (_, i) => card(`c${i}`))
    expect(newCardPace(cards, emptyProgress(), exam - 6 * HOUR, exam).perDay).toBe(7)
  })
})

describe('vocabulary ladder (deck.json schedule)', () => {
  const vocab = toSchedule({ againMinutes: 10, days: [1, 3, 7, 14, 30, 90], masteredStep: 4, lapse: { fromStep: 3, back: 2 } })

  it('climbs 1 d → 3 d → 1 w → 2 w → 1 mo → 3 mo, then repeats 3 months', () => {
    let s = answer(undefined, true, NOW, 'srs', vocab)
    const got = [s.dueAt - NOW]
    for (let i = 0; i < 6; i++) {
      s = answer(s, true, NOW, 'srs', vocab)
      got.push(s.dueAt - NOW)
    }
    expect(got.map((ms) => ms / DAY)).toEqual([1, 3, 7, 14, 30, 90, 90])
    expect(s.step).toBe(6)
  })

  it('a miss at 1 week or more drops two steps; below that it resets', () => {
    const at = (step: number) => ({ step, dueAt: NOW, seen: 5, right: 5, wrong: 0, lastAt: NOW - DAY })
    expect(answer(at(5), false, NOW, 'srs', vocab)).toMatchObject({ step: 3, dueAt: NOW + 10 * MINUTE })
    expect(answer(at(3), false, NOW, 'srs', vocab)).toMatchObject({ step: 1 })
    expect(answer(at(2), false, NOW, 'srs', vocab)).toMatchObject({ step: 0 })
    // After the lapse, the next "knew it" uses the lowered step's delay (step 3 → 2 weeks).
    expect(answer(answer(at(5), false, NOW, 'srs', vocab), true, NOW, 'srs', vocab).dueAt).toBe(NOW + 14 * DAY)
  })

  it('counts mastered from the deck\'s mastered step', () => {
    const p: Progress = { version: 1, days: {}, cards: {
      a: { step: 3, dueAt: NOW + DAY, seen: 3, right: 3, wrong: 0, lastAt: NOW },
      b: { step: 4, dueAt: NOW + DAY, seen: 4, right: 4, wrong: 0, lastAt: NOW },
    } }
    expect(counts([card('a'), card('b')], p, NOW, vocab.masteredStep)).toMatchObject({ mastered: 1, learning: 1 })
  })

  it('without a schedule the deck keeps the AWS ladder', () => {
    expect(toSchedule(undefined)).toBe(DEFAULT_SCHEDULE)
    expect(DEFAULT_SCHEDULE.delays).toEqual([HOUR, DAY, 3 * DAY])
  })
})
