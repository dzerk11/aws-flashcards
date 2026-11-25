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

/** The text of one take, from its results in order, without Android's repeats. */
export function takeText(results: string[]): string {
  const out: string[] = []
  for (const raw of results) {
    const t = raw.trim()
    if (!t) continue
    const prev = out.at(-1)
    if (prev !== undefined && norm(t).startsWith(norm(prev))) out[out.length - 1] = t
    else if (prev !== undefined && norm(prev).startsWith(norm(t))) continue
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
