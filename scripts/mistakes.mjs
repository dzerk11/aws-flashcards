// Turns "English: my mistakes" (english-mistakes-cards.json, made on the laptop from my own English
// mistakes) into cards of the English vocabulary deck. Used by scripts/import-mistakes.mjs.
//
// A vocabulary card's front is the right English (Say it reads it, the sentence check uses it as the
// target), so every kind becomes "Italian → the right English":
//   correction    front = corrected sentence, translation = Italian, notes = rule + "✗ <the wrong one>"
//   pattern       front = filled sentence, translation = Italian, notes = rule (the gap prompt is dropped)
//   false_friend  front = the English, translation = the Italian with its context, notes = rule
//   calque        same as false_friend
//   choice        front = filled sentence, definition = the gapped sentence and its options (the cue,
//                 since these have no Italian), notes = why. Spelling ones: front = the right spelling,
//                 translation = the Italian word, notes = why + "✗ <the wrong spellings>".
// Ids become "en-own-<id>", so the WordTheme re-import keeps them and a new version updates in place.
// Cards that repeat another are folded into it (MERGES), or into a card the deck already has (INTEGRATE).

export const PREFIX = 'en-own-'
export const TAG = 'my-mistakes'
// "ff-031", or "ff-031-2" for the second card of a split one.
const DATASET_ID = /^(corr|pat|ff|calq|mc)-\d+(-\d)?$/

/** Deck levels (chapter numbers of the English deck). Nothing goes to Core (1), the WordTheme C1 essentials. */
export const HIGH = 2
export const MEDIUM = 3
/** Words that only come up in a rare context: Medium. Everything else: High, whatever the file's priority says. */
export const MEDIUM_IDS = new Set(['ff-011', 'ff-012', 'ff-016', 'ff-024', 'ff-025', 'ff-027', 'ff-031', 'calq-036'])

/** Card folded in → the card that keeps it (same sentence, or its sentence is already the other's example). */
export const MERGES = {
  // Same sentence
  'pat-002': 'corr-008',
  'pat-005': 'corr-010',
  'calq-011': 'corr-013',
  'pat-024': 'corr-062',
  'mc-024': 'corr-062',
  'pat-006': 'corr-011',
  'pat-021': 'corr-023',
  // Sentence already an example of the other card
  'pat-003': 'corr-009',
  'pat-007': 'corr-012',
  'pat-010': 'corr-013',
  'pat-012': 'corr-016',
  'pat-017': 'corr-027',
  'pat-019': 'corr-028',
  'pat-034': 'calq-036',
  // Choice cards that fill in to another card's sentence
  'mc-005': 'corr-024',
  'mc-016': 'corr-052',
  'mc-029': 'corr-086',
  'mc-030': 'pat-030',
  'mc-031': 'corr-076',
  'mc-034': 'ff-029',
  'mc-040': 'calq-037',
  'mc-041': 'corr-069',
  'mc-042': 'corr-096',
  'mc-035': 'corr-083',
  'mc-026': 'corr-085',
  'mc-043': 'corr-094',
  'mc-033': 'ff-028',
  'mc-036': 'ff-033-2', // "is unlikely to", once ff-033 is split
}

/**
 * Cards that join things that aren't synonyms ("rarely / is unlikely to"), one card per meaning.
 * Each piece overrides the card's fields; the first keeps the id, the next ones get "-2", "-3".
 * `into`: the piece is a word the deck already has, so it's folded into that card instead.
 */
export const SPLITS = {
  'ff-013': [
    { front: 'take care of' },
    { front: 'make up for', into: 'en-own-make-up-for', examples: [] },
  ],
  'ff-031': [
    { front: 'Notepad', translation: "blocco note (l'app)" },
    { front: 'a notepad', translation: 'blocco note (di carta)', examples: [] },
  ],
  'ff-033': [
    { front: 'rarely', translation: 'difficilmente (= di rado)' },
    { front: 'is unlikely to', translation: 'difficilmente (= è improbabile)', examples: [] },
  ],
  'calq-027': [
    { front: 'that way', translation: 'in quel modo', notes: ["not 'in that way'"] },
    { front: 'call it something else', translation: '(chiamarlo) in un altro modo', notes: ["not 'call it in a different way'"], examples: [] },
  ],
  'calq-029': [
    { front: 'still no answer', translation: 'ancora nessuna risposta', examples: [] },
    { front: "there's no yellow", translation: "non c'è il giallo" },
  ],
}

/** Mistakes the English deck already has a card for → that card's id (or ids). */
export const INTEGRATE = {
  'calq-007': 'en-6efa1ff0', // take [something] into account
  // if need be, possibly (eventualmente); its example ("if needed") goes only to the first
  'ff-030': ['en-a998ce62', { id: 'en-own-possibly', examples: false }],
  'mc-037': 'en-a998ce62',
  'ff-005': 'en-896c08c0', // show up (comparire)
  'ff-018': 'en-557a7c6d', // assess [something] (valutare)
  'ff-008': 'en-bb4bee03', // lay [something] out (disporre)
  'ff-042': 'en-15a79efb', // provide
}

/** Same English as a card in the deck, but a different lesson: kept as cards of their own. */
export const KEEP_APART = new Set(['ff-037'])

/** "topic:…" tags of the file → tag ids of the English deck. */
export const TOPIC_TAGS = {
  questions: 'Questions',
  'tag-questions': 'Tag questions',
  dative: 'Dative (explain to me)',
  'verb-patterns': 'Verb patterns',
  tenses: 'Tenses',
  agreement: 'Agreement',
  subject: 'Subject',
  'word-order': 'Word order',
  time: 'Time',
  confusables: 'Confusable words',
  prepositions: 'Prepositions',
  articles: 'Articles',
  spelling: 'Spelling',
  gerunds: 'Gerunds',
  'word-choice': 'Word choice',
}
const RENAMED = { 'false-friends': 'false-friend', calques: 'calque' }

/** Tag definitions for deck.json. */
export const TAG_DEFS = [
  { id: TAG, label: 'My mistakes', group: 'Type' },
  { id: 'calque', label: 'Calques', group: 'Register' },
  ...Object.entries(TOPIC_TAGS).map(([id, label]) => ({ id, label, group: 'Grammar & usage' })),
]

const uniq = (xs) => [...new Set(xs)]
/** For comparing sentences: lower case, no slots or parentheses, no punctuation. */
export const norm = (s) =>
  s
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

function tagsOf(m) {
  const out = [TAG]
  for (const t of m.tags) {
    const [kind, value] = t.split(':')
    if (kind !== 'topic') continue // priority: becomes the level, source: is dropped
    const id = RENAMED[value] ?? value
    if (!RENAMED[value] && !TOPIC_TAGS[value]) throw new Error(`${m.id}: unknown topic "${value}"`)
    out.push(id)
  }
  return uniq(out)
}

/** The English sentence or phrase a mistake teaches. */
export function englishOf(m) {
  if (m.kind !== 'choice') return m.back
  if (!m.front.includes('___')) return m.answer
  // "Check that ___ service works. (all of them)": the hint in brackets stays in the cue only.
  return m.front.replace('___', m.answer).replace(/\s*\([^)]*\)\s*$/, '').trim()
}

/** One mistake as an English deck card (without merges). */
export function toCard(m) {
  const base = { id: PREFIX + m.id, front: englishOf(m) }
  let rest
  switch (m.kind) {
    case 'correction':
      rest = { translation: m.italian, notes: [m.rule, `✗ ${m.front}`] }
      break
    case 'pattern':
      rest = { translation: m.italian, notes: [m.rule] }
      break
    case 'false_friend':
    case 'calque':
      rest = { translation: m.front, notes: [m.rule] }
      break
    case 'choice': {
      if (!m.options.includes(m.answer)) throw new Error(`${m.id}: the answer isn't one of the options`)
      if (m.front.includes('___')) {
        rest = { definition: `${m.front} — ${m.options.join(' / ')}`, notes: [m.why] }
      } else {
        const word = m.front.match(/'([^']+)'/)?.[1]
        if (!word) throw new Error(`${m.id}: no gap and no quoted Italian word`)
        rest = { translation: word, notes: [m.why, `✗ ${m.options.filter((o) => o !== m.answer).join(', ')}`] }
      }
      break
    }
    default:
      throw new Error(`${m.id}: unknown kind "${m.kind}"`)
  }
  const card = { ...base, back: rest.definition ?? rest.translation, ...rest }
  if (m.examples?.length) card.examples = [...m.examples]
  card.tags = tagsOf(m)
  for (const k of ['front', 'back']) if (!card[k]?.trim()) throw new Error(`${m.id}: empty ${k}`)
  return card
}

/** One mistake as its cards: one, or one per meaning when it's in SPLITS. `key` is the id without the prefix. */
export function toCards(m) {
  const card = toCard(m)
  const pieces = SPLITS[m.id]
  if (!pieces) return [{ key: m.id, card }]
  return pieces.map(({ into, ...p }, i) => {
    const key = i ? `${m.id}-${i + 1}` : m.id
    // Copies of the lists: a note folded into one piece mustn't show up on the other.
    const piece = { ...card, notes: [...(card.notes ?? [])], examples: [...(card.examples ?? [])], tags: [...card.tags], id: PREFIX + key, ...p }
    piece.back = piece.definition ?? piece.translation
    if (!piece.examples.length) delete piece.examples
    return { key, card: ordered(piece), into }
  })
}

/** The fields in the same order as every other card of the deck. */
const ordered = ({ id, front, back, definition, translation, notes, examples, tags }) =>
  Object.fromEntries(Object.entries({ id, front, back, definition, translation, notes, examples, tags }).filter(([, v]) => v !== undefined))

/** Adds what `from` teaches to `card`: its tags, its rule as a note, its sentence and examples. */
function absorb(card, from, { sentence = true, examples: withExamples = true } = {}) {
  card.tags = uniq([...(card.tags ?? []), ...from.tags])
  const notes = card.notes ?? []
  for (const n of from.notes ?? []) {
    if (n.startsWith('✗ ')) continue // the wrong sentence belongs to the card it came from
    // "suggest + -ing" adds nothing to "suggest + -ing (or: suggest that we set)".
    if (!notes.some((x) => x.toLowerCase().includes(n.toLowerCase()))) notes.push(n)
  }
  if (notes.length) card.notes = notes
  const examples = card.examples ?? []
  const seen = new Set([norm(card.front), ...examples.map(norm)])
  for (const e of [...(sentence ? [from.front] : []), ...(withExamples ? (from.examples ?? []) : [])]) {
    if (!seen.has(norm(e))) (examples.push(e), seen.add(norm(e)))
  }
  if (examples.length) card.examples = examples
}

/** True for a card this import made earlier (it's replaced on every run). */
export const isImported = (c) => c.id.startsWith(PREFIX) && DATASET_ID.test(c.id.slice(PREFIX.length)) && (c.tags ?? []).includes(TAG)

/**
 * Applies the dataset to the English chapter files ({ chapter, topic, cards }[]) and returns new chapter
 * objects plus a report. Running it again on its own output changes nothing.
 */
export function convertMistakes(dataset, chapters, extraExamples = {}) {
  const mistakes = dataset.cards
  const byId = new Map()
  for (const m of mistakes) {
    if (byId.has(m.id)) throw new Error(`duplicate id ${m.id}`)
    byId.set(m.id, m)
  }
  const out = chapters.map((ch) => ({ ...ch, cards: ch.cards.filter((c) => !isImported(c)).map((c) => ({ ...c })) }))
  const chapterOf = (n) => out.find((ch) => ch.chapter === n) ?? fail(`no chapter ${n} in the deck`)
  const report = { added: { [HIGH]: 0, [MEDIUM]: 0 }, merged: [], integrated: [], moved: [] }

  /** Folds a mistake's card into a card the deck has; a Medium/Low/Passive one moves up to High. */
  function integrate(label, target, from, opts) {
    const ch = out.find((c) => c.cards.some((x) => x.id === target)) ?? fail(`${label}: no card ${target} in the deck`)
    const card = ch.cards.find((x) => x.id === target)
    absorb(card, from, opts)
    report.integrated.push(`${label} → ${target} (${card.front})`)
    if (ch.chapter > HIGH) {
      ch.cards = ch.cards.filter((x) => x !== card)
      chapterOf(HIGH).cards.push(card)
      report.moved.push(`${card.front}: ${ch.topic} → ${chapterOf(HIGH).topic}`)
    }
  }

  // 1. Mistakes the deck already has (gone from a newer version of the file: skipped).
  for (const [mid, targets] of Object.entries(INTEGRATE)) {
    const m = byId.get(mid)
    if (!m) continue
    for (const t of [targets].flat()) {
      const { id, examples = true } = typeof t === 'string' ? { id: t } : t
      integrate(mid, id, toCard(m), { sentence: m.kind === 'choice' && examples, examples })
    }
  }

  // 2. New cards (one per meaning for a split one), with the ones that repeat them folded in.
  const cards = new Map()
  const pieces = mistakes.filter((m) => !INTEGRATE[m.id]).flatMap((m) => toCards(m))
  const keys = new Set(pieces.filter((p) => !p.into).map((p) => p.key))
  // A newer version of the file may drop cards: a merge applies only when both are still there.
  const merges = Object.fromEntries(Object.entries(MERGES).filter(([from, into]) => byId.has(from) && keys.has(into)))
  for (const [from, into] of Object.entries(merges)) {
    if (merges[into]) throw new Error(`merge ${from} → ${into}: ${into} is itself folded away`)
  }
  for (const p of pieces) {
    if (merges[p.key]) continue
    if (p.into) integrate(p.key, p.into, p.card, { sentence: false })
    else cards.set(p.key, p.card)
  }
  for (const p of pieces) {
    const into = merges[p.key]
    if (!into) continue
    absorb(cards.get(into), p.card)
    report.merged.push(`${p.key} → ${into}`)
  }

  // Examples written for the deck (scripts/mistakes-examples.json), so every card has three.
  report.unusedExamples = []
  for (const [key, list] of Object.entries(extraExamples)) {
    const card = cards.get(key)
    if (!card) {
      report.unusedExamples.push(key)
      continue
    }
    const examples = card.examples ?? []
    const seen = new Set([norm(card.front), ...examples.map(norm)])
    for (const e of list) if (!seen.has(norm(e))) (examples.push(e), seen.add(norm(e)))
    if (examples.length) card.examples = examples
  }

  // 3. Nothing may still repeat: not another new card, nor a card the deck has.
  const fronts = new Map()
  for (const [id, c] of cards) {
    const k = norm(c.front)
    if (fronts.has(k)) fail(`${id} and ${fronts.get(k)} teach the same sentence ("${c.front}"): add a merge`)
    fronts.set(k, id)
  }
  for (const [id, c] of cards) {
    for (const e of c.examples ?? []) {
      const other = fronts.get(norm(e))
      if (other && other !== id) fail(`${other}'s sentence is an example of ${id}: add a merge`)
    }
  }
  const deckFronts = new Map()
  for (const ch of out) for (const c of ch.cards) deckFronts.set(norm(c.front), c.id)
  for (const [id, c] of cards) {
    const hit = deckFronts.get(norm(c.front))
    if (hit && !KEEP_APART.has(id)) fail(`${id} ("${c.front}") is already in the deck as ${hit}: add it to INTEGRATE or KEEP_APART`)
  }

  for (const [id, c] of cards) {
    const level = MEDIUM_IDS.has(id.replace(/-\d$/, '')) ? MEDIUM : HIGH
    chapterOf(level).cards.push(ordered(c))
    report.added[level]++
  }
  report.total = cards.size
  return { chapters: out, report }
}

function fail(msg) {
  throw new Error(msg)
}
