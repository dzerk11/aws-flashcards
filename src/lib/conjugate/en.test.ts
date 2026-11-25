import { describe, expect, it } from 'vitest'
import { conjugateEn, headVerbs } from './en'

describe('conjugateEn', () => {
  it('regular verbs: spelling of -s, -ed, -ing', () => {
    expect(conjugateEn('address')).toMatchObject({ third: 'addresses', past: ['addressed'], ing: 'addressing', irregular: false, ed: 't', s: 'ɪz' })
    expect(conjugateEn('imply')).toMatchObject({ third: 'implies', past: ['implied'] })
    expect(conjugateEn('nag')).toMatchObject({ past: ['nagged'], ing: 'nagging' })
    expect(conjugateEn('admit')).toMatchObject({ past: ['admitted'], ed: 'ɪd' })
    expect(conjugateEn('offer')).toMatchObject({ past: ['offered'], ing: 'offering' })
    expect(conjugateEn('marshal').past).toEqual(['marshaled'])
    expect(conjugateEn('practice')).toMatchObject({ past: ['practiced'], ing: 'practicing', ed: 't' })
    expect(conjugateEn('lie').ing).toBe('lying')
    expect(conjugateEn('agree').ing).toBe('agreeing')
  })

  it('how the endings sound', () => {
    expect(conjugateEn('ask')).toMatchObject({ ed: 't', s: 's' })
    expect(conjugateEn('praise')).toMatchObject({ ed: 'd', s: 'ɪz' })
    expect(conjugateEn('decide')).toMatchObject({ ed: 'ɪd', s: 'z' })
    expect(conjugateEn('nudge')).toMatchObject({ ed: 'd', s: 'ɪz' })
  })

  it('irregular verbs, American forms first', () => {
    expect(conjugateEn('get')).toMatchObject({ past: ['got'], participle: ['gotten', 'got'], irregular: true, ed: undefined })
    expect(conjugateEn('begin').ing).toBe('beginning')
    expect(conjugateEn('be')).toMatchObject({ third: 'is', past: ['was', 'were'], participle: ['been'], ing: 'being' })
    expect(conjugateEn('wind')).toMatchObject({ past: ['wound'] })
    expect(conjugateEn('read')).toMatchObject({ past: ['read'], participle: ['read'] })
    expect(conjugateEn('overthink')).toMatchObject({ past: ['overthought'], irregular: true })
    expect(conjugateEn('spoon-feed')).toMatchObject({ third: 'spoon-feeds', past: ['spoon-fed'], ing: 'spoon-feeding', irregular: true })
  })

  it('head verbs of a card', () => {
    expect(headVerbs('come up with [something]')).toEqual(['come'])
    expect(headVerbs('suggest / recommend [doing something]')).toEqual(['suggest', 'recommend'])
    expect(headVerbs('not add up')).toEqual(['add'])
    expect(headVerbs('drive [something] up / down')).toEqual(['drive'])
    expect(headVerbs('show up / turn up')).toEqual(['show', 'turn'])
    expect(headVerbs('spoon-feed [somebody]')).toEqual(['spoon-feed'])
  })
})
