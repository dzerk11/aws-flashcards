#!/usr/bin/env node
// Imports a WordTheme export (.wt) into a vocabulary deck.
//
//   node scripts/import-wordtheme.mjs <file.wt> --deck english|french [--extras extras.json] [--out imports/]
//
// Writes the deck's chapter files (src/data/decks/<deck>/NN-*.json; deck.json is kept as it is) and
// imports/<deck>-progress.json, which you load once with Stats → Import while that deck is selected.
// --extras is { "<card id>": { "ipa": "/…/", "tags": [...] } }, e.g. pronunciations and topic tags made
// in a separate pass. On a re-import, the ipa and tags already in the chapter files are kept, and so are
// cards added by hand (id "<prefix>own-…", e.g. "en-own-flaky"), which aren't in WordTheme.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONFIGS, convert, keepOwnCards, slug } from './wordtheme.mjs'

const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const file = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'))
const deckId = opt('deck')
if (!file || !deckId || !CONFIGS[deckId]) {
  console.error(`Usage: node scripts/import-wordtheme.mjs <file.wt> --deck ${Object.keys(CONFIGS).join('|')} [--extras file.json] [--out dir]`)
  process.exit(1)
}

const root = join(import.meta.dirname, '..')
const deckDir = join(root, 'src', 'data', 'decks', deckId)
const meta = JSON.parse(readFileSync(join(deckDir, 'deck.json'), 'utf8'))
if (!meta.schedule?.days) throw new Error(`${deckId}/deck.json needs a "schedule" with "days"`)

// A .wt file is a zip holding one dictionary.txt (JSON).
const dict = JSON.parse(execFileSync('unzip', ['-p', file, 'dictionary.txt'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8'))
const extras = opt('extras') ? JSON.parse(readFileSync(opt('extras'), 'utf8')) : {}

const chapterFiles = readdirSync(deckDir).filter((f) => f.endsWith('.json') && f !== 'deck.json')
const oldChapters = chapterFiles.map((f) => JSON.parse(readFileSync(join(deckDir, f), 'utf8')))
const existing = {}
for (const ch of oldChapters) for (const c of ch.cards) existing[c.id] = c

const { chapters, progress, topicTags, stats } = convert(dict, deckId, { days: meta.schedule.days, now: Date.now(), extras, existing })
// Cards added by hand ("en-own-…") aren't in the export: keep them.
const lost = keepOwnCards(chapters, oldChapters, CONFIGS[deckId].prefix, CONFIGS[deckId].split)
if (lost.length) throw new Error(`No chapter left for these hand-added cards: ${lost.map((c) => c.id).join(', ')}`)

for (const f of chapterFiles) unlinkSync(join(deckDir, f))
for (const ch of chapters) {
  const name = `${String(ch.chapter).padStart(2, '0')}-${slug(ch.topic)}.json`
  // One card per line keeps diffs readable.
  const body = `{\n  "chapter": ${ch.chapter},\n  "topic": ${JSON.stringify(ch.topic)},\n  "cards": [\n${ch.cards.map((c) => `    ${JSON.stringify(c)}`).join(',\n')}\n  ]\n}\n`
  writeFileSync(join(deckDir, name), body)
  console.log(`  ${name}: ${ch.cards.length} cards`)
}

const known = new Set((meta.tags ?? []).map((t) => t.id))
const missing = topicTags.filter((t) => !known.has(slug(t)))
if (missing.length) console.warn(`Add these tags to ${deckId}/deck.json:\n${missing.map((t) => `  { "id": "${slug(t)}", "label": "${t}", "group": "Topic" }`).join(',\n')}`)

const outDir = opt('out') ?? join(root, 'imports')
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })
const out = join(outDir, `${deckId}-progress.json`)
writeFileSync(out, JSON.stringify(progress, null, 2))
console.log(
  `${stats.words} words · ${stats.seen} with progress (${stats.mastered} at 2 weeks or more, ${stats.weak} weak)` +
    `${stats.skipped.length ? ` · skipped ${stats.skipped.length}: ${stats.skipped.join('; ')}` : ''}\nProgress: ${out}`,
)
