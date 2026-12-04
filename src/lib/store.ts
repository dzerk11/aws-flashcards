import { ref } from 'vue'
import type { CardState, FlagState, PracticeState, Progress, PronState, SoundState } from '@/types'
import { emptyProgress } from './scheduler'
import { api } from './api'
import { cachedIdToken } from './auth'

/** One change to a deck's progress. The cloud store sends these to the server instead of whole copies. */
export type Op =
  | { kind: 'answer'; opId: string; cardId: string; state: CardState; day: string; knew: boolean }
  | { kind: 'undo'; opId: string; cardId: string; state: CardState | null; day: string; knew: boolean }
  | { kind: 'practice'; opId: string; questionId: string; correct: boolean; at: number }
  | { kind: 'flag'; opId: string; cardId: string; on: boolean; note?: string; at: number }
  /** One scored recording: the card's score (none for a free text) and each sound's score in it. */
  | { kind: 'pron'; opId: string; cardId?: string; score: number; sounds: Record<string, number>; at: number }
  | { kind: 'reset'; opId: string }

export interface ProgressStore {
  load(deckId: string): Promise<Progress>
  /** `progress` already includes the change; `op` describes it. */
  commit(deckId: string, progress: Progress, op: Op): void
  /** Merges an exported file into the stored progress and returns the result. */
  importMerge(deckId: string, p: Progress): Promise<Progress>
  /** Sends anything pending now. */
  retry(): void
}

export type SyncState = 'synced' | 'syncing' | 'error'
/** Shown in the header. */
export const syncState = ref<SyncState>('synced')
/** Answers given but not yet confirmed by the server. */
export const pendingCount = ref(0)

const localKey = (deckId: string) => `flashcards:progress:${deckId}`
/** Progress saved before the app supported several decks (it was all AWS SAA). */
const LEGACY_KEY = 'saa-cards:progress:v1'
const LEGACY_DECK = 'aws-saa'

function read(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function write(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    /* storage full or blocked */
  }
}

/* -------------------------------------------------------------------------- */
/* Local dev (no sign-in): progress lives in this browser only.                */
/* -------------------------------------------------------------------------- */

export class LocalStore implements ProgressStore {
  private timer: ReturnType<typeof setTimeout> | undefined
  private pending: { deckId: string; progress: Progress } | undefined

  constructor() {
    addEventListener('pagehide', () => this.flush())
  }

  async load(deckId: string): Promise<Progress> {
    this.flush()
    const raw = read(localKey(deckId)) ?? (deckId === LEGACY_DECK ? read(LEGACY_KEY) : null)
    try {
      return raw ? parseProgress(raw) : emptyProgress()
    } catch {
      return emptyProgress()
    }
  }

  commit(deckId: string, progress: Progress): void {
    this.pending = { deckId, progress }
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), 250)
  }

  async importMerge(deckId: string, p: Progress): Promise<Progress> {
    const merged = mergeProgress(await this.load(deckId), p)
    write(localKey(deckId), JSON.stringify(merged))
    return merged
  }

  retry(): void {
    this.flush()
  }

  private flush() {
    clearTimeout(this.timer)
    if (!this.pending) return
    write(localKey(this.pending.deckId), JSON.stringify(this.pending.progress))
    this.pending = undefined
  }
}

/* -------------------------------------------------------------------------- */
/* Production: the server (DynamoDB) is the only copy of the progress.         */
/* -------------------------------------------------------------------------- */

const outboxKey = (deckId: string) => `flashcards:outbox:${deckId}`

/**
 * The browser keeps no copy of the progress, only an outbox of answers the server hasn't
 * confirmed yet. Answers are sent within a moment; if that fails (offline, flaky network)
 * they stay in the outbox and are resent on focus, when back online, and every 30 seconds.
 * The server ignores operations it has already applied, so resending is always safe.
 */
export class CloudStore implements ProgressStore {
  private timer: ReturnType<typeof setTimeout> | undefined
  private inFlight = new Map<string, Promise<void>>()
  private again = new Set<string>()

  /** Called with the server's latest view (plus any still-pending answers) after each sync. */
  private onRemote: (deckId: string, p: Progress) => void

  constructor(onRemote: (deckId: string, p: Progress) => void) {
    this.onRemote = onRemote
    const retry = () => this.retry()
    addEventListener('online', retry)
    addEventListener('focus', retry)
    setInterval(retry, 30_000)
    addEventListener('pagehide', () => this.sendOnExit())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.sendOnExit()
    })
    this.updateCounts()
  }

  async load(deckId: string): Promise<Progress> {
    await this.migrateLocalCopy(deckId)
    const res = await api(`/api/progress/${encodeURIComponent(deckId)}`)
    if (!res.ok) throw new Error(`Could not load your progress (${res.status})`)
    const server = parseProgress(await res.text())
    const view = applyOpsLocally(server, this.outbox(deckId))
    if (this.outbox(deckId).length) void this.send(deckId)
    return view
  }

  commit(deckId: string, _progress: Progress, op: Op): void {
    this.setOutbox(deckId, [...this.outbox(deckId), op])
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.send(deckId), 300)
  }

  async importMerge(deckId: string, p: Progress): Promise<Progress> {
    await this.send(deckId)
    const res = await api(`/api/progress/${encodeURIComponent(deckId)}`, { method: 'PUT', body: JSON.stringify(p) })
    if (!res.ok) throw new Error(`The server refused the import (${res.status})`)
    return applyOpsLocally(parseProgress(await res.text()), this.outbox(deckId))
  }

  retry(): void {
    for (const deckId of this.decksWithOutbox()) void this.send(deckId)
  }

  private async send(deckId: string): Promise<void> {
    const running = this.inFlight.get(deckId)
    if (running) {
      this.again.add(deckId)
      return running
    }
    const run = (async () => {
      const ops = this.outbox(deckId).slice(0, 500)
      if (!ops.length) return this.updateCounts()
      syncState.value = 'syncing'
      try {
        const res = await api(`/api/progress/${encodeURIComponent(deckId)}/ops`, { method: 'POST', body: JSON.stringify({ ops }) })
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => '')}`)
        const server = parseProgress(await res.text())
        const sent = new Set(ops.map((o) => o.opId))
        const left = this.outbox(deckId).filter((o) => !sent.has(o.opId))
        this.setOutbox(deckId, left)
        this.onRemote(deckId, applyOpsLocally(server, left))
        if (left.length) this.again.add(deckId)
      } catch (e) {
        console.warn('Could not save answers; they are kept and will be resent', e)
        syncState.value = 'error'
      }
    })()
    this.inFlight.set(deckId, run)
    try {
      await run
    } finally {
      this.inFlight.delete(deckId)
    }
    if (this.again.delete(deckId) && syncState.value !== 'error') await this.send(deckId)
    else this.updateCounts()
  }

  /** The page is closing or hidden: send pending answers without awaiting anything first. */
  private sendOnExit() {
    const token = cachedIdToken()
    if (!token) return
    for (const deckId of this.decksWithOutbox()) {
      const body = JSON.stringify({ ops: this.outbox(deckId).slice(0, 500) })
      if (body.length > 60_000) continue // keepalive bodies are capped at 64 KB; sent on the next visit
      fetch(`/api/progress/${encodeURIComponent(deckId)}/ops`, {
        method: 'POST',
        keepalive: true,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body,
      }).catch(() => {})
      // The outbox is kept: if this request did land, resending later is harmless (same opIds).
    }
  }

  /** One time: a copy of the progress saved by the earlier version of the app is merged into the server and removed. */
  private async migrateLocalCopy(deckId: string) {
    const keys = [localKey(deckId), ...(deckId === LEGACY_DECK ? [LEGACY_KEY] : [])]
    for (const k of keys) {
      const raw = read(k)
      if (!raw) continue
      let p: Progress
      try {
        p = parseProgress(raw)
      } catch {
        write(k, null)
        continue
      }
      const res = await api(`/api/progress/${encodeURIComponent(deckId)}`, { method: 'PUT', body: JSON.stringify(p) })
      if (!res.ok) throw new Error(`Could not move this browser’s saved progress to your account (${res.status})`)
      write(k, null)
    }
    write(`flashcards:unsynced:${deckId}`, null)
  }

  private outbox(deckId: string): Op[] {
    try {
      return JSON.parse(read(outboxKey(deckId)) ?? '[]')
    } catch {
      return []
    }
  }

  private setOutbox(deckId: string, ops: Op[]) {
    write(outboxKey(deckId), ops.length ? JSON.stringify(ops) : null)
    this.updateCounts()
  }

  private decksWithOutbox(): string[] {
    const out: string[] = []
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k?.startsWith('flashcards:outbox:')) out.push(k.slice('flashcards:outbox:'.length))
      }
    } catch {
      /* ignore */
    }
    return out
  }

  private updateCounts() {
    pendingCount.value = this.decksWithOutbox().reduce((n, d) => n + this.outbox(d).length, 0)
    if (!pendingCount.value) syncState.value = 'synced'
  }
}

/**
 * Shows pending answers on top of the server's progress, using the same rules as the server
 * (api/progress.mjs): the newest answer per card wins, days count each answer once.
 */
export function applyOpsLocally(progress: Progress, ops: Op[]): Progress {
  const cards = { ...progress.cards }
  const days = { ...progress.days }
  const practice = { ...(progress.practice ?? {}) }
  const flags = { ...(progress.flags ?? {}) }
  const pron = { ...(progress.pron ?? {}) }
  const sounds = { ...(progress.sounds ?? {}) }
  const bump = (day: string, knew: boolean, by: number) => {
    const d = { ...(days[day] ?? { right: 0, wrong: 0 }) }
    if (knew) d.right = Math.max(0, d.right + by)
    else d.wrong = Math.max(0, d.wrong + by)
    days[day] = d
  }
  for (const op of ops) {
    if (op.kind === 'answer') {
      const mine = cards[op.cardId]
      if (!mine || op.state.lastAt >= mine.lastAt) cards[op.cardId] = op.state
      bump(op.day, op.knew, 1)
    } else if (op.kind === 'undo') {
      if (op.state === null) delete cards[op.cardId]
      else cards[op.cardId] = op.state
      bump(op.day, op.knew, -1)
    } else if (op.kind === 'practice') {
      practice[op.questionId] = practiceAttempt(practice[op.questionId], op.correct, op.at)
    } else if (op.kind === 'flag') {
      if (!flags[op.cardId] || op.at >= flags[op.cardId].at) flags[op.cardId] = flagState(op.on, op.at, op.note)
    } else if (op.kind === 'pron') {
      if (op.cardId) pron[op.cardId] = pronAttempt(pron[op.cardId], op.score, op.at)
      for (const [ipa, score] of Object.entries(op.sounds)) sounds[ipa] = soundAttempt(sounds[ipa], score, op.at)
    } else {
      for (const m of [cards, days, practice, flags, pron, sounds]) for (const k of Object.keys(m)) delete (m as Record<string, unknown>)[k]
    }
  }
  return withExtras({ version: 1, cards, days }, { practice, flags, pron, sounds })
}

/** A flag as stored (same shape as api/progress.mjs writes). */
export function flagState(on: boolean, at: number, note?: string): FlagState {
  const n = note?.trim().slice(0, 500)
  return n ? { on, at, note: n } : { on, at }
}

/** A practice question's results after one more attempt (same rule as api/progress.mjs). */
export function practiceAttempt(prev: PracticeState | undefined, correct: boolean, at: number): PracticeState {
  const p = prev ?? { seen: 0, right: 0, wrong: 0, lastAt: 0, last: false }
  return {
    seen: p.seen + 1,
    right: p.right + (correct ? 1 : 0),
    wrong: p.wrong + (correct ? 0 : 1),
    lastAt: Math.max(p.lastAt, at),
    last: at >= p.lastAt ? correct : p.last,
  }
}

/** The running average of a sound follows the last ~20 attempts (same as api/progress.mjs). */
export const SOUND_WINDOW = 20

/** A card's pronunciation record after one more attempt (same rule as api/progress.mjs). */
export function pronAttempt(prev: PronState | undefined, score: number, at: number): PronState {
  const p = prev ?? { last: 0, best: 0, attempts: 0, at: 0 }
  return { last: at >= p.at ? score : p.last, best: Math.max(p.best, score), attempts: p.attempts + 1, at: Math.max(p.at, at) }
}

/** A sound's running average after one more score (same rule as api/progress.mjs). */
export function soundAttempt(prev: SoundState | undefined, score: number, at: number): SoundState {
  const p = prev ?? { avg: 0, n: 0, at: 0 }
  const n = p.n + 1
  const avg = p.avg + (score - p.avg) / Math.min(n, SOUND_WINDOW)
  return { avg: Math.round(avg * 10) / 10, n, at: Math.max(p.at, at) }
}

interface Extras {
  practice?: Record<string, PracticeState>
  flags?: Record<string, FlagState>
  pron?: Record<string, PronState>
  sounds?: Record<string, SoundState>
}

/** Adds the optional maps only when they have entries, so progress without them keeps its old shape. */
const withExtras = (p: Progress, extras: Extras): Progress => {
  const out: Progress = { ...p }
  for (const [k, v] of Object.entries(extras) as [keyof Extras, Record<string, unknown>][]) {
    if (v && Object.keys(v).length) (out as unknown as Record<string, unknown>)[k] = v
  }
  return out
}

/** Parses and sanity-checks a progress file. Throws on bad input. */
export function parseProgress(raw: string): Progress {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || typeof data.cards !== 'object' || data.cards === null) {
    throw new Error('Not a Flashcards progress file')
  }
  return withExtras({ version: 1, cards: data.cards, days: data.days ?? {} }, {
    practice: data.practice ?? {},
    flags: data.flags ?? {},
    pron: data.pron ?? {},
    sounds: data.sounds ?? {},
  })
}

/**
 * Combines two copies of the same deck's progress: per card the most recently answered wins; per day the
 * larger counts win; per practice question and per flag the newest wins; per pronunciation record and
 * sound the one with more attempts wins.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const cards: Record<string, CardState> = { ...a.cards }
  for (const [id, s] of Object.entries(b.cards)) {
    const mine = cards[id]
    if (!mine || s.lastAt > mine.lastAt || (s.lastAt === mine.lastAt && s.seen > mine.seen)) cards[id] = s
  }
  const days = { ...a.days }
  for (const [d, s] of Object.entries(b.days)) {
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
    if (!flags[id] || f.at > flags[id].at) flags[id] = f
  }
  const pron = { ...(a.pron ?? {}) }
  for (const [id, s] of Object.entries(b.pron ?? {})) {
    const mine = pron[id]
    if (!mine || s.attempts > mine.attempts || (s.attempts === mine.attempts && s.at > mine.at)) pron[id] = s
  }
  const sounds = { ...(a.sounds ?? {}) }
  for (const [ipa, s] of Object.entries(b.sounds ?? {})) {
    const mine = sounds[ipa]
    if (!mine || s.n > mine.n || (s.n === mine.n && s.at > mine.at)) sounds[ipa] = s
  }
  return withExtras({ version: 1, cards, days }, { practice, flags, pron, sounds })
}

export function downloadProgress(deckId: string, p: Progress): void {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `flashcards-${deckId}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
