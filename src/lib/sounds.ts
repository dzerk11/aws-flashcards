// General American sounds: an example word and a one-line mouth tip each, written for an Italian speaker.
// Used by Say it (weak sounds after a recording) and Stats (weakest sounds).

export interface SoundInfo {
  /** A word with the sound, the sound in capitals: "THink". */
  example: string
  tip: string
  /** The deck's sound tag that drills it (deck.json tags, group "Sound"). */
  tag?: string
}

export const SOUNDS: Record<string, SoundInfo> = {
  θ: { example: 'THink', tip: 'Tongue tip lightly between the teeth, blow air: no t, no s.', tag: 'th' },
  ð: { example: 'THis', tip: 'Like θ but voiced: tongue between the teeth and hum. Not a d, even fast (“at the”).', tag: 'th' },
  æ: { example: 'cAt', tip: 'Jaw low as for “a”, lips spread as for “e”, and hold it. Not the Italian e.', tag: 'ae-uh-ah' },
  ʌ: { example: 'cUp', tip: 'Short, relaxed, mouth half open: a quick “a” from the middle of the mouth.', tag: 'ae-uh-ah' },
  ɑ: { example: 'hOt', tip: 'Open like the Italian “a”, jaw down, lips not rounded: hot = “haht”.', tag: 'ae-uh-ah' },
  ɔ: { example: 'tAlk', tip: 'An open, round o, like the Italian o in “porta”. The l in walk and talk is silent.' },
  // Azure scores a vowel and the r after it as one sound, and y + u as one.
  ɔɹ: { example: 'wARm', tip: 'An open, round o gliding into an American r: war, warm, form. Not a flat “ur”.' },
  ɑɹ: { example: 'pARk', tip: 'An open Italian a, then the tongue curls back for r: “pahrk”. Don’t roll it.' },
  ɛɹ: { example: 'hAIR', tip: 'Open e gliding into r: hair, where, care. No i before the r.' },
  ɪɹ: { example: 'hERE', tip: 'Short, relaxed i gliding into r: here, near, beer.' },
  ʊɹ: { example: 'tOUR', tip: 'Relaxed u gliding into r: tour, sure, poor.' },
  ju: { example: 'mUsic', tip: 'A quick y, then a long u: “myoo”. Matthew = “math-yoo”.' },
  ɪ: { example: 'lIve', tip: 'Short and relaxed, halfway to “e”. Not the Italian i of “vivo”.', tag: 'ih-ee' },
  i: { example: 'lEAve', tip: 'Long and tense, lips spread: a smiling Italian i.', tag: 'ih-ee' },
  ʊ: { example: 'bOOk', tip: 'Short and relaxed, lips only a little round. Not the Italian u.' },
  u: { example: 'fOOd', tip: 'Long, lips round and pushed forward.' },
  ɛ: { example: 'bEd', tip: 'Like the open Italian e of “bello”.' },
  eɪ: { example: 'dAY', tip: 'It glides: “eh-ee”. A flat Italian e sounds like a different word.' },
  aɪ: { example: 'tIme', tip: 'It glides: “ah-ee”, both parts heard.' },
  oʊ: { example: 'gO', tip: 'It glides: “oh-u”, lips closing at the end. Not a flat Italian o.' },
  aʊ: { example: 'nOW', tip: 'It glides: “ah-u”.' },
  ɔɪ: { example: 'bOY', tip: 'It glides: “o-ee”.' },
  ə: { example: 'Ago', tip: 'The lazy vowel of unstressed syllables: short, weak, mouth relaxed. Don’t say the spelled vowel.', tag: 'schwa' },
  ɚ: { example: 'bettER', tip: 'Unstressed: just a short r-coloured schwa, no real vowel.', tag: 'schwa' },
  ɝ: { example: 'wORd', tip: 'Stressed “ur”: tongue bunched, no vowel before the r. word, work, bird.' },
  ɹ: { example: 'Red', tip: 'Not rolled: tongue tip curls up and back without touching anything.' },
  h: { example: 'Hot', tip: 'Breathe out before the vowel, as if fogging a mirror. Never silent.', tag: 'h' },
  t: { example: 'Top', tip: 'At the start of a stressed syllable, a puff of air. Between vowels it flaps: water = “wadder”.', tag: 'flap-t' },
  ɾ: { example: 'waTer', tip: 'A quick tap of the tongue, like the Italian single r: “wadder”.', tag: 'flap-t' },
  d: { example: 'Day', tip: 'Tongue on the ridge behind the teeth, not on the teeth.' },
  p: { example: 'Pen', tip: 'A puff of air at the start of a stressed syllable, or it sounds like b.' },
  k: { example: 'Cat', tip: 'A puff of air at the start of a stressed syllable, or it sounds like g.' },
  ŋ: { example: 'siNG', tip: 'Back of the tongue up, no g at the end: “sing”, not “sing-g”.' },
  w: { example: 'Way', tip: 'Lips round, then open. Not v.' },
  v: { example: 'Very', tip: 'Top teeth on the lower lip and buzz. Not b, not w.' },
  z: { example: 'Zoo', tip: 'A buzzing s. Often spelled s: “is”, “was”, “easy”.', tag: 'final-consonants' },
  s: { example: 'See', tip: 'A clean hiss, tongue behind the teeth.' },
  ʃ: { example: 'SHe', tip: 'Like the Italian “sci”, lips a little round.' },
  ʒ: { example: 'viSion', tip: 'Like ʃ but voiced, as in the French “je”.' },
  tʃ: { example: 'CHurch', tip: 'Like the Italian “ci”.' },
  dʒ: { example: 'Job', tip: 'Like the Italian “gi”.' },
  l: { example: 'Light', tip: 'At the end of a word it is dark: back of the tongue up (“full”, “people”).' },
  j: { example: 'Yes', tip: 'Like the Italian i in “ieri”.' },
}

export const soundInfo = (ipa: string): SoundInfo | undefined => SOUNDS[ipa]
