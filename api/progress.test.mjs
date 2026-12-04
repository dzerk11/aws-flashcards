// Run with: node --test api/progress.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps, emptyProgress, mergeProgress } from './progress.mjs'

const st = (lastAt, extra = {}) => ({ step: 1, dueAt: lastAt + 3600, seen: 1, right: 1, wrong: 0, lastAt, ...extra })

test('answers set cards and count per day', () => {
  const { progress } = applyOps(emptyProgress(), [], [
    { kind: 'answer', opId: '1', cardId: 'a', state: st(10), day: 'd', knew: true },
    { kind: 'answer', opId: '2', cardId: 'b', state: st(11), day: 'd', knew: false },
  ])
  assert.deepEqual(Object.keys(progress.cards), ['a', 'b'])
  assert.deepEqual(progress.days.d, { right: 1, wrong: 1 })
})

test('a resent batch is not counted twice', () => {
  const ops = [{ kind: 'answer', opId: 'x', cardId: 'a', state: st(10), day: 'd', knew: true }]
  const first = applyOps(emptyProgress(), [], ops)
  const second = applyOps(first.progress, first.applied, ops)
  assert.deepEqual(second.progress.days.d, { right: 1, wrong: 0 })
})

test('answers from two devices on the same day add up', () => {
  const laptop = applyOps(emptyProgress(), [], [{ kind: 'answer', opId: 'l1', cardId: 'a', state: st(10), day: 'd', knew: true }])
  const both = applyOps(laptop.progress, laptop.applied, [{ kind: 'answer', opId: 'p1', cardId: 'b', state: st(5), day: 'd', knew: true }])
  assert.deepEqual(both.progress.days.d, { right: 2, wrong: 0 })
})

test('an older answer does not overwrite a newer one', () => {
  const a = applyOps(emptyProgress(), [], [{ kind: 'answer', opId: '1', cardId: 'a', state: st(20, { step: 2 }), day: 'd', knew: true }])
  const b = applyOps(a.progress, a.applied, [{ kind: 'answer', opId: '2', cardId: 'a', state: st(10, { step: 0 }), day: 'd', knew: false }])
  assert.equal(b.progress.cards.a.step, 2)
  assert.deepEqual(b.progress.days.d, { right: 1, wrong: 1 })
})

test('undo restores the previous state and the day count', () => {
  const a = applyOps(emptyProgress(), [], [{ kind: 'answer', opId: '1', cardId: 'a', state: st(10), day: 'd', knew: true }])
  const b = applyOps(a.progress, a.applied, [{ kind: 'undo', opId: '2', cardId: 'a', state: null, day: 'd', knew: true }])
  assert.deepEqual(b.progress.cards, {})
  assert.deepEqual(b.progress.days.d, { right: 0, wrong: 0 })
})

test('reset clears everything; bad ops are ignored', () => {
  const a = applyOps(emptyProgress(), [], [
    { kind: 'answer', opId: '1', cardId: 'a', state: st(10), day: 'd', knew: true },
    { kind: 'answer', opId: '2', cardId: 'b', state: { nope: 1 }, day: 'd', knew: true },
  ])
  assert.deepEqual(Object.keys(a.progress.cards), ['a'])
  const r = applyOps(a.progress, a.applied, [{ kind: 'reset', opId: '3' }])
  assert.deepEqual(r.progress, emptyProgress())
})

test('merge keeps the newest answer per card', () => {
  const server = { version: 1, cards: { a: st(20) }, days: { d: { right: 9, wrong: 4 } } }
  const stale = { version: 1, cards: { a: st(10), c: st(30) }, days: { d: { right: 2, wrong: 1 } } }
  const m = mergeProgress(server, stale)
  assert.equal(m.cards.a.lastAt, 20)
  assert.ok(m.cards.c)
  assert.deepEqual(m.days.d, { right: 9, wrong: 4 })
})

test('practice attempts are counted once, kept through answers, cleared by reset', () => {
  const ops = [
    { kind: 'practice', opId: 'p1', questionId: 'q1', correct: false, at: 10 },
    { kind: 'practice', opId: 'p2', questionId: 'q1', correct: true, at: 20 },
  ]
  const first = applyOps(emptyProgress(), [], ops)
  const again = applyOps(first.progress, first.applied, [...ops, { kind: 'answer', opId: 'a', cardId: 'c', state: st(30), day: 'd', knew: true }])
  assert.deepEqual(again.progress.practice.q1, { seen: 2, right: 1, wrong: 1, lastAt: 20, last: true })
  assert.deepEqual(again.progress.days.d, { right: 1, wrong: 0 }) // practice doesn't count as a card answer
  const reset = applyOps(again.progress, again.applied, [{ kind: 'reset', opId: 'r' }])
  assert.equal(reset.progress.practice, undefined)
})

test('merge keeps the latest practice result per question', () => {
  const a = { ...emptyProgress(), practice: { q1: { seen: 1, right: 1, wrong: 0, lastAt: 10, last: true } } }
  const b = { ...emptyProgress(), practice: { q1: { seen: 3, right: 1, wrong: 2, lastAt: 30, last: false } } }
  assert.equal(mergeProgress(a, b).practice.q1.lastAt, 30)
  assert.equal(mergeProgress(b, a).practice.q1.lastAt, 30)
  assert.equal(mergeProgress(emptyProgress(), emptyProgress()).practice, undefined)
})

test('flags: newest wins, unflagging keeps a record, notes are trimmed, reset clears them', () => {
  const ops = [
    { kind: 'flag', opId: 'f1', cardId: 'c', on: true, note: '  bad description  ', at: 10 },
    { kind: 'flag', opId: 'f0', cardId: 'c', on: false, at: 5 }, // older, arrives late
  ]
  const first = applyOps(emptyProgress(), [], ops)
  assert.deepEqual(first.progress.flags.c, { on: true, at: 10, note: 'bad description' })
  assert.deepEqual(first.progress.days, {}) // flags don't count as answers
  const off = applyOps(first.progress, first.applied, [{ kind: 'flag', opId: 'f2', cardId: 'c', on: false, at: 20 }])
  assert.deepEqual(off.progress.flags.c, { on: false, at: 20 })
  assert.equal(applyOps(off.progress, off.applied, [{ kind: 'reset', opId: 'r' }]).progress.flags, undefined)
})

test('merge keeps the newest flag per card', () => {
  const a = { ...emptyProgress(), flags: { c: { on: true, at: 10, note: 'x' } } }
  const b = { ...emptyProgress(), flags: { c: { on: false, at: 30 }, d: { on: true, at: 5 } } }
  assert.deepEqual(mergeProgress(a, b).flags, { c: { on: false, at: 30 }, d: { on: true, at: 5 } })
  assert.equal(mergeProgress(emptyProgress(), emptyProgress()).flags, undefined)
})

test('pron: last and best per card, running average per sound, free texts update sounds only', () => {
  const ops = [
    { kind: 'pron', opId: 'p1', cardId: 'c', score: 60, sounds: { θ: 20, æ: 80 }, at: 10 },
    { kind: 'pron', opId: 'p2', cardId: 'c', score: 90, sounds: { θ: 60 }, at: 20 },
    { kind: 'pron', opId: 'p3', score: 70, sounds: { θ: 40 }, at: 30 },
    { kind: 'pron', opId: 'p2', cardId: 'c', score: 90, sounds: { θ: 60 }, at: 20 }, // resent: ignored
    { kind: 'pron', opId: 'bad', cardId: 'c', score: 150, sounds: {}, at: 40 },
  ]
  const { progress, applied } = applyOps(emptyProgress(), [], ops)
  assert.deepEqual(progress.pron, { c: { last: 90, best: 90, attempts: 2, at: 20 } })
  assert.deepEqual(progress.sounds.θ, { avg: 40, n: 3, at: 30 })
  assert.deepEqual(progress.sounds.æ, { avg: 80, n: 1, at: 10 })
  assert.deepEqual(progress.days, {}) // recordings aren't answers
  const reset = applyOps(progress, applied, [{ kind: 'reset', opId: 'r' }]).progress
  assert.equal(reset.pron, undefined)
  assert.equal(reset.sounds, undefined)
})

test('pron: a sound average follows recent attempts', () => {
  const ops = Array.from({ length: 40 }, (_, i) => ({ kind: 'pron', opId: `p${i}`, score: 50, sounds: { æ: i < 20 ? 0 : 100 }, at: i }))
  assert.ok(applyOps(emptyProgress(), [], ops).progress.sounds.æ.avg > 60)
})

test('merge keeps the pronunciation record with more attempts', () => {
  const a = { ...emptyProgress(), pron: { c: { last: 50, best: 50, attempts: 1, at: 10 } }, sounds: { θ: { avg: 30, n: 4, at: 10 } } }
  const b = { ...emptyProgress(), pron: { c: { last: 80, best: 80, attempts: 3, at: 5 } }, sounds: { θ: { avg: 50, n: 2, at: 20 } } }
  assert.equal(mergeProgress(a, b).pron.c.attempts, 3)
  assert.equal(mergeProgress(a, b).sounds.θ.n, 4)
  assert.equal(mergeProgress(emptyProgress(), emptyProgress()).pron, undefined)
})
