#!/usr/bin/env node
// Validates every deck file in src/data/cards and prints counts per topic and tag.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(import.meta.dirname, '..', 'src', 'data', 'cards')
const TAGS = new Set(['numbers', 'vs', 'changed'])
const errors = []
const ids = new Map()
const byTopic = {}
const byTag = {}
const fronts = new Map()
let total = 0

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  let deck
  try {
    deck = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  } catch (e) {
    errors.push(`${file}: invalid JSON (${e.message})`)
    continue
  }
  if (!Number.isInteger(deck.chapter)) errors.push(`${file}: missing integer "chapter"`)
  if (!deck.topic) errors.push(`${file}: missing "topic"`)
  if (!Array.isArray(deck.cards)) {
    errors.push(`${file}: "cards" must be an array`)
    continue
  }
  for (const [i, c] of deck.cards.entries()) {
    const where = `${file}#${i} (${c.id ?? 'no id'})`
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
      if (!['id', 'front', 'back', 'note', 'tags', 'src'].includes(k)) errors.push(`${where}: unknown field "${k}"`)
    }
    byTopic[`${String(deck.chapter).padStart(2, '0')} ${deck.topic}`] = (byTopic[`${String(deck.chapter).padStart(2, '0')} ${deck.topic}`] ?? 0) + 1
    total++
  }
}

console.log('Cards per topic:')
for (const [t, n] of Object.entries(byTopic).sort()) console.log(`  ${t.padEnd(28)} ${n}`)
console.log('Tags:', Object.entries(byTag).map(([t, n]) => `${t} ${n}`).join(' · ') || 'none')
console.log(`Total: ${total}`)
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`)
  for (const e of errors) console.error('  ' + e)
  process.exit(1)
}
console.log('OK')
