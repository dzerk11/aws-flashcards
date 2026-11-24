// Checking a written verb form: case, spacing, curly apostrophes and a final full stop don't matter;
// a form right except for its accents is "accents" (almost), not wrong.

export type Verdict = 'right' | 'accents' | 'wrong'

const norm = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s*'\s*/g, "'")
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[.!?]+$/, '')
const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC')

/**
 * `answers` are the accepted forms (without the subject); `lead` is what was shown before the blank
 * ("nous", "que j'", "she has"), which the learner may have typed again.
 */
export function checkAnswer(typed: string, answers: string[], lead = ''): Verdict {
  let t = norm(typed)
  const l = norm(lead)
  if (l && !l.startsWith('(')) {
    if (l.endsWith("'") && t.startsWith(l)) t = t.slice(l.length)
    else if (t.startsWith(`${l} `)) t = t.slice(l.length + 1)
  }
  const ok = answers.map(norm)
  if (ok.includes(t)) return 'right'
  if (ok.map(bare).includes(bare(t))) return 'accents'
  return 'wrong'
}
