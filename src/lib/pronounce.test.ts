import { describe, expect, it } from 'vitest'
import { soundScores, spokenWord, weakSounds, type PronounceResult } from './pronounce'

const result: PronounceResult = {
  reference: 'the warm word',
  scores: { accuracy: 70, fluency: 90, completeness: 66, overall: 72 },
  transcript: 'the worm',
  words: [
    { word: 'the', accuracy: 50, phonemes: [{ ipa: 'ð', accuracy: 30, heard: 'd' }, { ipa: 'ə', accuracy: 90 }] },
    { word: 'warm', accuracy: 40, error: 'Mispronunciation', phonemes: [{ ipa: 'w', accuracy: 95 }, { ipa: 'ɔ', accuracy: 10, heard: 'ɝ' }, { ipa: 'ə', accuracy: 70 }] },
    { word: 'word', accuracy: 0, error: 'Omission', phonemes: [{ ipa: 'ɝ', accuracy: 0 }] },
  ],
}

describe('pronounce', () => {
  it('spokenWord matches the server rule', () => {
    expect(spokenWord('drop [somebody/something] off')).toBe('drop somebody off')
    expect(spokenWord('follow up (on [something])')).toBe('follow up')
    expect(spokenWord('show up / turn up')).toBe('show up')
  })

  it('averages each sound, leaving out words not said', () => {
    expect(soundScores(result)).toEqual({ ð: 30, ə: 80, w: 95, ɔ: 10 })
  })

  it('lists weak sounds, weakest first, with what was heard', () => {
    expect(weakSounds(result)).toEqual([
      { ipa: 'ɔ', accuracy: 10, heard: 'ɝ', words: ['warm'] },
      { ipa: 'ð', accuracy: 30, heard: 'd', words: ['the'] },
    ])
  })
})
