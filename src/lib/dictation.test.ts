import { describe, expect, it } from 'vitest'
import { hasTarget, joinTakes, pickAlternative, takeText, targetForms } from './dictation'

describe('takeText', () => {
  it('joins the pieces desktop Chrome sends', () => {
    expect(takeText(['I went', ' to the store', ' yesterday'])).toBe('I went to the store yesterday')
  })
  it("drops Android's repeats, where each result holds everything so far", () => {
    expect(takeText(['I went', 'I went to', 'I went to the store'])).toBe('I went to the store')
    expect(takeText(['I went to the store', 'I went to'])).toBe('I went to the store')
  })
  it('ignores empty results and punctuation differences', () => {
    expect(takeText(['', 'Hello', 'hello, there'])).toBe('hello, there')
  })
})

describe('joinTakes', () => {
  it('adds a new take after the earlier ones', () => {
    expect(joinTakes('I went to the store', 'and bought some milk')).toBe('I went to the store and bought some milk')
    expect(joinTakes('', 'hello')).toBe('hello')
    expect(joinTakes('hello', '')).toBe('hello')
  })
  it('does not repeat a take that starts over with the earlier text', () => {
    expect(joinTakes('I went', 'I went to the store')).toBe('I went to the store')
  })
})

describe('takeText with a different guess per result', () => {
  it("still drops Android's repeats when one word in three changed", () => {
    expect(takeText(['I want to map', 'I went to map out the trip'])).toBe('I went to map out the trip')
  })
  it('keeps short desktop pieces apart', () => {
    expect(takeText(['I went', 'I want'])).toBe('I went I want')
  })
})

describe('targetForms', () => {
  it('leaves out slots, optional parts, articles and one-letter words', () => {
    expect(targetForms('map out [something]')).toEqual([['map', 'out']])
    expect(targetForms('follow up (on [something])')).toEqual([['follow', 'up']])
    expect(targetForms('bas / basse')).toEqual([['bas'], ['basse']])
    expect(targetForms("l'abeille")).toEqual([['abeille']])
    expect(targetForms("as far as I'm concerned")).toEqual([['as', 'far', 'as', 'concerned']])
    expect(targetForms('célèbre')).toEqual([['celebre']])
  })
})

describe('hasTarget', () => {
  const has = (text: string, front: string) => hasTarget(text, targetForms(front))
  it('finds inflected forms', () => {
    expect(has('She mapped out the whole migration', 'map out [something]')).toBe(true)
    expect(has('He studied all night', 'study')).toBe(true)
    expect(has('Les abeilles sont célèbres', "l'abeille")).toBe(true)
    expect(has('Une ville très célèbre', 'célèbre')).toBe(true)
  })
  it('needs only the longer words of a long expression', () => {
    expect(has('We are on the same page', 'be on the same page')).toBe(true)
  })
  it('notices when the word is missing', () => {
    expect(has('She planned the whole migration', 'map out [something]')).toBe(false)
    expect(has('We need a plan', 'from scratch')).toBe(false)
  })
})

describe('pickAlternative', () => {
  const forms = targetForms('ubiquitous')
  it("keeps Chrome's first guess unless another has more of the word", () => {
    const a = { transcript: 'phones are everywhere', confidence: 0.9 }
    const b = { transcript: 'phones are ubiquitous', confidence: 0.4 }
    expect(pickAlternative([a, b], forms)).toEqual({ guess: b, swapped: true })
    expect(pickAlternative([b, a], forms)).toEqual({ guess: b, swapped: false })
    expect(pickAlternative([a], forms)).toEqual({ guess: a, swapped: false })
  })
})
