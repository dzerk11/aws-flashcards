/**
 * An example sentence with the card's word blanked out, as a hint when guessing the word.
 * Each main word of the headword (3+ letters, without placeholders or labels) is matched with its
 * inflections ("come up with" also blanks "came", "coming"; "rely" blanks "relied").
 */
export function gapped(example: string, headword: string): string {
  const words = headword
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .split(/[\s/]+/)
    .map((w) => w.replace(/[^\p{L}'-]/gu, ''))
    // Placeholders and verb-form slots ("doing", "to do") aren't the answer, so they stay visible.
    .filter((w) => w.length >= 3 && !SKIP.test(w))
  let out = example
  for (const w of words) {
    const stem = w.toLowerCase().replace(/(e|y)$/, '')
    const forms = [stem, ...(IRREGULAR[w.toLowerCase()] ?? [])]
    const re = new RegExp(`\\b(${forms.map(escape).join('|')})[\\p{L}]*`, 'giu')
    out = out.replace(re, '____')
  }
  return out.replace(/(____\s*){2,}/g, '____ ')
}

const SKIP = /^(one's|somebody's|the|and|for|with|something|somebody|someone|doing|does|did|done|vs)$/i

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Past forms that don't start like the base verb, for common phrasal-verb verbs. */
const IRREGULAR: Record<string, string[]> = {
  come: ['came'], take: ['took'], give: ['gave'], get: ['got'], go: ['went', 'gone'], run: ['ran'],
  bring: ['brought'], think: ['thought'], buy: ['bought'], catch: ['caught'], hold: ['held'], keep: ['kept'],
  leave: ['left'], make: ['made'], put: ['put'], set: ['set'], sit: ['sat'], stand: ['stood'], tell: ['told'],
  throw: ['threw', 'thrown'], wear: ['wore', 'worn'], break: ['broke', 'broken'], fall: ['fell'], find: ['found'],
  draw: ['drew', 'drawn'], drive: ['drove', 'driven'], speak: ['spoke', 'spoken'], write: ['wrote', 'written'],
  choose: ['chose', 'chosen'], feel: ['felt'], lose: ['lost'], mean: ['meant'], pay: ['paid'], say: ['said'],
  seek: ['sought'], sell: ['sold'], send: ['sent'], shoot: ['shot'], stick: ['stuck'], strike: ['struck'],
  teach: ['taught'], win: ['won'], blow: ['blew', 'blown'], grow: ['grew', 'grown'], fight: ['fought'],
}
