import { describe, expect, it } from 'vitest'
import { joinTakes, takeText } from './dictation'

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
