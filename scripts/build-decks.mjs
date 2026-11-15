#!/usr/bin/env node
// Bundles src/data/decks into one JSON array ([{ meta, chapters }]) for the API Lambda.
// Usage: node scripts/build-decks.mjs <output file>
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const out = process.argv[2]
if (!out) {
  console.error('Usage: node scripts/build-decks.mjs <output file>')
  process.exit(1)
}
const root = join(import.meta.dirname, '..', 'src', 'data', 'decks')
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))

const bundles = readdirSync(root)
  .filter((d) => statSync(join(root, d)).isDirectory())
  .sort()
  .map((d) => ({
    meta: read(join(root, d, 'deck.json')),
    chapters: readdirSync(join(root, d))
      .filter((f) => f.endsWith('.json') && f !== 'deck.json')
      .sort()
      .map((f) => read(join(root, d, f))),
    practice: existsSync(join(root, d, 'practice'))
      ? readdirSync(join(root, d, 'practice'))
          .filter((f) => f.endsWith('.json'))
          .sort()
          .map((f) => read(join(root, d, 'practice', f)))
      : [],
  }))

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(bundles))
const count = (f) => bundles.reduce((n, b) => n + f(b), 0)
console.log(
  `Wrote ${bundles.length} deck(s), ${count((b) => b.chapters.reduce((m, c) => m + c.cards.length, 0))} cards, ` +
    `${count((b) => b.practice.reduce((m, p) => m + p.questions.length, 0))} practice questions to ${out}`,
)
