// Turns a WordTheme export (the JSON inside a .wt zip) into chapter files and a progress file.
// Pure functions, so they can be tested with `node --test`; the CLI is scripts/import-wordtheme.mjs.
//
// WordTheme JSON, as exported (version 3):
//   lword[]   words: { uid, m: word, t: translation, dc: created, gcl: [{ t: 1 | 4, lcw: [{ l: text, i?: order }] }],
//             tm?: score (about ±7 per answer), dr?: last review }. Group t=1 holds the definition lines
//             (or notes), t=4 the examples; inside a group the line without "i" comes first.
//   ltag[] + atw[]           tags ({ id, l }) and which word has which ({ t, w }).
//   ltheme[] + listAssoWT[]  themes ({ id, l }) and which word is in which ({ t, w }).

const DAY = 86_400_000
/** Every card should have this many examples; a re-import keeps the ones added by hand up to here. */
export const MIN_EXAMPLES = 3

/** How each deck reads its export. */
export const CONFIGS = {
  english: {
    prefix: 'en-',
    // Chapters come from the urgency tag; the new/old themes are ignored.
    chaptersFrom: 'tags',
    chapters: { Core: 1, High: 2, Medium: 3, Low: 4, Passive: 5 },
    // Group 1 is English: the first line is the definition, the rest are notes.
    definitions: true,
    // Part-of-speech hints in the Italian translation give a type tag (phrasal verb, idiom…).
    typeHints: true,
    // Words that join things that aren't synonyms ("take / pass / fail an exam"), split by hand in the
    // chapter files: the first card keeps the WordTheme id (and its progress), the others are "en-own-…".
    // The import leaves these cards as they are instead of writing the joined word back.
    split: [
      'en-528e07d6', // all in all / on the whole / overall
      'en-a998ce62', // possibly / if need be
      'en-331c6325', // remember / forget to do vs doing
      'en-67fb8301', // start / begin / continue [doing] or [to do]
      'en-019bec41', // a board / the boardroom
      'en-576bc21b', // take / pass / fail / flunk an exam
      'en-b335cd6b', // love / hate [doing] or [to do]
      'en-9153ec2a', // drive [something] up / down
      'en-669e6520', // a freshman / sophomore / junior / senior
    ],
  },
  french: {
    prefix: 'fr-',
    // Chapters come from the CEFR level themes; the WordTheme tags are topics.
    chaptersFrom: 'themes',
    chapters: { 'A1-A2': 1, B1: 2, B2: 3 },
    topicTags: true,
    // Group 1 holds short notes in Italian, not a definition.
    definitions: false,
  },
}

/** WordTheme score → step of the review ladder. Tune here. */
export function stepForScore(tm) {
  if (tm >= 44) return 5
  if (tm >= 30) return 4
  if (tm >= 15) return 2
  if (tm >= 1) return 1
  return 0
}

/** "Travail et bureau" → "travail-et-bureau" */
export const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** Register and type hints in the Italian translation ("… (verbo frasale)") or the word ("fed up (inf)"). */
const HINTS = [
  [/verbo frasale/, 'phrasal-verb'],
  [/modo di dire/, 'idiom'],
  [/espressione fissa/, 'expression'],
  [/connettivo|congiunzione/, 'connector'],
  [/\baggettivo\b/, 'adjective'],
  [/\bavverbio\b/, 'adverb'],
  [/\bsostantivo\b/, 'noun'],
  [/\bverbo\b(?! frasale)/, 'verb'],
]
const REGISTER = [
  [/\binformale\b|\(inf\)/, 'informal'],
  [/\bformale\b|\(formal\)/, 'formal'],
  [/\bvolgare\b|\(vulg\)/, 'vulgar'],
  [/\bamericano\b/, 'american'],
]
const TYPE_TAGS = new Set(HINTS.map(([, t]) => t))

function ruleTags(word, translation, notes) {
  const hint = (translation.match(/\(([^()]*)\)\s*$/)?.[1] ?? '').toLowerCase()
  const types = HINTS.filter(([re]) => re.test(hint)).map(([, t]) => t).slice(0, 1)
  const register = REGISTER.filter(([re]) => re.test(hint) || re.test(word.toLowerCase())).map(([, t]) => t)
  const trap = notes.some((n) => /^trap\b/i.test(n)) ? ['false-friend'] : []
  return { types, others: [...register, ...trap] }
}

/* ---------- Cleaning: labels and hints that aren't part of the word or the sentence ---------- */

/** Register and part-of-speech labels in a headword, e.g. "fed up (inf)", and the tag each one becomes. */
const WORD_LABELS = { inf: 'informal', formal: 'formal', literary: 'formal', vulg: 'vulgar', dated: null, verb: null, noun: null, adj: null, conjunction: null }
/** Small words that make a bracketed part of the phrase itself: "follow up (on [something])", "(one's)". */
const PARTICLES = new Set(
  "on of to at into for against in about with up out off down over one's the a an from by favour favor something somebody doing do it".split(' '),
)
const GENDER = /^(m|f)( pl)?$|^m\/f$/

/**
 * Splits a headword into the word itself and what was written around it:
 * labels become tags ("fed up (inf)" → "fed up" + informal), a French gender becomes `gender`
 * ("l'assiette (f)" → "l'assiette" + f), glosses are dropped ("put off (postpone)" → "put off"),
 * and optional parts of the phrase stay ("follow up (on [something])").
 */
/**
 * Verb patterns: "+ -ing" when the word holds "doing" ("enjoy [doing something]") or a note says
 * "Pattern: enjoy + -ing"; "+ to do" for "decide to do [something]" or "Pattern: decide + to do".
 */
export function patternTags(word, texts = []) {
  const w = word.replace(/[\[\]]/g, '')
  const t = texts.filter(Boolean).join('\n')
  const out = []
  if (/\bdoing\b/.test(w) || /\+\s*-ing\b/i.test(t)) out.push('ing-form')
  if (/\bto do\b|\(to\) do\b/.test(w) || /\+\s*(somebody\s*\+\s*)?(\(to\)|to) do\b/i.test(t)) out.push('to-infinitive')
  return out
}

export function cleanWord(word) {
  // A few summary entries carry a whole cheat sheet in the word field, one example per line;
  // the same lists are in their notes, so only the first line is the word.
  word = word.split(/\r?\n/)[0].trim()
  const tags = []
  let gender
  const out = word.replace(/\s*\(([^()]*)\)/g, (all, inner) => {
    const c = inner.trim()
    const parts = c.split(/\s*,\s*/)
    if (parts.every((p) => p in WORD_LABELS)) {
      for (const p of parts) if (WORD_LABELS[p]) tags.push(WORD_LABELS[p])
      return ''
    }
    if (GENDER.test(c)) {
      gender = c
      return ''
    }
    const words = c.replace(/\[[^\]]*\]/g, ' ').split(/[\s/]+/).filter(Boolean)
    return words.length && words.every((w) => PARTICLES.has(w.toLowerCase())) ? all : ''
  })
  return { word: out.replace(/[ \t]{2,}/g, ' ').trim(), tags, gender }
}

/** Grammar and register categories that end many translations: "Stufo (informale)", "(verbo frasale)". */
const CATEGORY =
  /^(verbo( frasale)?( a tre parti)?|verbo e sostantivo|aggettivo|sostantivo( plurale)?|avverbio|connettivo( formale)?|congiunzione|preposizione|pronome relativo possessivo|relativa formale.*|modo di dire|espressione( fissa| di apertura)?|formale|informale|volgare|americano|datato|negativo|eufemismo aziendale)$/i

/** Words that only describe a category or register; a hint made only of these is dropped ("molto formale", "arcaico o letterario"). */
const CATEGORY_WORDS = new Set(
  'verbo frasale aggettivo sostantivo avverbio connettivo congiunzione preposizione modo di dire espressione fissa formale informale volgare americano datato negativo molto letterario giornalistico biblico arcaico scherzoso termine transitivo non numerabile plurale o e'.split(' '),
)
const isCategory = (p) => CATEGORY.test(p) || p.toLowerCase().split(/\s+/).every((w) => CATEGORY_WORDS.has(w))

/**
 * Drops the category hint at the end of a translation, keeping any real gloss:
 * "Leggere ad alta voce (verbo frasale)" → "Leggere ad alta voce";
 * "Esausto (aggettivo, connotazione positiva)" → "Esausto (connotazione positiva)";
 * "Balcone (di un edificio)" stays.
 */
export function cleanTranslation(t) {
  return t
    .replace(/\s*\(([^()]*)\)\s*$/, (all, inner) => {
      const kept = inner
        .split(/\s*,\s*/)
        .map((p) => p.replace(/^([^:]+):\s*/, (pre, cat) => (isCategory(cat.trim()) ? '' : pre)))
        .filter((p) => p && !isCategory(p.trim()))
      return kept.length ? ` (${kept.join(', ')})` : ''
    })
    .trim()
}

/** Drops sense numbers at the start of a line: "(1) A quarrel…" → "A quarrel…". */
export const cleanLine = (l) => l.replace(/^\s*(\(\d+\)|\d+[).])\s+/, '').trim()

const lines = (w, t) =>
  [...(w.gcl?.find((g) => g.t === t)?.lcw ?? [])].sort((a, b) => (a.i ?? 0) - (b.i ?? 0)).map((c) => c.l.trim()).filter(Boolean)

/** A deterministic 0..1 value per id, to spread due dates without randomness. */
function spread(id) {
  let h = 2166136261
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (h >>> 0) / 2 ** 32
}

/**
 * Converts one export.
 * @param dict      the parsed dictionary.txt
 * @param deckId    a key of CONFIGS
 * @param opts.days the deck's review ladder in days (deck.json schedule.days)
 * @param opts.now  import time (ms)
 * @param opts.extras  { [cardId]: { ipa?, tags? } } from a separate pass (IPA, topic and sound tags)
 * @param opts.existing { [cardId]: card } cards already in the deck: their ipa and tags are kept
 * @returns { chapters: ChapterFile[], progress, tags: string[] (WordTheme topic tags, French) , stats }
 */
export function convert(dict, deckId, { days, now, extras = {}, existing = {} }) {
  const cfg = CONFIGS[deckId]
  if (!cfg) throw new Error(`No WordTheme config for deck "${deckId}"`)
  const tagName = new Map(dict.ltag.map((t) => [t.id, t.l]))
  const themeName = new Map(dict.ltheme.map((t) => [t.id, t.l]))
  const tagsOf = new Map()
  for (const a of dict.atw) tagsOf.set(a.w, [...(tagsOf.get(a.w) ?? []), tagName.get(a.t)])
  const themesOf = new Map()
  for (const a of dict.listAssoWT) themesOf.set(a.w, [...(themesOf.get(a.w) ?? []), themeName.get(a.t)])

  const chapterNames = Object.entries(cfg.chapters).sort((a, b) => a[1] - b[1])
  const byChapter = new Map(chapterNames.map(([name, n]) => [n, { chapter: n, topic: name, cards: [] }]))
  const progress = { version: 1, cards: {}, days: {} }
  const stats = { words: 0, skipped: [], seen: 0, mastered: 0, weak: 0 }
  const topicTags = new Set()

  for (const w of dict.lword) {
    const id = cfg.prefix + w.uid.slice(0, 8)
    if (cfg.split?.includes(id)) {
      // Split by hand: keepOwnCards puts the chapter files' cards back; only the progress comes from here.
      const state = stateFor(w, id, { days, now })
      if (state) progress.cards[id] = state
      continue
    }
    const groupNames = cfg.chaptersFrom === 'tags' ? (tagsOf.get(w.id) ?? []) : (themesOf.get(w.id) ?? [])
    const chapter = groupNames.map((g) => cfg.chapters[g]).find((n) => n !== undefined)
    if (chapter === undefined) {
      stats.skipped.push(`${w.m}: no ${cfg.chaptersFrom === 'tags' ? 'urgency tag' : 'level theme'}`)
      continue
    }
    const rawWord = w.m.trim()
    const rawTranslation = w.t.trim()
    const clean = cleanWord(rawWord)
    const word = clean.word
    const translation = cleanTranslation(rawTranslation)
    const group1 = lines(w, 1).map(cleanLine)
    const examples = lines(w, 4).map(cleanLine)
    const definition = cfg.definitions ? group1[0] : undefined
    const notes = cfg.definitions ? group1.slice(1) : group1

    const extra = extras[id] ?? {}
    const prev = existing[id] ?? {}
    // Examples added in the chapter files top WordTheme's up to MIN_EXAMPLES (WordTheme's come first).
    for (const e of prev.examples ?? []) if (examples.length < MIN_EXAMPLES && !examples.includes(e)) examples.push(e)
    let tags
    const patterns = cfg.definitions ? patternTags(word, [definition, ...notes]) : []
    if (prev.tags) tags = [...new Set([...prev.tags, ...clean.tags, ...patterns])]
    else {
      const rules = ruleTags(rawWord, rawTranslation, notes)
      const fromExtra = extra.tags ?? []
      // The separate pass picks the one type tag; rules only fill it in when that pass gave none.
      const types = !cfg.typeHints || fromExtra.some((t) => TYPE_TAGS.has(t)) ? [] : rules.types
      const topics = cfg.topicTags ? (tagsOf.get(w.id) ?? []).map((t) => (topicTags.add(t), slug(t))) : []
      tags = [...new Set([...types, ...fromExtra, ...rules.others, ...clean.tags, ...topics, ...patterns])]
    }
    const ipa = prev.ipa ?? extra.ipa

    const card = {
      id,
      front: word,
      back: definition ?? translation,
      ...(definition ? { definition } : {}),
      translation,
      ...(clean.gender ? { gender: clean.gender } : {}),
      ...(notes.length ? { notes } : {}),
      ...(examples.length ? { examples } : {}),
      ...(ipa ? { ipa } : {}),
      tags,
    }
    byChapter.get(chapter).cards.push(card)
    stats.words++

    const state = stateFor(w, id, { days, now })
    if (state) {
      progress.cards[id] = state
      stats.seen++
      if (state.step >= 4) stats.mastered++
      if (state.wrong > 0 && state.wrong >= state.right) stats.weak++
    }
  }
  return { chapters: [...byChapter.values()].filter((c) => c.cards.length), progress, topicTags: [...topicTags], stats }
}

/**
 * The card's progress from its WordTheme score and last review, or null if never studied.
 * Overdue cards are spread over the next 7 days (weak ones over the next day) so they don't all come back at once.
 */
/**
 * Cards added by hand, not in WordTheme: their id starts with "<prefix>own-" (e.g. "en-own-flaky").
 * A re-import rewrites the chapter files from the export, so these are put back in their chapter, and so
 * are the WordTheme words split by hand (`split`: the first piece keeps the WordTheme id).
 * @param chapters the converted chapters (changed in place)
 * @param oldChapters the chapter files as they were before the import
 * @returns the cards whose chapter no longer exists
 */
export function keepOwnCards(chapters, oldChapters, prefix, split = []) {
  const lost = []
  for (const old of oldChapters) {
    for (const card of old.cards.filter((c) => c.id.startsWith(`${prefix}own-`) || split.includes(c.id))) {
      const ch = chapters.find((c) => c.chapter === old.chapter)
      if (ch) ch.cards.push(card)
      else lost.push(card)
    }
  }
  return lost
}

export function stateFor(w, id, { days, now }) {
  const hasScore = typeof w.tm === 'number'
  if (!hasScore && !w.dr) return null
  const tm = hasScore ? w.tm : 0
  const step = Math.min(stepForScore(tm), days.length)
  const lastAt = Date.parse(w.dr ?? w.dc) || now
  const firstAt = Math.min(Date.parse(w.dc) || lastAt, lastAt)
  const right = tm > 0 ? Math.max(1, Math.round(tm / 7)) : 0
  const wrong = tm < 0 ? Math.max(1, Math.round(-tm / 7)) : 0
  const seen = Math.max(1, right + wrong)
  let dueAt = step > 0 ? lastAt + days[step - 1] * DAY : now
  if (dueAt <= now) dueAt = now + Math.round(spread(id) * (step > 0 ? 7 : 1) * DAY)
  return { step, dueAt, seen, right, wrong, lastAt, firstAt }
}
