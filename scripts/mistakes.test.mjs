import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertMistakes, englishOf, HIGH, MEDIUM, toCard, toCards } from './mistakes.mjs'

const corr = {
  id: 'corr-008', kind: 'correction', front: 'I suggest to set a timeout.', back: 'I suggest setting a timeout.',
  rule: 'suggest + -ing (or: suggest that we set)', italian: 'Suggerisco di impostare un timeout.',
  examples: ['I suggest adding a retry.'], tags: ['topic:verb-patterns', 'source:claude', 'priority:high'],
}
const pat = {
  id: 'pat-002', kind: 'pattern', front: 'I suggest ___ (set) a timeout', back: 'I suggest setting a timeout',
  rule: 'suggest + -ing', italian: 'suggerisco di impostare un timeout', examples: ['I suggest waiting until Monday.'],
  tags: ['topic:verb-patterns', 'priority:medium'],
}
const ff = {
  id: 'ff-001', kind: 'false_friend', front: 'permessi (on files, users)', back: 'permissions',
  rule: 'a permit is an official document, e.g. a work permit', italian: 'permessi',
  examples: ['Check the folder permissions.'], tags: ['topic:false-friends', 'priority:high'],
}
const rare = {
  id: 'ff-016', kind: 'false_friend', front: 'macchina da scrivere', back: 'typewriter', rule: 'a writing machine is not a thing',
  italian: 'macchina da scrivere', examples: ['My grandfather had a typewriter.'], tags: ['topic:false-friends', 'priority:high'],
}
const calq = {
  id: 'calq-007', kind: 'calque', front: 'tenere in conto', back: 'take into account', rule: "not 'take in account'",
  italian: 'tenere in conto', examples: ['Take the delay into account.'], tags: ['topic:calques', 'priority:high'],
}
const choice = {
  id: 'mc-025', kind: 'choice', front: 'Check that ___ service works. (all of them)', options: ['any', 'every', 'whatever', 'some'],
  answer: 'every', why: 'every = each one of them', tags: ['topic:confusables', 'priority:medium'],
}
const spelling = {
  id: 'mc-047', kind: 'choice', front: "Spelling of 'trasferito':", options: ['transfered', 'transferred', 'trasferred'],
  answer: 'transferred', why: 'Stress on the last syllable doubles the r', tags: ['topic:spelling', 'priority:medium'],
}

const chapters = () => [
  { chapter: 1, topic: 'Core', cards: [{ id: 'en-1', front: 'perhaps', back: 'Maybe.', translation: 'Forse', tags: ['adverb'] }] },
  { chapter: 2, topic: 'High', cards: [] },
  {
    chapter: 3, topic: 'Medium',
    cards: [{ id: 'en-6efa1ff0', front: 'take [something] into account', back: 'To consider.', notes: ['Neighbours: factor in.'], examples: ['Take his age into account.'], tags: ['phrasal-verb'] }],
  },
]
const file = (cards) => ({ deck: 'English: my mistakes', version: 2, cards })

test('each kind becomes "Italian → the right English"', () => {
  assert.deepEqual(toCard(corr), {
    id: 'en-own-corr-008', front: 'I suggest setting a timeout.', back: 'Suggerisco di impostare un timeout.',
    translation: 'Suggerisco di impostare un timeout.',
    notes: ['suggest + -ing (or: suggest that we set)', '✗ I suggest to set a timeout.'],
    examples: ['I suggest adding a retry.'], tags: ['my-mistakes', 'verb-patterns'],
  })
  assert.equal(toCard(pat).front, 'I suggest setting a timeout')
  assert.deepEqual(toCard(pat).notes, ['suggest + -ing'])
  const f = toCard(ff)
  assert.equal(f.front, 'permissions')
  assert.equal(f.translation, 'permessi (on files, users)')
  assert.deepEqual(f.tags, ['my-mistakes', 'false-friend'])
  assert.deepEqual(toCard(calq).tags, ['my-mistakes', 'calque'])
})

test('choice cards: the filled sentence, the gapped one and its options as the cue', () => {
  assert.equal(englishOf(choice), 'Check that every service works.')
  const c = toCard(choice)
  assert.equal(c.definition, 'Check that ___ service works. (all of them) — any / every / whatever / some')
  assert.equal(c.back, c.definition)
  assert.equal(c.translation, undefined)
  const s = toCard(spelling)
  assert.equal(s.front, 'transferred')
  assert.equal(s.translation, 'trasferito')
  assert.deepEqual(s.notes, ['Stress on the last syllable doubles the r', '✗ transfered, trasferred'])
  assert.throws(() => toCard({ ...choice, answer: 'each' }), /isn't one of the options/)
})

test('levels: High by default whatever the priority, rare words Medium, nothing in Core', () => {
  const { chapters: out, report } = convertMistakes(file([corr, ff, rare, choice]), chapters())
  const ids = (n) => out.find((c) => c.chapter === n).cards.map((c) => c.id)
  assert.deepEqual(ids(1), ['en-1'])
  assert.deepEqual(ids(HIGH), ['en-own-corr-008', 'en-own-ff-001', 'en-own-mc-025'])
  assert.deepEqual(ids(MEDIUM), ['en-6efa1ff0', 'en-own-ff-016'])
  assert.deepEqual(report.added, { [HIGH]: 3, [MEDIUM]: 1 })
})

test('a repeated card is folded in: tags, a new rule, its sentence and examples', () => {
  const { chapters: out, report } = convertMistakes(file([corr, pat]), chapters())
  const high = out.find((c) => c.chapter === HIGH).cards
  assert.equal(high.length, 1)
  // "suggest + -ing" is already in the rule; the same sentence isn't added as an example.
  assert.deepEqual(high[0].notes, ['suggest + -ing (or: suggest that we set)', '✗ I suggest to set a timeout.'])
  assert.deepEqual(high[0].examples, ['I suggest adding a retry.', 'I suggest waiting until Monday.'])
  assert.deepEqual(report.merged, ['pat-002 → corr-008'])
})

test('a mistake the deck has is folded into that card, which moves up to High', () => {
  const { chapters: out, report } = convertMistakes(file([calq]), chapters())
  assert.equal(out.find((c) => c.chapter === MEDIUM).cards.length, 0)
  const [card] = out.find((c) => c.chapter === HIGH).cards
  assert.equal(card.id, 'en-6efa1ff0')
  assert.deepEqual(card.notes, ['Neighbours: factor in.', "not 'take in account'"])
  assert.deepEqual(card.examples, ['Take his age into account.', 'Take the delay into account.'])
  assert.deepEqual(card.tags, ['phrasal-verb', 'my-mistakes', 'calque'])
  assert.equal(report.total, 0)
})

test('running it again changes nothing, and a newer file replaces the cards by id', () => {
  const once = convertMistakes(file([corr, pat, ff, rare, calq, choice, spelling]), chapters()).chapters
  const twice = convertMistakes(file([corr, pat, ff, rare, calq, choice, spelling]), once).chapters
  assert.deepEqual(twice, once)
  // v3 drops ff-001 and corr-008: pat-002 is no longer folded and comes back on its own.
  const next = convertMistakes(file([pat, rare, calq, choice, spelling]), once).chapters
  const all = next.flatMap((c) => c.cards.map((x) => x.id))
  assert.ok(!all.includes('en-own-ff-001') && !all.includes('en-own-corr-008'))
  assert.ok(all.includes('en-own-pat-002'))
  assert.equal(all.filter((id) => id === 'en-6efa1ff0').length, 1)
})

test('refuses cards that still repeat each other or the deck', () => {
  const twin = { ...corr, id: 'corr-099', front: 'I suggest to set timeouts.' }
  assert.throws(() => convertMistakes(file([corr, twin]), chapters()), /teach the same sentence/)
  const perhaps = { ...ff, id: 'ff-099', back: 'perhaps' }
  assert.throws(() => convertMistakes(file([perhaps]), chapters()), /already in the deck as en-1/)
  assert.throws(() => convertMistakes(file([{ ...ff, kind: 'idiom' }]), chapters()), /unknown kind/)
  assert.throws(() => convertMistakes(file([{ ...ff, tags: ['topic:phonetics'] }]), chapters()), /unknown topic/)
})

test('a card joining two meanings becomes one card each, with their own notes', () => {
  const ff033 = {
    id: 'ff-033', kind: 'false_friend', front: 'difficilmente', back: 'rarely / is unlikely to', rule: 'hardly = quasi per niente',
    italian: 'difficilmente', examples: ['The broker rarely fails.'], tags: ['topic:false-friends', 'priority:medium'],
  }
  const mc036 = {
    id: 'mc-036', kind: 'choice', front: 'The broker is ___ to fail. (difficilmente)', options: ['hardly', 'unlikely'],
    answer: 'unlikely', why: 'say unlikely or rarely', tags: ['topic:false-friends', 'priority:medium'],
  }
  const pieces = toCards(ff033)
  assert.deepEqual(pieces.map((p) => [p.key, p.card.front, p.card.translation]), [
    ['ff-033', 'rarely', 'difficilmente (= di rado)'],
    ['ff-033-2', 'is unlikely to', 'difficilmente (= è improbabile)'],
  ])
  assert.equal(pieces[1].card.examples, undefined)
  const { chapters: out } = convertMistakes(file([ff033, mc036]), chapters())
  const [rarely, unlikely] = out.find((c) => c.chapter === HIGH).cards
  assert.deepEqual(rarely.notes, ['hardly = quasi per niente'])
  assert.deepEqual(unlikely.notes, ['hardly = quasi per niente', 'say unlikely or rarely'])
  assert.deepEqual(unlikely.examples, ['The broker is unlikely to fail.'])
  assert.deepEqual(Object.keys(unlikely), ['id', 'front', 'back', 'translation', 'notes', 'examples', 'tags'])
})

test('a piece the deck already has is folded into that card', () => {
  const ff013 = {
    id: 'ff-013', kind: 'false_friend', front: 'provvedere a', back: 'take care of / make up for', rule: 'provide for means support a family',
    italian: 'provvedere a', examples: ["I'll take care of the backups."], tags: ['topic:false-friends', 'priority:medium'],
  }
  const deck = chapters()
  deck[0].cards.push({ id: 'en-own-make-up-for', front: 'make up for [something]', back: 'To compensate.', tags: [] })
  const { chapters: out } = convertMistakes(file([ff013]), deck)
  const made = out.find((c) => c.chapter === 1).cards.find((c) => c.id === 'en-own-make-up-for')
  assert.deepEqual(made.notes, ['provide for means support a family'])
  assert.equal(made.examples, undefined)
  assert.deepEqual(out.find((c) => c.chapter === HIGH).cards.map((c) => c.front), ['take care of'])
})

test('examples written for the deck top the cards up, without repeats', () => {
  const extra = { 'ff-001': ['Check the folder permissions.', 'Ask the admin for permissions.', 'Who changed the permissions?'], 'ff-999': ['Gone.'] }
  const { chapters: out, report } = convertMistakes(file([ff]), chapters(), extra)
  const [card] = out.find((c) => c.chapter === HIGH).cards
  assert.deepEqual(card.examples, ['Check the folder permissions.', 'Ask the admin for permissions.', 'Who changed the permissions?'])
  assert.deepEqual(report.unusedExamples, ['ff-999'])
})
