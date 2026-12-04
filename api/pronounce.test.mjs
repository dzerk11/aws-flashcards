import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_SECONDS, PronounceError, SUBSTITUTED, assessmentHeader, checkWav, parseAssessment, referenceText, spokenWord, toIpa } from './pronounce.mjs'

/** A WAV header like the recorder's, followed by `seconds` of silence. */
function wav(seconds, { rate = 16000, channels = 1, bits = 16 } = {}) {
  const data = Math.round(seconds * rate * channels * (bits / 8))
  const b = Buffer.alloc(44 + data)
  b.write('RIFF', 0, 'ascii')
  b.writeUInt32LE(36 + data, 4)
  b.write('WAVE', 8, 'ascii')
  b.write('fmt ', 12, 'ascii')
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(channels, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * channels * (bits / 8), 28)
  b.writeUInt16LE(channels * (bits / 8), 32)
  b.writeUInt16LE(bits, 34)
  b.write('data', 36, 'ascii')
  b.writeUInt32LE(data, 40)
  return b
}

test('checkWav accepts the recorder format and its length limit', () => {
  assert.equal(checkWav(wav(2)), 2)
  assert.equal(checkWav(wav(MAX_SECONDS)), MAX_SECONDS)
  assert.throws(() => checkWav(wav(MAX_SECONDS + 1)), (e) => e instanceof PronounceError && e.status === 413)
  assert.throws(() => checkWav(wav(0.05)), /too short/)
  assert.throws(() => checkWav(wav(2, { rate: 44100 })), /16 kHz mono/)
  assert.throws(() => checkWav(wav(2, { channels: 2 })), /16 kHz mono/)
  assert.throws(() => checkWav(Buffer.alloc(9000)), /16 kHz mono/)
})

test('spokenWord reads a headword aloud', () => {
  assert.equal(spokenWord('perhaps'), 'perhaps')
  assert.equal(spokenWord('put [something] off'), 'put something off')
  assert.equal(spokenWord('drop [somebody/something] off'), 'drop somebody off')
  assert.equal(spokenWord('follow up (on [something])'), 'follow up')
  assert.equal(spokenWord('show up / turn up'), 'show up')
  assert.equal(spokenWord('try to do vs try doing [something]'), 'try to do')
})

test('referenceText comes from the card when there is one', () => {
  const card = { front: 'whose', examples: ['Whose keys are these?'] }
  assert.equal(referenceText(card, { text: 'ignored' }), 'whose')
  assert.equal(referenceText(card, { example: 0 }), 'Whose keys are these?')
  assert.throws(() => referenceText(card, { example: 3 }), /Unknown example/)
  assert.equal(referenceText(undefined, { text: '  The worm\n wants a warm word. ' }), 'The worm wants a warm word.')
  assert.throws(() => referenceText(undefined, { text: '' }), /up to 400/)
  assert.throws(() => referenceText(undefined, { text: 'x'.repeat(401) }), /up to 400/)
})

test('assessmentHeader is base64 JSON with phoneme granularity and the reference', () => {
  const p = JSON.parse(Buffer.from(assessmentHeader('warm "word"'), 'base64').toString('utf8'))
  assert.equal(p.ReferenceText, 'warm "word"')
  assert.equal(p.Granularity, 'Phoneme')
  assert.equal(p.GradingSystem, 'HundredMark')
  assert.equal(p.EnableMiscue, 'True')
  assert.equal(p.PhonemeAlphabet, 'IPA')
  assert.equal(p.EnableProsodyAssessment, undefined)
})

test('toIpa maps Azure SAPI names and keeps IPA', () => {
  assert.equal(toIpa('th'), 'θ')
  assert.equal(toIpa('dh'), 'ð')
  assert.equal(toIpa('ae'), 'æ')
  assert.equal(toIpa('ɔ'), 'ɔ')
  assert.equal(toIpa('iː'), 'i')
  assert.equal(toIpa('r'), 'ɹ')
})

// The wrapped shape (how-to page): scores under PronunciationAssessment.
const wrapped = {
  RecognitionStatus: 'Success',
  DisplayText: 'The worm.',
  NBest: [
    {
      Display: 'The worm.',
      PronunciationAssessment: { AccuracyScore: 71.4, FluencyScore: 90, CompletenessScore: 100, PronScore: 78.2 },
      Words: [
        {
          Word: 'warm',
          PronunciationAssessment: { AccuracyScore: 42, ErrorType: 'Mispronunciation' },
          Phonemes: [
            { Phoneme: 'w', PronunciationAssessment: { AccuracyScore: 98, NBestPhonemes: [{ Phoneme: 'w', Score: 98 }] } },
            { Phoneme: 'ɔ', PronunciationAssessment: { AccuracyScore: 12, NBestPhonemes: [{ Phoneme: 'ɝ', Score: 80 }, { Phoneme: 'ɔ', Score: 12 }] } },
            { Phoneme: 'ɹ', PronunciationAssessment: { AccuracyScore: 55, NBestPhonemes: [{ Phoneme: 'ɹ', Score: 55 }] } },
            { Phoneme: 'm', PronunciationAssessment: { AccuracyScore: 100 } },
          ],
        },
        { Word: 'word', PronunciationAssessment: { AccuracyScore: 0, ErrorType: 'Omission' }, Phonemes: [] },
      ],
    },
  ],
}

test('parseAssessment trims the wrapped response', () => {
  const r = parseAssessment(wrapped)
  // Accuracy drops to the phonemes' strict mean (65); overall is 0.8 accuracy + 0.1 fluency + 0.1 completeness.
  assert.deepEqual(r.scores, { accuracy: 65, fluency: 90, completeness: 100, overall: 71 })
  assert.equal(r.transcript, 'The worm.')
  assert.deepEqual(r.words[0], {
    word: 'warm',
    accuracy: 42,
    error: 'Mispronunciation',
    phonemes: [
      { ipa: 'w', accuracy: 98 },
      { ipa: 'ɔ', accuracy: 7, heard: 'ɝ' },
      { ipa: 'ɹ', accuracy: 55 },
      { ipa: 'm', accuracy: 100 },
    ],
  })
  assert.deepEqual(r.words[1], { word: 'word', accuracy: 0, error: 'Omission', phonemes: [] })
})

test('parseAssessment reads the flat shape (REST page) and SAPI phoneme names', () => {
  const r = parseAssessment({
    RecognitionStatus: 'Success',
    NBest: [
      {
        Display: 'Think.',
        AccuracyScore: 60,
        FluencyScore: 80,
        CompletenessScore: 100,
        PronScore: 70,
        Words: [{ Word: 'think', AccuracyScore: 60, ErrorType: 'None', Phonemes: [{ Phoneme: 'th', AccuracyScore: 20, NBestPhonemes: [{ Phoneme: 't', Score: 90 }, { Phoneme: 'th', Score: 40 }] }] }],
      },
    ],
  })
  assert.equal(r.scores.overall, 34)
  assert.deepEqual(r.words[0], { word: 'think', accuracy: 20, error: 'Mispronunciation', phonemes: [{ ipa: 'θ', accuracy: 20, heard: 't' }] })
})

// What the Italian Polly voice got for "Thursday": θ scored 100 by Azure, but matched t first.
const one = (phonemes, accuracy = 100) => ({
  RecognitionStatus: 'Success',
  NBest: [{ Display: 'x', AccuracyScore: accuracy, FluencyScore: 100, CompletenessScore: 100, PronScore: 100, Words: [{ Word: 'x', AccuracyScore: accuracy, Phonemes: phonemes }] }],
})

test('parseAssessment marks down a sound that matched another one better, even at 100', () => {
  const r = parseAssessment(one([
    { Phoneme: 'θ', AccuracyScore: 100, NBestPhonemes: [{ Phoneme: 't', Score: 100 }, { Phoneme: 'θ', Score: 96 }] },
    { Phoneme: 'ɝ', AccuracyScore: 100, NBestPhonemes: [{ Phoneme: 'ɝ', Score: 100 }, { Phoneme: 'ɛ', Score: 82 }] },
  ]))
  assert.deepEqual(r.words[0].phonemes, [{ ipa: 'θ', accuracy: Math.round(96 * SUBSTITUTED), heard: 't' }, { ipa: 'ɝ', accuracy: 100 }])
  assert.equal(r.words[0].accuracy, 79)
  assert.deepEqual(r.scores, { accuracy: 79, fluency: 100, completeness: 100, overall: 83 })
})

test('parseAssessment keeps a sound that ties with the best match', () => {
  const r = parseAssessment(one([{ Phoneme: 'ʌ', AccuracyScore: 97, NBestPhonemes: [{ Phoneme: 'æ', Score: 100 }, { Phoneme: 'ʌ', Score: 100 }] }], 97))
  assert.deepEqual(r.words[0].phonemes, [{ ipa: 'ʌ', accuracy: 97 }])
  assert.equal(r.scores.overall, 98)
})

test('parseAssessment reports silence as a 422', () => {
  assert.throws(() => parseAssessment({ RecognitionStatus: 'InitialSilenceTimeout' }), (e) => e.status === 422)
  assert.throws(() => parseAssessment({ RecognitionStatus: 'Success', NBest: [] }), (e) => e.status === 422)
})
