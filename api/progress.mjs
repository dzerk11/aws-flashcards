// Pure progress logic for the API (no AWS SDK), so it can be unit-tested with `node --test`.

/** How many applied operation IDs to remember, so a resent batch is never counted twice. */
const APPLIED_LIMIT = 2000

export const emptyProgress = () => ({ version: 1, cards: {}, days: {} })

export function isProgress(p) {
  return (
    p?.version === 1 &&
    typeof p.cards === 'object' &&
    p.cards !== null &&
    typeof (p.days ?? {}) === 'object' &&
    typeof (p.practice ?? {}) === 'object' &&
    typeof (p.flags ?? {}) === 'object'
  )
}

/** Per card, practice question and flag the most recent state wins; per day the larger counts win. */
export function mergeProgress(a, b) {
  const cards = { ...a.cards }
  for (const [id, s] of Object.entries(b.cards)) {
    const mine = cards[id]
    if (!mine || s.lastAt > mine.lastAt || (s.lastAt === mine.lastAt && s.seen > mine.seen)) cards[id] = s
  }
  const days = { ...a.days }
  for (const [d, s] of Object.entries(b.days ?? {})) {
    const mine = days[d]
    days[d] = mine ? { right: Math.max(mine.right, s.right), wrong: Math.max(mine.wrong, s.wrong) } : s
  }
  const practice = { ...(a.practice ?? {}) }
  for (const [id, s] of Object.entries(b.practice ?? {})) {
    const mine = practice[id]
    if (!mine || s.lastAt > mine.lastAt) practice[id] = s
  }
  const flags = { ...(a.flags ?? {}) }
  for (const [id, f] of Object.entries(b.flags ?? {})) {
    if (isFlag(f) && (!flags[id] || f.at > flags[id].at)) flags[id] = f
  }
  return withExtras({ version: 1, cards, days }, practice, flags)
}

/** Adds the practice and flag maps only when they have entries, so progress without them keeps its old shape. */
const withExtras = (p, practice, flags) => ({
  ...p,
  ...(Object.keys(practice).length ? { practice } : {}),
  ...(Object.keys(flags).length ? { flags } : {}),
})

const isFlag = (f) => f && typeof f.on === 'boolean' && Number.isFinite(f.at)

/** A flag as stored: the note is trimmed and capped, and left out when empty. */
const flagState = (on, at, note) => {
  const n = typeof note === 'string' ? note.trim().slice(0, 500) : ''
  return n ? { on, at, note: n } : { on, at }
}

const isState = (s) =>
  s && ['step', 'dueAt', 'seen', 'right', 'wrong', 'lastAt'].every((k) => typeof s[k] === 'number' && Number.isFinite(s[k]))

/**
 * Applies operations in order, skipping any whose opId was already applied.
 *   answer: { kind: 'answer', opId, cardId, state, day, knew }  sets the card (unless the server has a newer answer) and counts it for the day
 *   undo:   { kind: 'undo',   opId, cardId, state | null, day, knew }  restores the card's previous state and removes the day's count
 *   practice: { kind: 'practice', opId, questionId, correct, at }  records a practice question attempt
 *   flag:   { kind: 'flag', opId, cardId, on, note?, at }  flags a card for fixing (or clears it); the newest wins
 *   reset:  { kind: 'reset',  opId }  clears the deck's progress (cards, days and practice)
 */
export function applyOps(progress, applied, ops) {
  const cards = { ...progress.cards }
  const days = { ...progress.days }
  const practice = { ...(progress.practice ?? {}) }
  const flags = { ...(progress.flags ?? {}) }
  const seen = new Set(applied)
  const bump = (day, knew, by) => {
    if (typeof day !== 'string') return
    const d = { ...(days[day] ?? { right: 0, wrong: 0 }) }
    if (knew) d.right = Math.max(0, d.right + by)
    else d.wrong = Math.max(0, d.wrong + by)
    days[day] = d
  }
  for (const op of ops) {
    if (seen.has(op.opId)) continue
    seen.add(op.opId)
    if (op.kind === 'answer' && typeof op.cardId === 'string' && isState(op.state)) {
      const mine = cards[op.cardId]
      if (!mine || op.state.lastAt >= mine.lastAt) cards[op.cardId] = op.state
      bump(op.day, !!op.knew, +1)
    } else if (op.kind === 'undo' && typeof op.cardId === 'string') {
      if (op.state === null) delete cards[op.cardId]
      else if (isState(op.state)) cards[op.cardId] = op.state
      bump(op.day, !!op.knew, -1)
    } else if (op.kind === 'practice' && typeof op.questionId === 'string' && Number.isFinite(op.at)) {
      const prev = practice[op.questionId] ?? { seen: 0, right: 0, wrong: 0, lastAt: 0, last: false }
      const correct = !!op.correct
      practice[op.questionId] = {
        seen: prev.seen + 1,
        right: prev.right + (correct ? 1 : 0),
        wrong: prev.wrong + (correct ? 0 : 1),
        lastAt: Math.max(prev.lastAt, op.at),
        last: op.at >= prev.lastAt ? correct : prev.last,
      }
    } else if (op.kind === 'flag' && typeof op.cardId === 'string' && typeof op.on === 'boolean' && Number.isFinite(op.at)) {
      if (!flags[op.cardId] || op.at >= flags[op.cardId].at) flags[op.cardId] = flagState(op.on, op.at, op.note)
    } else if (op.kind === 'reset') {
      for (const k of Object.keys(cards)) delete cards[k]
      for (const k of Object.keys(days)) delete days[k]
      for (const k of Object.keys(practice)) delete practice[k]
      for (const k of Object.keys(flags)) delete flags[k]
    }
  }
  return { progress: withExtras({ version: 1, cards, days }, practice, flags), applied: [...seen].slice(-APPLIED_LIMIT) }
}
