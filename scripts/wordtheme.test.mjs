import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONFIGS, cleanLine, cleanTranslation, cleanWord, convert, keepOwnCards, patternTags, slug, stateFor, stepForScore } from './wordtheme.mjs'

const DAY = 86_400_000
const NOW = Date.parse('2026-11-23T08:00:00Z')
const DAYS = [1, 3, 7, 14, 30, 90]
const line = (l, i) => (i === undefined ? { l } : { l, i })

const dict = {
  ltag: [{ id: 1, l: 'Core' }, { id: 2, l: 'Low' }],
  ltheme: [{ id: 9, l: 'old' }],
  atw: [{ t: 1, w: 10 }, { t: 2, w: 11 }, { t: 1, w: 12 }],
  listAssoWT: [{ t: 9, w: 10 }],
  lword: [
    {
      id: 10, uid: 'aaaaaaaa-1', m: 'fed up (inf)', t: 'Stufo (informale)', dc: '2026-09-17T00:00:00Z', tm: 37, dr: '2026-11-20T00:00:00Z',
      gcl: [
        { t: 1, lcw: [line('Trap: not "fed".', 2), line('Annoyed and bored.'), line('Also: sick of.', 1)] },
        { t: 4, lcw: [line('I am fed up.', 1), line('He got fed up.')] },
      ],
    },
    { id: 11, uid: 'bbbbbbbb-2', m: 'read off', t: 'Leggere ad alta voce (verbo frasale)', dc: '2026-09-17T00:00:00Z', gcl: [{ t: 1, lcw: [line('To read a list aloud.')] }, { t: 4, lcw: [] }] },
    { id: 12, uid: 'cccccccc-3', m: 'however', t: 'Tuttavia', dc: '2026-09-17T00:00:00Z', tm: -15, dr: '2026-11-01T00:00:00Z', gcl: [] },
  ],
}

test('English: chapters from the urgency tag, definition first, notes and examples in order, rule tags', () => {
  const { chapters, progress, stats } = convert(dict, 'english', { days: DAYS, now: NOW, extras: { 'en-cccccccc': { ipa: '/haʊˈɛvɚ/', tags: ['connector', 'h'] } } })
  assert.deepEqual(chapters.map((c) => [c.topic, c.cards.map((x) => x.id)]), [['Core', ['en-aaaaaaaa', 'en-cccccccc']], ['Low', ['en-bbbbbbbb']]])
  const fed = chapters[0].cards[0]
  assert.equal(fed.front, 'fed up') // "(inf)" became the informal tag
  assert.equal(fed.translation, 'Stufo') // "(informale)" dropped
  assert.equal(fed.back, 'Annoyed and bored.')
  assert.equal(fed.definition, 'Annoyed and bored.')
  assert.deepEqual(fed.notes, ['Also: sick of.', 'Trap: not "fed".'])
  assert.deepEqual(fed.examples, ['He got fed up.', 'I am fed up.'])
  assert.deepEqual(fed.tags, ['informal', 'false-friend'])
  assert.deepEqual(chapters[1].cards[0].tags, ['phrasal-verb'])
  // The extras pass picks the type tag, so rules don't add a second one.
  assert.deepEqual(chapters[0].cards[1], { id: 'en-cccccccc', front: 'however', back: 'Tuttavia', translation: 'Tuttavia', ipa: '/haʊˈɛvɚ/', tags: ['connector', 'h'] })
  assert.equal(progress.cards['en-bbbbbbbb'], undefined) // never studied: stays new
  assert.equal(stats.seen, 2)
})

test('French: chapters from level themes, WordTheme tags as topics, group 1 as notes', () => {
  const fr = {
    ltag: [{ id: 5, l: 'Vie quotidienne' }],
    ltheme: [{ id: 3, l: 'B1' }],
    atw: [{ t: 5, w: 1 }],
    listAssoWT: [{ t: 3, w: 1 }],
    lword: [{ id: 1, uid: 'dddddddd-4', m: 'lire', t: 'leggere', dc: '2026-09-09T00:00:00Z', gcl: [{ t: 1, lcw: [line("Participio 'lu'.")] }, { t: 4, lcw: [line('Je lis.')] }] }],
  }
  const { chapters, topicTags } = convert(fr, 'french', { days: DAYS, now: NOW })
  assert.deepEqual(chapters[0], {
    chapter: 2, topic: 'B1',
    cards: [{ id: 'fr-dddddddd', front: 'lire', back: 'leggere', translation: 'leggere', notes: ["Participio 'lu'."], examples: ['Je lis.'], tags: ['vie-quotidienne'] }],
  })
  assert.deepEqual(topicTags, ['Vie quotidienne'])
})

test('re-import keeps ipa and tags already in the deck', () => {
  const existing = { 'en-bbbbbbbb': { ipa: '/ˌrid ˈɔf/', tags: ['phrasal-verb', 'r'] } }
  const { chapters } = convert(dict, 'english', { days: DAYS, now: NOW, existing })
  assert.deepEqual(chapters[1].cards[0].tags, ['phrasal-verb', 'r'])
  assert.equal(chapters[1].cards[0].ipa, '/ˌrid ˈɔf/')
})

test('progress: score to step, future due dates kept, overdue ones spread, weak cards counted', () => {
  assert.deepEqual([44, 37, 30, 22, 15, 7, 1, 0, -7].map(stepForScore), [5, 4, 4, 2, 2, 1, 1, 0, 0])
  // tm 37 → step 4: due 14 days after the last review (still in the future).
  const fed = stateFor(dict.lword[0], 'en-aaaaaaaa', { days: DAYS, now: NOW })
  assert.equal(fed.step, 4)
  assert.equal(fed.dueAt, Date.parse('2026-11-20T00:00:00Z') + 14 * DAY)
  assert.equal(fed.right, 5)
  // tm -15 → weak, back within a day.
  const weak = stateFor(dict.lword[2], 'en-cccccccc', { days: DAYS, now: NOW })
  assert.deepEqual([weak.step, weak.right, weak.wrong], [0, 0, 2])
  assert.ok(weak.dueAt >= NOW && weak.dueAt <= NOW + DAY)
  // Reviewed but no score: seen, not weak.
  const seen = stateFor({ uid: 'x', dc: '2026-09-09T00:00:00Z', dr: '2026-11-03T00:00:00Z' }, 'fr-x', { days: DAYS, now: NOW })
  assert.deepEqual([seen.step, seen.seen, seen.wrong], [0, 1, 0])
  assert.equal(slug('Émotions et caractère'), 'emotions-et-caractere')
})

test('cleaning: labels become tags, genders a field, glosses and sense numbers go, phrase parts stay', () => {
  assert.deepEqual(cleanWord('fed up (inf)'), { word: 'fed up', tags: ['informal'], gender: undefined })
  assert.deepEqual(cleanWord('sorrow (literary)').tags, ['formal'])
  assert.equal(cleanWord('put off (postpone)').word, 'put off')
  assert.equal(cleanWord('follow up (on [something])').word, 'follow up (on [something])')
  assert.equal(cleanWord("hold (one's) ground").word, "hold (one's) ground")
  assert.deepEqual(cleanWord("l'assiette (f)"), { word: "l'assiette", tags: [], gender: 'f' })
  assert.equal(cleanWord('les gens (m pl)').gender, 'm pl')

  assert.equal(cleanTranslation('Leggere ad alta voce (verbo frasale)'), 'Leggere ad alta voce')
  assert.equal(cleanTranslation('Stufo (informale, americano)'), 'Stufo')
  assert.equal(cleanTranslation('Arcano (arcaico o letterario)'), 'Arcano')
  assert.equal(cleanTranslation('Esausto (aggettivo, connotazione positiva)'), 'Esausto (connotazione positiva)')
  assert.equal(cleanTranslation('X (aggettivo: richiede essere/diventare)'), 'X (richiede essere/diventare)')
  assert.equal(cleanTranslation('Balcone (di un edificio)'), 'Balcone (di un edificio)')

  assert.equal(cleanLine("(1) A quarrel: 'we had an argument'."), "A quarrel: 'we had an argument'.")
  assert.equal(cleanLine('2) Second sense.'), 'Second sense.')
  assert.equal(cleanLine('(Informal) Not a number.'), '(Informal) Not a number.')
})

test('patternTags finds -ing and to-do patterns in the word or its notes', () => {
  assert.deepEqual(patternTags('enjoy [doing something]'), ['ing-form'])
  assert.deepEqual(patternTags('decide to do [something]'), ['to-infinitive'])
  assert.deepEqual(patternTags('stop to do vs stop doing [something]'), ['ing-form', 'to-infinitive'])
  assert.deepEqual(patternTags('help [somebody] (to) do [something]'), ['to-infinitive'])
  assert.deepEqual(patternTags('look forward to', ['Pattern: look forward to + -ing.']), ['ing-form'])
  assert.deepEqual(patternTags('verb + [somebody] + [to do]', ['Pattern: VERB + somebody + TO DO.']), ['to-infinitive'])
  assert.deepEqual(patternTags('drop by', ['Pattern: drop by somewhere, drop by to do something.']), [])
  assert.deepEqual(patternTags('nod off'), [])
})

test('cleanWord keeps only the first line of a multi-line word', () => {
  assert.equal(cleanWord('preposition + [doing]\ngood AT solving · interested IN learning\nlook forward TO hearing').word, 'preposition + [doing]')
})

test('cards added by hand survive a re-import, in their chapter', () => {
  const chapters = [{ chapter: 1, topic: 'Core', cards: [{ id: 'en-aaaaaaaa' }] }]
  const old = [
    { chapter: 1, topic: 'Core', cards: [{ id: 'en-aaaaaaaa' }, { id: 'en-own-flaky' }] },
    { chapter: 7, topic: 'Gone', cards: [{ id: 'en-own-lost' }, { id: 'en-bbbbbbbb' }] },
  ]
  const lost = keepOwnCards(chapters, old, 'en-')
  assert.deepEqual(chapters[0].cards.map((c) => c.id), ['en-aaaaaaaa', 'en-own-flaky'])
  assert.deepEqual(lost.map((c) => c.id), ['en-own-lost'])
})

test('a word split by hand keeps its cards: the import writes only its progress', () => {
  const split = { ...CONFIGS.english, split: ['en-aaaaaaaa'] }
  const saved = CONFIGS.english
  CONFIGS.english = split
  try {
    const { chapters, progress } = convert(dict, 'english', { days: DAYS, now: NOW })
    assert.ok(!chapters.flatMap((c) => c.cards).some((c) => c.id === 'en-aaaaaaaa'))
    assert.ok(progress.cards['en-aaaaaaaa'])
    const old = [{ chapter: 1, topic: 'Core', cards: [{ id: 'en-aaaaaaaa', front: 'fed up' }, { id: 'en-own-sick-of', front: 'sick of' }] }]
    keepOwnCards(chapters, old, 'en-', split.split)
    assert.deepEqual(chapters[0].cards.map((c) => c.id), ['en-cccccccc', 'en-aaaaaaaa', 'en-own-sick-of'])
  } finally {
    CONFIGS.english = saved
  }
})

test('examples added in the chapter files top the export up to three', () => {
  const existing = { 'en-aaaaaaaa': { examples: ['I am fed up.', 'He got fed up.', 'We were fed up with it.', 'A fourth one.'] } }
  const { chapters } = convert(dict, 'english', { days: DAYS, now: NOW, existing })
  const card = chapters.flatMap((c) => c.cards).find((c) => c.id === 'en-aaaaaaaa')
  assert.deepEqual(card.examples, ['He got fed up.', 'I am fed up.', 'We were fed up with it.'])
})
