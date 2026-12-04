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
    typeof (p.flags ?? {}) === 'object' &&
    typeof (p.pron ?? {}) === 'object' &&
    typeof (p.sounds ?? {}) === 'object'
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
  // Pronunciation: per card the one with more attempts (then the newest) wins; per sound the one with more samples.
  const pron = { ...(a.pron ?? {}) }
  for (const [id, s] of Object.entries(b.pron ?? {})) {
    const mine = pron[id]
    if (isPron(s) && (!mine || s.attempts > mine.attempts || (s.attempts === mine.attempts && s.at > mine.at))) pron[id] = s
  }
  const sounds = { ...(a.sounds ?? {}) }
  for (const [ipa, s] of Object.entries(b.sounds ?? {})) {
    const mine = sounds[ipa]
    if (isSound(s) && (!mine || s.n > mine.n || (s.n === mine.n && s.at > mine.at))) sounds[ipa] = s
  }
  return withExtras({ version: 1, cards, days }, { practice, flags, pron, sounds })
}

/** Adds the optional maps (practice, flags, pron, sounds) only when they have entries, so progress keeps its old shape. */
const withExtras = (p, extras) => {
  const out = { ...p }
  for (const [k, v] of Object.entries(extras)) if (Object.keys(v).length) out[k] = v
  return out
}

const isPron = (s) => s && ['last', 'best', 'attempts', 'at'].every((k) => Number.isFinite(s[k]))
const isSound = (s) => s && ['avg', 'n', 'at'].every((k) => Number.isFinite(s[k]))
const isScore = (x) => Number.isFinite(x) && x >= 0 && x <= 100
/** Per-sound scores of one attempt: at most 60 sounds, short IPA keys, scores 0–100. */
const isSoundScores = (m) =>
  m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length <= 60 && Object.entries(m).every(([k, v]) => k.length <= 4 && isScore(v))

/** The running average of a sound follows the last ~20 attempts, so it shows improvement. */
export const SOUND_WINDOW = 20

/** A card's pronunciation record after one more attempt (same rule as src/lib/store.ts). */
export function pronAttempt(prev, score, at) {
  const p = prev ?? { last: 0, best: 0, attempts: 0, at: 0 }
  return { last: at >= p.at ? score : p.last, best: Math.max(p.best, score), attempts: p.attempts + 1, at: Math.max(p.at, at) }
}

/** A sound's running average after one more score (same rule as src/lib/store.ts). */
export function soundAttempt(prev, score, at) {
  const p = prev ?? { avg: 0, n: 0, at: 0 }
  const n = p.n + 1
  const avg = p.avg + (score - p.avg) / Math.min(n, SOUND_WINDOW)
  return { avg: Math.round(avg * 10) / 10, n, at: Math.max(p.at, at) }
}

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
 *   pron:   { kind: 'pron', opId, cardId?, score, sounds, at }  one scored recording: the card's last/best score
 *           and each sound's running average (sounds: { ipa: score }); a free text has no cardId
 *   reset:  { kind: 'reset',  opId }  clears the deck's progress (cards, days, practice, flags and pronunciation)
 */
export function applyOps(progress, applied, ops) {
  const cards = { ...progress.cards }
  const days = { ...progress.days }
  const practice = { ...(progress.practice ?? {}) }
  const flags = { ...(progress.flags ?? {}) }
  const pron = { ...(progress.pron ?? {}) }
  const sounds = { ...(progress.sounds ?? {}) }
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
    } else if (op.kind === 'pron' && isScore(op.score) && isSoundScores(op.sounds) && Number.isFinite(op.at)) {
      if (typeof op.cardId === 'string') pron[op.cardId] = pronAttempt(pron[op.cardId], op.score, op.at)
      for (const [ipa, score] of Object.entries(op.sounds)) sounds[ipa] = soundAttempt(sounds[ipa], score, op.at)
    } else if (op.kind === 'reset') {
      for (const m of [cards, days, practice, flags, pron, sounds]) for (const k of Object.keys(m)) delete m[k]
    }
  }
  return { progress: withExtras({ version: 1, cards, days }, { practice, flags, pron, sounds }), applied: [...seen].slice(-APPLIED_LIMIT) }
}
