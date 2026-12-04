#!/usr/bin/env node
// Loads "English: my mistakes" into the English deck (see scripts/mistakes.mjs for the mapping).
//
//   node scripts/import-mistakes.mjs <english-mistakes-cards.json>
//
// Rewrites only the English chapter files that change. Safe to run again, for a new version of the
// file too: the cards it added before are replaced by id, so their progress stays. Run it again after
// a WordTheme re-import, which resets the notes and levels of the cards the mistakes were folded into.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { convertMistakes, TAG_DEFS } from './mistakes.mjs'

const file = process.argv[2]
if (!file) {
  console.error('Usage: node scripts/import-mistakes.mjs <english-mistakes-cards.json>')
  process.exit(1)
}

const deckDir = join(import.meta.dirname, '..', 'src', 'data', 'decks', 'english')
const meta = JSON.parse(readFileSync(join(deckDir, 'deck.json'), 'utf8'))
const known = new Set((meta.tags ?? []).map((t) => t.id))
const missing = TAG_DEFS.filter((t) => !known.has(t.id))
if (missing.length) {
  console.error(`Add these tags to english/deck.json first:\n${missing.map((t) => `  ${JSON.stringify(t)}`).join(',\n')}`)
  process.exit(1)
}

const dataset = JSON.parse(readFileSync(file, 'utf8'))
const files = readdirSync(deckDir).filter((f) => f.endsWith('.json') && f !== 'deck.json').sort()
const chapters = files.map((f) => ({ file: f, ...JSON.parse(readFileSync(join(deckDir, f), 'utf8')) }))

// Examples written for the deck, so every card has three (the file has one at most).
const extraExamples = JSON.parse(readFileSync(join(import.meta.dirname, 'mistakes-examples.json'), 'utf8'))
const { chapters: next, report } = convertMistakes(dataset, chapters, extraExamples)

// Same layout as scripts/import-wordtheme.mjs: one card per line keeps diffs readable.
const render = (ch) =>
  `{\n  "chapter": ${ch.chapter},\n  "topic": ${JSON.stringify(ch.topic)},\n  "cards": [\n${ch.cards.map((c) => `    ${JSON.stringify(c)}`).join(',\n')}\n  ]\n}\n`
for (const ch of next) {
  const path = join(deckDir, ch.file)
  const body = render(ch)
  if (body === readFileSync(path, 'utf8')) continue
  writeFileSync(path, body)
  console.log(`  wrote ${ch.file}: ${ch.cards.length} cards`)
}

const name = (n) => next.find((c) => c.chapter === Number(n))?.topic
console.log(`\n${dataset.deck} v${dataset.version}: ${dataset.cards.length} cards in the file`)
console.log(`  New cards: ${report.total} (${Object.entries(report.added).map(([n, k]) => `${name(n)} ${k}`).join(', ')})`)
console.log(`  Folded into another mistake (${report.merged.length}): ${report.merged.join(', ')}`)
console.log(`  Folded into a card the deck has (${report.integrated.length}):\n    ${report.integrated.join('\n    ')}`)
if (report.moved.length) console.log(`  Moved up: ${report.moved.join('; ')}`)
if (report.unusedExamples.length) console.warn(`  Examples for cards that aren't there any more (mistakes-examples.json): ${report.unusedExamples.join(', ')}`)
const few = next.flatMap((c) => c.cards).filter((c) => c.tags?.includes('my-mistakes') && (c.examples?.length ?? 0) < 3)
if (few.length) console.warn(`  Under 3 examples: ${few.map((c) => c.id).join(', ')}`)
console.log('\nNext: npm run deck:check')
