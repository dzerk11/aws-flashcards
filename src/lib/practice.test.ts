import { describe, expect, it } from 'vitest'
import type { PracticeQuestion } from '@/types'
import { isCorrect, nextPractice, practiceScore, shuffledOrder } from './practice'

const q = (id: string, answer = [0]): PracticeQuestion => ({
  id, chapter: 1, topic: 'IAM', weight: 1, q: id, answer,
  options: ['a', 'b', 'c', 'd'].map((t) => ({ text: t, why: t })),
})
const res = (last: boolean) => ({ seen: 1, right: last ? 1 : 0, wrong: last ? 0 : 1, lastAt: 1, last })

describe('practice', () => {
  it('asks unanswered questions first, then missed ones, avoiding recent ones', () => {
    const qs = [q('a'), q('b'), q('c')]
    expect(nextPractice(qs, { a: res(true), b: res(false) }, [])?.id).toBe('c')
    expect(nextPractice(qs, { a: res(true), b: res(false), c: res(true) }, [])?.id).toBe('b')
    expect(nextPractice(qs, { a: res(true), b: res(false), c: res(true) }, ['b'])?.id).not.toBe('b')
  })

  it('scores by the latest attempt', () => {
    expect(practiceScore([q('a'), q('b'), q('c')], { a: res(true), b: res(false) })).toEqual({ total: 3, answered: 2, right: 1 })
  })

  it('needs exactly the right options for choose-two questions', () => {
    const two = q('t', [1, 3])
    expect(isCorrect(two, [3, 1])).toBe(true)
    expect(isCorrect(two, [1])).toBe(false)
    expect(isCorrect(two, [1, 2])).toBe(false)
  })

  it('shuffles into a permutation', () => {
    expect(shuffledOrder(5).sort()).toEqual([0, 1, 2, 3, 4])
  })
})
