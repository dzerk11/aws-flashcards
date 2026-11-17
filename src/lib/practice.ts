import type { Filter, PracticeQuestion, PracticeState } from '@/types'
import { pickWeighted } from './scheduler'

/** Practice questions matching the topic and high-yield filters (weak cards don't apply to questions). */
export function filterPractice(questions: PracticeQuestion[], f: Filter): PracticeQuestion[] {
  return questions.filter((q) => (!f.topics.length || f.topics.includes(q.topic)) && (!f.highYield || q.highYield))
}

/**
 * Next practice question: never-answered ones first, then ones whose last attempt was wrong,
 * then any. Picks are weighted by the topic's exam weight and avoid the recently shown ones.
 */
export function nextPractice(
  questions: PracticeQuestion[],
  results: Record<string, PracticeState> | undefined,
  recent: string[],
  rng: () => number = Math.random,
): PracticeQuestion | null {
  const r = results ?? {}
  const notRecent = questions.filter((q) => !recent.includes(q.id))
  const pool = notRecent.length ? notRecent : questions
  const fresh = pool.filter((q) => !r[q.id])
  if (fresh.length) return pickWeighted(fresh, rng)
  const missed = pool.filter((q) => !r[q.id].last)
  if (missed.length) return pickWeighted(missed, rng)
  return pickWeighted(pool, rng)
}

export interface PracticeScore {
  total: number
  answered: number
  /** Questions whose latest attempt was right. */
  right: number
}

export function practiceScore(questions: PracticeQuestion[], results: Record<string, PracticeState> | undefined): PracticeScore {
  const r = results ?? {}
  let answered = 0
  let right = 0
  for (const q of questions) {
    const s = r[q.id]
    if (!s) continue
    answered++
    if (s.last) right++
  }
  return { total: questions.length, answered, right }
}

/** A random order of 0..n-1, so the right answer isn't always in the same place. */
export function shuffledOrder(n: number, rng: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/** True when exactly the right options were chosen. */
export function isCorrect(q: PracticeQuestion, chosen: number[]): boolean {
  return chosen.length === q.answer.length && q.answer.every((a) => chosen.includes(a))
}
