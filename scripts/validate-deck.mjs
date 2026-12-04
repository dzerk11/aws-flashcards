#!/usr/bin/env node
// Validates every deck in src/data/decks and prints counts per deck, topic and tag.
// Each deck is a folder with a deck.json, chapter files (NN-topic.json) and optional
// practice questions (practice/NN-topic.json).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** "Guide p.17" → 17 when the label matches (same rule as src/lib/source.ts), else null. */
const sourcePage = (src, label) => {
  const m = typeof src === 'string' ? src.match(/^(.+?) p\.\s*(\d+)/) : null
  return m && m[1] === label ? Number(m[2]) : null
}

const root = join(import.meta.dirname, '..', 'src', 'data', 'decks')
/** Tags for decks that don't list their own in deck.json "tags". */
const DEFAULT_TAGS = new Set(['numbers', 'vs', 'changed'])
const CARD_FIELDS = ['id', 'front', 'back', 'why', 'note', 'tags', 'src', 'priority']
const VOCAB_FIELDS = ['definition', 'translation', 'notes', 'examples', 'ipa', 'gender']
const DIRECTIONS = ['definition', 'word', 'translation']
const errors = []
let grand = 0

const deckDirs = readdirSync(root).filter((d) => statSync(join(root, d)).isDirectory()).sort()
for (const dir of deckDirs) {
  const path = join(root, dir)
  let meta
  try {
    meta = JSON.parse(readFileSync(join(path, 'deck.json'), 'utf8'))
  } catch (e) {
    errors.push(`${dir}: missing or invalid deck.json (${e.message})`)
    continue
  }
  if (meta.id !== dir) errors.push(`${dir}/deck.json: "id" must equal the folder name ("${dir}")`)
  if (!meta.name) errors.push(`${dir}/deck.json: missing "name"`)
  if (meta.examDate && Number.isNaN(new Date(meta.examDate).getTime())) errors.push(`${dir}/deck.json: invalid "examDate"`)
  if (meta.kind !== undefined && meta.kind !== 'vocab') errors.push(`${dir}/deck.json: "kind" must be "vocab" or absent`)
  const vocab = meta.kind === 'vocab'
  if (vocab && (typeof meta.lang !== 'string' || !/^[a-z]{2}(-[A-Z]{2})?$/.test(meta.lang))) errors.push(`${dir}/deck.json: vocab decks need "lang" like "en-US"`)
  if (meta.badge !== undefined && (typeof meta.badge !== 'string' || !meta.badge || meta.badge.length > 3)) errors.push(`${dir}/deck.json: "badge" must be 1–3 characters`)
  if (meta.hue !== undefined && !(meta.hue >= 0 && meta.hue <= 360)) errors.push(`${dir}/deck.json: "hue" must be 0–360`)
  if (meta.showTranslation !== undefined && typeof meta.showTranslation !== 'boolean') errors.push(`${dir}/deck.json: "showTranslation" must be true or false`)
  if (meta.defaultDirection !== undefined && !DIRECTIONS.includes(meta.defaultDirection)) errors.push(`${dir}/deck.json: unknown "defaultDirection"`)
  if (meta.minExamples !== undefined && !(Number.isInteger(meta.minExamples) && meta.minExamples > 0)) errors.push(`${dir}/deck.json: "minExamples" must be a positive whole number`)
  const sch = meta.schedule
  if (sch !== undefined) {
    const ok =
      sch.againMinutes > 0 &&
      Array.isArray(sch.days) && sch.days.length > 0 && sch.days.every((d) => d > 0) &&
      Number.isInteger(sch.masteredStep) && sch.masteredStep >= 1 && sch.masteredStep <= sch.days.length &&
      (sch.lapse === undefined || (Number.isInteger(sch.lapse.fromStep) && Number.isInteger(sch.lapse.back) && sch.lapse.back > 0))
    if (!ok) errors.push(`${dir}/deck.json: "schedule" needs againMinutes, days[], masteredStep (1..days.length), optional lapse { fromStep, back }`)
  }
  if (meta.highYield !== undefined && (typeof meta.highYield.label !== 'string' || !(meta.highYield.minWeight > 0))) {
    errors.push(`${dir}/deck.json: "highYield" must be { "label": "...", "minWeight": <number> }`)
  }
  const tagDefs = meta.tags ?? []
  for (const t of tagDefs) if (!t.id || !t.label || !t.group) errors.push(`${dir}/deck.json: each tag needs id, label and group`)
  const TAGS = meta.tags ? new Set(tagDefs.map((t) => t.id)) : DEFAULT_TAGS
  const fields = vocab ? [...CARD_FIELDS, ...VOCAB_FIELDS] : CARD_FIELDS
  const source = meta.source
  if (source && (typeof source.label !== 'string' || !source.label || !Number.isInteger(source.pages) || source.pages < 1)) {
    errors.push(`${dir}/deck.json: "source" must be { "label": "...", "pages": <number> }`)
  }

  const ids = new Map()
  const fronts = new Map()
  const chapters = new Set()
  const byTopic = {}
  const byTag = {}
  let total = 0
  let withWhy = 0
  for (const file of readdirSync(path).filter((f) => f.endsWith('.json') && f !== 'deck.json').sort()) {
    const at = `${dir}/${file}`
    let ch
    try {
      ch = JSON.parse(readFileSync(join(path, file), 'utf8'))
    } catch (e) {
      errors.push(`${at}: invalid JSON (${e.message})`)
      continue
    }
    if (!Number.isInteger(ch.chapter)) errors.push(`${at}: missing integer "chapter"`)
    else if (chapters.has(ch.chapter)) errors.push(`${at}: chapter ${ch.chapter} used twice`)
    chapters.add(ch.chapter)
    if (!ch.topic) errors.push(`${at}: missing "topic"`)
    if (!Array.isArray(ch.cards)) {
      errors.push(`${at}: "cards" must be an array`)
      continue
    }
    for (const [i, c] of ch.cards.entries()) {
      const where = `${at}#${i} (${c.id ?? 'no id'})`
      for (const k of ['id', 'front', 'back']) {
        if (typeof c[k] !== 'string' || !c[k].trim()) errors.push(`${where}: missing "${k}"`)
      }
      if (c.id && ids.has(c.id)) errors.push(`${where}: duplicate id, also in ${ids.get(c.id)}`)
      if (c.id) ids.set(c.id, file)
      // A word can appear twice in a vocabulary deck with different meanings; the definition tells them apart.
      const key = `${c.front ?? ''} ${vocab ? c.back : ''}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
      if (key && fronts.has(key)) errors.push(`${where}: same question as ${fronts.get(key)}`)
      fronts.set(key, c.id)
      if (vocab) {
        for (const k of ['definition', 'translation', 'ipa']) {
          if (c[k] !== undefined && (typeof c[k] !== 'string' || !c[k].trim())) errors.push(`${where}: "${k}" must be non-empty text`)
        }
        for (const k of ['notes', 'examples']) {
          if (c[k] !== undefined && (!Array.isArray(c[k]) || !c[k].every((x) => typeof x === 'string' && x.trim()))) errors.push(`${where}: "${k}" must be a list of texts`)
        }
        if (c.ipa && !/^\/.+\/$/.test(c.ipa)) errors.push(`${where}: "ipa" must be written between slashes`)
        if (meta.minExamples && (c.examples?.length ?? 0) < meta.minExamples) errors.push(`${where}: needs at least ${meta.minExamples} examples (has ${c.examples?.length ?? 0})`)
      }
      for (const t of c.tags ?? []) {
        if (!TAGS.has(t)) errors.push(`${where}: unknown tag "${t}"`)
        byTag[t] = (byTag[t] ?? 0) + 1
      }
      for (const k of Object.keys(c)) {
        if (!fields.includes(k)) errors.push(`${where}: unknown field "${k}"`)
      }
      if (c.why !== undefined && (typeof c.why !== 'string' || !c.why.trim())) errors.push(`${where}: "why" must be non-empty text`)
      if (c.why) withWhy++
      const page = source && sourcePage(c.src, source.label)
      if (page !== null && page !== undefined && (page < 1 || page > source.pages)) {
        errors.push(`${where}: "${c.src}" is past the last page of the ${source.label} (${source.pages})`)
      }
      if (c.priority !== undefined && c.priority !== 'low') errors.push(`${where}: priority must be "low" or absent`)
      if (c.priority === 'low') {
        byTag['(low priority)'] = (byTag['(low priority)'] ?? 0) + 1
      }
      const label = `${String(ch.chapter).padStart(2, '0')} ${ch.topic}`
      byTopic[label] = (byTopic[label] ?? 0) + 1
      total++
    }
  }
  for (const [n, w] of Object.entries(meta.weights ?? {})) {
    if (!chapters.has(Number(n))) errors.push(`${dir}/deck.json: weight for chapter ${n}, which has no file`)
    if (typeof w !== 'number' || !(w > 0)) errors.push(`${dir}/deck.json: weight for chapter ${n} must be a positive number`)
  }
  for (const g of meta.groups ?? []) {
    for (const n of g.chapters ?? []) if (!chapters.has(n)) errors.push(`${dir}/deck.json: group "${g.name}" lists chapter ${n}, which has no file`)
  }

  // Practice questions
  const practiceDir = join(path, 'practice')
  const qids = new Set()
  const qByTopic = {}
  let twoAnswers = 0
  if (existsSync(practiceDir)) {
    for (const file of readdirSync(practiceDir).filter((f) => f.endsWith('.json')).sort()) {
      let data
      try {
        data = JSON.parse(readFileSync(join(practiceDir, file), 'utf8'))
      } catch (e) {
        errors.push(`${dir}/practice/${file}: invalid JSON (${e.message})`)
        continue
      }
      for (const [i, q] of (data.questions ?? []).entries()) {
        const where = `${dir}/practice/${file} #${i + 1} (${q.id ?? 'no id'})`
        if (typeof q.id !== 'string' || !q.id) errors.push(`${where}: missing "id"`)
        else if (qids.has(q.id)) errors.push(`${where}: duplicate id`)
        qids.add(q.id)
        if (!chapters.has(q.chapter)) errors.push(`${where}: chapter ${q.chapter} has no chapter file`)
        if (typeof q.q !== 'string' || !q.q.trim()) errors.push(`${where}: missing "q"`)
        const opts = Array.isArray(q.options) ? q.options : []
        if (opts.length < 4 || opts.length > 5) errors.push(`${where}: needs 4 or 5 options`)
        opts.forEach((o, n) => {
          if (typeof o?.text !== 'string' || !o.text.trim() || typeof o?.why !== 'string' || !o.why.trim()) {
            errors.push(`${where}: option ${n + 1} needs "text" and "why"`)
          }
        })
        const ans = Array.isArray(q.answer) ? q.answer : []
        if (ans.length < 1 || ans.length > 2 || new Set(ans).size !== ans.length || !ans.every((a) => Number.isInteger(a) && a >= 0 && a < opts.length)) {
          errors.push(`${where}: "answer" must list 1 or 2 different option indexes`)
        }
        if (ans.length === 2) twoAnswers++
        for (const k of Object.keys(q)) {
          if (!['id', 'chapter', 'q', 'options', 'answer', 'src', 'cards'].includes(k)) errors.push(`${where}: unknown field "${k}"`)
        }
        for (const id of q.cards ?? []) if (!ids.has(id)) errors.push(`${where}: unknown card "${id}"`)
        const page = source && sourcePage(q.src, source.label)
        if (page !== null && page !== undefined && (page < 1 || page > source.pages)) errors.push(`${where}: "${q.src}" is past the last page`)
        qByTopic[q.chapter] = (qByTopic[q.chapter] ?? 0) + 1
      }
    }
  }

  console.log(`\n${meta.name ?? dir} (${dir})`)
  for (const [t, n] of Object.entries(byTopic).sort()) console.log(`  ${t.padEnd(28)} ${n}`)
  console.log('  Tags:', Object.entries(byTag).map(([t, n]) => `${t} ${n}`).join(' · ') || 'none')
  console.log(`  Cards: ${total} (${withWhy} with a "why")`)
  if (qids.size) {
    const perTopic = Object.entries(qByTopic).sort((a, b) => a[0] - b[0]).map(([c, n]) => `${c}:${n}`).join(' ')
    console.log(`  Practice questions: ${qids.size} (${twoAnswers} choose-two) · by chapter ${perTopic}`)
  }
  grand += total
}

console.log(`\nDecks: ${deckDirs.length} · Total cards: ${grand}`)
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`)
  for (const e of errors) console.error('  ' + e)
  process.exit(1)
}
console.log('OK')
