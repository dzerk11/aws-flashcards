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
