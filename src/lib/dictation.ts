// Joining what the browser's speech recognition hears into one sentence.
//
// The 🎤 listens in continuous mode, and Chrome still ends a take after a pause or a few seconds, so
// SentenceCheck starts a new take until you tap the 🎤 or stay quiet for a while. Two quirks:
// - Desktop Chrome sends a take as separate pieces: "I went", "to the store".
// - Chrome on Android repeats itself: each result holds everything so far ("I went", "I went to",
//   "I went to the store"), so joining them would say everything three times.

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,!?;:]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Whether `long` starts with the words of `short`. A result can pick a different guess than the one
 * before it (pickAlternative), so one word in three may differ; shorter pieces have to match exactly.
 */
function startsLike(long: string, short: string): boolean {
  const a = norm(long).split(' ')
  const b = norm(short).split(' ')
  if (b.length > a.length) return false
  let diff = 0
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) diff++
  return diff <= Math.floor(b.length / 3)
}

/** The text of one take, from its results in order, without Android's repeats. */
export function takeText(results: string[]): string {
  const out: string[] = []
  for (const raw of results) {
    const t = raw.trim()
    if (!t) continue
    const prev = out.at(-1)
    if (prev !== undefined && startsLike(t, prev)) out[out.length - 1] = t
    else if (prev !== undefined && startsLike(prev, t)) continue
    else out.push(t)
  }
  return out.join(' ')
}

/** The sentence so far: the earlier takes, then this one. */
export function joinTakes(before: string, take: string): string {
  const a = before.trim()
  const b = take.trim()
  if (!a) return b
  if (!b) return a
  if (norm(b).startsWith(norm(a))) return b
  return `${a} ${b}`
}

/** How long to wait: stop after this much silence once something was said… */
export const SILENCE_MS = 3000
/** …or this long if nothing was said at all. */
export const NOTHING_SAID_MS = 8000
/** A take never runs longer than this. */
export const MAX_LISTEN_MS = 60_000

/* Recognizing the card's word. Chrome can return several guesses for each result, and the right one is
   often not the first when the word is rare. The card's word also decides whether the sentence is
   checked straight away (SentenceCheck). */

/** One of the recognizer's guesses for a result. */
export interface Guess {
  transcript: string
  /** 0 to 1; Chrome sends 0 when it doesn't know (interim results, some Android versions). */
  confidence: number
}

/** Below this, a guess is shown for you to look at before it's checked. */
export const CONFIDENT = 0.75

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
const words = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/**
 * The card's word as forms to listen for, each a list of words: "map out [something]" → [["map", "out"]],
 * "bas / basse" → [["bas"], ["basse"]]. Slots in [brackets], optional parts in (parentheses), a
 * leading French article and one-letter words ("l'", "I'm") are left out.
 */
export function targetForms(front: string): string[][] {
  const forms: string[][] = []
  for (const part of front.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').split('/')) {
    const w = words(part.replace(/^\s*(l['’]|les?\s|la\s|une?\s|des\s)/i, ''))
    const long = w.filter((x) => x.length > 1)
    if (long.length) forms.push(long)
  }
  return forms
}

/** The text to give the recognizer as a hint: the forms, written as words. */
export function targetPhrases(front: string): string[] {
  return targetForms(front).map((f) => f.join(' '))
}

/** Whether a heard word can be a form of a target word: "mapped" for "map", "studied" for "study". */
const sameWord = (heard: string, target: string) => heard.startsWith(target.slice(0, Math.max(3, target.length - 2)))

/** How many words of the best-matching form are in the text. */
function score(text: string, forms: string[][]): number {
  const heard = words(text)
  let best = 0
  for (const f of forms) best = Math.max(best, f.filter((t) => heard.some((h) => sameWord(h, t))).length)
  return best
}

/**
 * Whether the text has the card's word: every word of one form, or, for long expressions, the words
 * of three letters or more ("be on the same page" → "the same page"). Irregular forms ("caught" for
 * "catch") are missed, which only means the sentence waits for you to tap Check.
 */
export function hasTarget(text: string, forms: string[][]): boolean {
  const heard = words(text)
  return forms.some((f) => {
    const need = f.length > 2 ? f.filter((t) => t.length > 2) : f
    return need.every((t) => heard.some((h) => sameWord(h, t)))
  })
}

/** From one result's guesses, the one with the most of the card's word; Chrome's first on a tie. */
export function pickAlternative(guesses: Guess[], forms: string[][]): { guess: Guess; swapped: boolean } {
  let best = 0
  let bestScore = score(guesses[0]?.transcript ?? '', forms)
  for (let i = 1; i < guesses.length; i++) {
    const s = score(guesses[i].transcript, forms)
    if (s > bestScore) {
      best = i
      bestScore = s
    }
  }
  return { guess: guesses[best] ?? { transcript: '', confidence: 0 }, swapped: best > 0 }
}
