import { describe, expect, it } from 'vitest'
import { speakable } from './speech'

describe('speakable', () => {
  it('turns card headwords into what should be said', () => {
    expect(speakable('rely on [somebody/something]')).toBe('rely on somebody or something')
    expect(speakable('fed up (inf)')).toBe('fed up')
    expect(speakable("l'assiette (f)")).toBe("l'assiette")
    expect(speakable('beau / belle')).toBe('beau, belle')
    expect(speakable('follow up (on [something])')).toBe('follow up (on something)')
    expect(speakable('put [somebody] down (belittle)', true)).toBe('put somebody down')
    expect(speakable('(1) A quarrel: we had one.')).toBe('(1) A quarrel: we had one.')
  })
})
