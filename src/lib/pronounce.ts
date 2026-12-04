import { ref, watch } from 'vue'
import { api } from './api'
import { authEnabled } from './auth'
import { toBase64, type Recording } from './recorder'

// Pronunciation scoring (POST /api/pronounce/{deck}, api/pronounce.mjs): a recording scored sound by
// sound by Azure against the text you meant to say. In local development the Vite server answers with
// Azure when AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are set; otherwise a stub answers, to try the screen.

export interface PhonemeScore {
  ipa: string
  accuracy: number
  /** The sound Azure heard instead, when it is confident it wasn't the expected one. */
  heard?: string
}
export interface WordScore {
  word: string
  accuracy: number
  /** "Mispronunciation", "Omission" (not said), "Insertion" (said but not in the text). */
  error?: string
  phonemes: PhonemeScore[]
}
export interface PronounceResult {
  reference: string
  scores: { accuracy: number | null; fluency: number | null; completeness: number | null; overall: number | null }
  words: WordScore[]
  transcript: string
  /** Made up locally: the real scoring runs only with an Azure key. */
  stub?: boolean
}

export const MAX_TEXT = 400

/** What Say it asks you to read, kept per browser: the card's word, one of its examples, or your own text. */
export type SayMode = 'word' | 'example' | 'text'
const MODE_KEY = 'flashcards:say-mode'
const readMode = (): SayMode => {
  try {
    const m = localStorage.getItem(MODE_KEY)
    return m === 'example' || m === 'text' ? m : 'word'
  } catch {
    return 'word'
  }
}
export const sayMode = ref<SayMode>(readMode())
watch(sayMode, (m) => {
  try {
    localStorage.setItem(MODE_KEY, m)
  } catch {
    /* ignore */
  }
})
export const pronounceAvailable = authEnabled || import.meta.env.DEV

/**
 * A card's headword as spoken (same rule as api/pronounce.mjs): "put [somebody/something] off" →
 * "put somebody off"; optional parts in parentheses dropped; the first of "show up / turn up" or "x vs y".
 */
export function spokenWord(front: string): string {
  return front
    .replace(/\[([^\]/]*)[^\]]*\]/g, '$1')
    .replace(/\([^)]*\)/g, '')
    .split(/\s+\/\s+|\s+vs\.?\s+/)[0]
    .replace(/\s+/g, ' ')
    .trim()
}

/** What is scored: a card's word or one of its examples, or a free text. */
export type Target = { cardId: string; example?: number; text: string } | { text: string }

export async function pronounce(deckId: string, target: Target, rec: Recording): Promise<PronounceResult> {
  const body = JSON.stringify({ ...target, audio: toBase64(rec.wav) })
  const path = `/api/pronounce/${encodeURIComponent(deckId)}`
  const init = { method: 'POST', body }
  const res = authEnabled ? await api(path, init) : await fetch(path, { ...init, headers: { 'Content-Type': 'application/json' } })
  const data = await res.json().catch(() => ({}))
  if (!authEnabled && res.status === 503) return stubResult(target.text)
  if (!res.ok) throw new Error(data?.error ?? `Scoring failed (${res.status})`)
  return data as PronounceResult
}

/** Each sound's average accuracy in one result (words not said are left out). */
export function soundScores(r: PronounceResult): Record<string, number> {
  const sum: Record<string, { t: number; n: number }> = {}
  for (const w of r.words) {
    if (w.error === 'Omission' || w.error === 'Insertion') continue
    for (const p of w.phonemes) {
      const s = (sum[p.ipa] ??= { t: 0, n: 0 })
      s.t += p.accuracy
      s.n++
    }
  }
  return Object.fromEntries(Object.entries(sum).map(([k, s]) => [k, Math.round(s.t / s.n)]))
}

export interface WeakSound {
  ipa: string
  accuracy: number
  heard?: string
  /** Words it came up in, weakest first. */
  words: string[]
}

/** Sounds scored under 60, weakest first, each with the words it was weak in. */
export function weakSounds(r: PronounceResult, below = 60): WeakSound[] {
  const by = new Map<string, WeakSound>()
  for (const w of r.words) {
    if (w.error === 'Omission' || w.error === 'Insertion') continue
    for (const p of w.phonemes) {
      if (p.accuracy >= below) continue
      const s = by.get(p.ipa)
      if (!s) by.set(p.ipa, { ipa: p.ipa, accuracy: p.accuracy, heard: p.heard, words: [w.word] })
      else {
        if (p.accuracy < s.accuracy) Object.assign(s, { accuracy: p.accuracy, heard: p.heard ?? s.heard })
        if (!s.words.includes(w.word)) s.words.push(w.word)
      }
    }
  }
  return [...by.values()].sort((a, b) => a.accuracy - b.accuracy)
}

/** Score colour classes: good from 80, fair from 60. */
export const scoreClass = (n: number | null | undefined) =>
  n === null || n === undefined ? 'text-ink-3' : n >= 80 ? 'text-good-ink' : n >= 60 ? 'text-warn-ink' : 'text-bad-ink'

/* ---------- local stub ---------- */

// A few spellings and the sound an Italian speaker most often misses there, to make the stub look real.
const STUB_SOUNDS: [RegExp, string, string][] = [
  [/th/, 'θ', 't'],
  [/a(?!r|y|i|u|w)/, 'æ', 'ɛ'],
  [/i(?!gh|e|r)/, 'ɪ', 'i'],
  [/^h/, 'h', ''],
  [/or|ar/, 'ɔ', 'ɝ'],
]

function stubResult(text: string): PronounceResult {
  const words = text.split(/\s+/).filter(Boolean).map((raw, i) => {
    const word = raw.replace(/[^\p{L}'-]/gu, '')
    const lower = word.toLowerCase()
    const phonemes: PhonemeScore[] = []
    for (const [re, ipa, heard] of STUB_SOUNDS) {
      if (!re.test(lower)) continue
      const accuracy = (lower.length * 17 + i * 23) % 70 + 20
      phonemes.push({ ipa, accuracy, ...(accuracy < 60 && heard ? { heard } : {}) })
    }
    if (!phonemes.length) phonemes.push({ ipa: 'ə', accuracy: 92 })
    const accuracy = Math.round(phonemes.reduce((s, p) => s + p.accuracy, 0) / phonemes.length)
    return { word, accuracy, ...(accuracy < 60 ? { error: 'Mispronunciation' } : {}), phonemes }
  })
  const accuracy = Math.round(words.reduce((s, w) => s + w.accuracy, 0) / Math.max(1, words.length))
  return { reference: text, scores: { accuracy, fluency: 85, completeness: 100, overall: Math.round(accuracy * 0.6 + 38) }, words, transcript: text, stub: true }
}
