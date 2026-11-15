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
const TAGS = new Set(['numbers', 'vs', 'changed'])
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
      const key = (c.front ?? '').toLowerCase().replace(/\W+/g, ' ').trim()
      if (key && fronts.has(key)) errors.push(`${where}: same question as ${fronts.get(key)}`)
      fronts.set(key, c.id)
      for (const t of c.tags ?? []) {
        if (!TAGS.has(t)) errors.push(`${where}: unknown tag "${t}"`)
        byTag[t] = (byTag[t] ?? 0) + 1
      }
      for (const k of Object.keys(c)) {
        if (!['id', 'front', 'back', 'why', 'note', 'tags', 'src', 'priority'].includes(k)) errors.push(`${where}: unknown field "${k}"`)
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
