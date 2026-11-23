import type { Card, CardState, Filter, Mode, Progress, Schedule, ScheduleConfig } from '@/types'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** The exam-cramming ladder (AWS deck): 10 min after a miss, then 1 h → 1 day → 3 days, mastered at step 3. */
export const DEFAULT_SCHEDULE: Schedule = { again: 10 * MINUTE, delays: [HOUR, DAY, 3 * DAY], masteredStep: 3 }

/** Turns a deck.json "schedule" (minutes and days) into one in milliseconds. */
export function toSchedule(c: ScheduleConfig | undefined): Schedule {
  if (!c) return DEFAULT_SCHEDULE
  return {
    again: c.againMinutes * MINUTE,
    delays: c.days.map((d) => d * DAY),
    masteredStep: c.masteredStep,
    ...(c.lapse ? { lapse: c.lapse } : {}),
  }
}

export function isMastered(s: CardState | undefined, schedule: Schedule = DEFAULT_SCHEDULE): boolean {
  return !!s && s.step >= schedule.masteredStep
}

export function emptyProgress(): Progress {
  return { version: 1, cards: {}, days: {} }
}

export function dayKey(ts: number): string {
  const d = new Date(ts)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/**
 * Next state of a card after an answer.
 * - Didn't know: due again after `schedule.again` (both modes). The card goes back to step 0, or, with a
 *   soft lapse, only `lapse.back` steps when it had reached `lapse.fromStep`.
 * - Knew it (SRS): the delay for the card's current step (for the default ladder 1 h → 1 day → 3 days),
 *   then one step up; the last delay repeats.
 * - Knew it (random): counts only, unless the card was never scheduled,
 *   in which case it is treated like an SRS answer.
 */
export function answer(
  prev: CardState | undefined,
  knew: boolean,
  now: number,
  mode: Mode = 'srs',
  schedule: Schedule = DEFAULT_SCHEDULE,
): CardState {
  const s: CardState = prev
    ? { ...prev }
    : { step: 0, dueAt: 0, seen: 0, right: 0, wrong: 0, lastAt: 0, firstAt: now }
  s.seen += 1
  s.lastAt = now
  if (!knew) {
    s.wrong += 1
    const lapse = schedule.lapse
    s.step = lapse && s.step >= lapse.fromStep ? Math.max(0, s.step - lapse.back) : 0
    s.dueAt = now + schedule.again
    return s
  }
  s.right += 1
  if (mode === 'random' && prev && prev.dueAt > 0) return s
  const { delays } = schedule
  const delay = delays[Math.min(s.step, delays.length - 1)]
  s.step = Math.min(s.step + 1, delays.length)
  s.dueAt = now + delay
  return s
}

/** Applies an answer to the whole progress object (card state + daily stats). */
export function record(
  p: Progress,
  cardId: string,
  knew: boolean,
  now: number,
  mode: Mode,
  schedule: Schedule = DEFAULT_SCHEDULE,
): Progress {
  const key = dayKey(now)
  const day = p.days[key] ?? { right: 0, wrong: 0 }
  return {
    ...p,
    cards: { ...p.cards, [cardId]: answer(p.cards[cardId], knew, now, mode, schedule) },
    days: { ...p.days, [key]: knew ? { ...day, right: day.right + 1 } : { ...day, wrong: day.wrong + 1 } },
  }
}

/** Every new card should have been seen once this many days before the exam, leaving time for reviews. */
export const PACE_BUFFER_DAYS = 2

export interface Pace {
  /** New cards to see per day to reach the target day. */
  perDay: number
  /** New cards seen for the first time today. */
  today: number
  /** New cards not seen yet. */
  left: number
  /** Last day for new cards (local midnight). */
  target: Date
}

/** How many new cards a day it takes to see the whole deck PACE_BUFFER_DAYS before the exam. */
export function newCardPace(cards: Card[], p: Progress, now: number, examAt: number): Pace {
  const todayKey = dayKey(now)
  let left = 0
  let today = 0
  for (const c of cards) {
    const s = p.cards[c.id]
    if (!s) left++
    else if (s.firstAt !== undefined && dayKey(s.firstAt) === todayKey) today++
  }
  const midnight = (ts: number) => {
    const d = new Date(ts)
    return new Date(d.getFullYear(), d.getMonth(), d.getDate())
  }
  const target = midnight(examAt - PACE_BUFFER_DAYS * DAY)
  // Calendar days from today to the target day, both included (rounding absorbs DST shifts).
  const days = Math.max(1, Math.round((target.getTime() - midnight(now).getTime()) / DAY) + 1)
  return { perDay: Math.ceil((left + today) / days), today, left, target }
}

export function isWeak(s: CardState | undefined): boolean {
  return !!s && s.wrong > 0 && s.wrong >= s.right
}

export function matches(card: Card, state: CardState | undefined, f: Filter): boolean {
  if (f.topics.length && !f.topics.includes(card.topic)) return false
  if (f.weakOnly && !isWeak(state)) return false
  if (f.highYield && !card.highYield) return false
  if (f.tags?.length && !f.tags.some((t) => card.tags.includes(t))) return false
  return true
}

export function filterCards(cards: Card[], p: Progress, f: Filter): Card[] {
  return cards.filter((c) => matches(c, p.cards[c.id], f))
}

export interface Counts {
  total: number
  due: number
  fresh: number
  learning: number
  mastered: number
}

export function counts(cards: Card[], p: Progress, now: number, masteredStep = DEFAULT_SCHEDULE.masteredStep): Counts {
  const c: Counts = { total: cards.length, due: 0, fresh: 0, learning: 0, mastered: 0 }
  for (const card of cards) {
    const s = p.cards[card.id]
    if (!s) c.fresh++
    else {
      if (s.dueAt <= now) c.due++
      if (s.step >= masteredStep) c.mastered++
      else c.learning++
    }
  }
  return c
}

/** Picks one card at random, in proportion to its weight (cards without a weight count as 1). */
export function pickWeighted<T extends { weight?: number }>(items: T[], rng: () => number = Math.random): T | null {
  if (!items.length) return null
  const total = items.reduce((n, c) => n + (c.weight ?? 1), 0)
  let r = rng() * total
  for (const c of items) {
    r -= c.weight ?? 1
    if (r < 0) return c
  }
  return items[items.length - 1]
}

export type NextResult = { card: Card } | { card: null; nextDueAt: number | null }

/**
 * SRS queue: due cards (most overdue first), then a new card picked at random,
 * weighted by how often its topic shows up in the exam.
 * `avoidId` skips the card just shown when another one is available.
 */
export function nextSrs(cards: Card[], p: Progress, now: number, avoidId?: string, rng: () => number = Math.random): NextResult {
  const due = cards
    .filter((c) => p.cards[c.id] && p.cards[c.id].dueAt <= now)
    .sort((a, b) => p.cards[a.id].dueAt - p.cards[b.id].dueAt)
  const dueNext = due.find((c) => c.id !== avoidId)
  if (dueNext) return { card: dueNext }
  const fresh = cards.filter((c) => !p.cards[c.id] && c.id !== avoidId)
  if (fresh.length) return { card: pickWeighted(fresh, rng)! }
  if (due.length) return { card: due[0] }
  let nextDueAt: number | null = null
  for (const c of cards) {
    const s = p.cards[c.id]
    if (s && (nextDueAt === null || s.dueAt < nextDueAt)) nextDueAt = s.dueAt
  }
  return { card: null, nextDueAt }
}

/** Weighted random pick that avoids the recently shown ids when possible. */
export function nextRandom(cards: Card[], recent: string[], rng: () => number = Math.random): Card | null {
  if (!cards.length) return null
  const recentSet = new Set(recent)
  let pool = cards.filter((c) => !recentSet.has(c.id))
  if (!pool.length) {
    const last = recent[recent.length - 1]
    pool = cards.filter((c) => c.id !== last)
    if (!pool.length) pool = cards
  }
  return pickWeighted(pool, rng)
}

/** "Study ahead": random among studied cards that are not due yet. */
export function nextAhead(cards: Card[], p: Progress, now: number, recent: string[], rng: () => number = Math.random): Card | null {
  const ahead = cards.filter((c) => p.cards[c.id] && p.cards[c.id].dueAt > now)
  return nextRandom(ahead, recent, rng)
}

/** Consecutive days (ending today or yesterday) with at least one answer. */
export function streak(p: Progress, now: number): number {
  const d = new Date(now)
  d.setHours(12, 0, 0, 0)
  if (!p.days[dayKey(d.getTime())]) d.setDate(d.getDate() - 1)
  let n = 0
  while (p.days[dayKey(d.getTime())]) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}
