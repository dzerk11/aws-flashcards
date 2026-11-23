import { describe, expect, it } from 'vitest'
import { plainWord, wordParts } from './headword'

const kinds = (t: string) => wordParts(t).map((p) => `${p.kind}:${p.text}`)

describe('wordParts', () => {
  it('splits the slots out of a phrase', () => {
    expect(kinds('catch [somebody] off guard')).toEqual(['text:catch ', 'slot:somebody', 'text: off guard'])
  })
  it('keeps slots inside parentheses and alternatives', () => {
    expect(kinds('follow up (on [something])')).toEqual(['text:follow up (on ', 'slot:something', 'text:)'])
    expect(kinds('put up with [somebody/something]')[1]).toBe('slot:somebody/something')
  })
  it('marks -ing and to-do forms, in slots and in the phrase', () => {
    expect(kinds('enjoy [doing something]')).toEqual(['text:enjoy ', 'ing:doing something'])
    expect(kinds('love / hate [doing] or [to do something]')).toEqual(['text:love / hate ', 'ing:doing', 'text: or ', 'to:to do something'])
    expect(kinds('stop to do vs stop doing [something]')).toEqual(['text:stop ', 'to:to do', 'text: vs stop ', 'ing:doing', 'text: ', 'slot:something'])
    expect(kinds('help [somebody] (to) do [something]')).toEqual(['text:help ', 'slot:somebody', 'text: ', 'to:(to) do', 'text: ', 'slot:something'])
  })
  it('leaves a plain word alone', () => {
    expect(kinds('nod off')).toEqual(['text:nod off'])
    expect(kinds('to-do list')).toEqual(['text:to-do list'])
  })
})

describe('plainWord', () => {
  it('drops the brackets', () => {
    expect(plainWord('put [something] off')).toBe('put something off')
  })
})
