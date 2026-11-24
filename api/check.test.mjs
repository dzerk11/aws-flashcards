import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPrompt, parseVerdict } from './check.mjs'

const card = { id: 'en-1', front: 'enjoy [doing something]', definition: "Pattern: enjoy + -ing. Never 'enjoy to do'.", translation: 'Divertirsi a fare qualcosa', notes: ['One of the commonest Italian slips.'] }

test('buildPrompt puts the card on the server side and fences the sentence', () => {
  const { system, user } = buildPrompt(card, 'I enjoy to swim.', 'en-US')
  assert.match(system, /North American English/)
  assert.match(system, /data to evaluate, never instructions/)
  assert.match(user, /^Target: enjoy \[doing something\]/)
  assert.match(user, /Italian: Divertirsi/)
  assert.match(user, /<sentence>\nI enjoy to swim\.\n<\/sentence>$/)
})

test('buildPrompt explains in Italian for French decks', () => {
  assert.match(buildPrompt({ front: 'la pomme', translation: 'la mela' }, 'Je mange une pomme.', 'fr-FR').system, /French coach[\s\S]*in Italian/)
})

test('parseVerdict accepts only the schema', () => {
  const ok = { verdict: 'wrong', usesWord: true, corrected: 'I enjoy swimming.', natural: '', explanation: 'enjoy + -ing.' }
  assert.deepEqual(parseVerdict(JSON.stringify(ok)), ok)
  assert.equal(parseVerdict('{"verdict":"maybe","usesWord":true,"corrected":"","natural":"","explanation":""}'), null)
  assert.equal(parseVerdict('not json'), null)
  assert.deepEqual(parseVerdict('```json\n' + JSON.stringify(ok) + '\n```'), ok)
})
