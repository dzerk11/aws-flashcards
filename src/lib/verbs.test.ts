import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Card } from '@/types'
import { enChantPhrase, enInUse, frPhrase, verbsOf } from './verbs'
import { conjugateEn } from './conjugate/en'
import { conjugateFr } from './conjugate/fr'

const load = (d: string): Card[] =>
  readdirSync(`src/data/decks/${d}`)
    .filter((f) => f.endsWith('.json') && f !== 'deck.json')
    .flatMap((f) => JSON.parse(readFileSync(`src/data/decks/${d}/${f}`, 'utf8')).cards)

describe('the decks’ verbs', () => {
  it('finds every French verb card, and no nouns or adjectives', () => {
    const cards = load('french')
    const verbs = verbsOf(cards, 'fr-FR')
    const names = new Set(verbs.map((v) => v.name))
    // Every card of the "verbes essentiels" topic is a verb the app can conjugate, except "il y a".
    for (const c of cards.filter((c) => c.tags.includes('verbes-essentiels') && c.front !== 'il y a')) {
      expect(verbs.some((v) => v.cards.includes(c)), c.front).toBe(true)
    }
    for (const n of ['être', 'avoir', 'aller', 'se lever', "s'asseoir", 'se souvenir', 'falloir']) expect(names.has(n), n).toBe(true)
    for (const n of ['la mère', 'cher', 'dernier', 'hier', 'noir', 'entre', 'libre']) expect(names.has(n), n).toBe(false)
  })

  it('finds the head verb of every English verb and phrasal verb card', () => {
    const cards = load('english').filter((c) => c.tags.includes('verb') || c.tags.includes('phrasal-verb'))
    const verbs = verbsOf(cards, 'en-US')
    for (const c of cards) expect(verbs.some((v) => v.cards.includes(c)), c.front).toBe(true)
    expect(verbs.find((v) => v.name === 'come')!.cards.length).toBeGreaterThan(2)
  })
})

describe('what the voice says', () => {
  it('reads English forms as verbs, past forms as past', () => {
    expect(enChantPhrase(conjugateEn('read'))).toEqual([{ text: 'read', role: 'verb' }, { pause: true }, { text: 'read', role: 'past' }, { pause: true }, { text: 'read', role: 'past' }])
    expect(enInUse(conjugateEn('address'))[0].phrase).toEqual([{ text: 'she ' }, { text: 'addresses', role: 'verb' }])
  })

  it('gives Polly the sounds of "nous portions"', () => {
    const f = conjugateFr('porter')!.tenses.imparfait[3]
    expect(frPhrase(f)).toEqual([{ text: 'nous ' }, { text: 'portions', ipa: 'pɔʁ.tjɔ̃' }])
    expect(frPhrase(conjugateFr('parler')!.tenses.imparfait[3])).toEqual([{ text: 'nous parlions' }])
  })
})
