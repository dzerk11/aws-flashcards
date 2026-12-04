// Pronunciation scoring with Azure Speech Pronunciation Assessment (REST API for short audio).
// Claude can't hear audio; Azure scores a recording against the text you meant to say, sound by sound.
//
// The browser records 16 kHz mono 16-bit WAV (src/lib/recorder.ts) and sends it base64-encoded with
// what was read: a card's word, one of its examples, or a free text. The reference text is always
// taken from the server's copy of the card when there is one, so a request can't change it.
//
// The Azure key lives in SSM Parameter Store (SecureString, SPEECH_KEY_PARAM) and is read once per
// cold start. AZURE_SPEECH_KEY in the environment is used instead when set (local development).
// Prosody scoring is an extra-cost add-on on Azure, so it is off: accuracy, fluency and completeness
// come with the standard speech-to-text price (5 audio hours a month on the free tier).

export const MAX_SECONDS = 30 // Azure's limit for pronunciation assessment on short audio
export const MAX_TEXT = 400
const SAMPLE_RATE = 16000
const HEADER = 44
export const MAX_AUDIO_BYTES = HEADER + SAMPLE_RATE * 2 * MAX_SECONDS
/** Languages scored, and the deck languages they apply to. Phoneme-level IPA is documented for en-US. */
export const LANGS = new Set(['en-US'])

export class PronounceError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Checks the bytes are the WAV the recorder makes: PCM, 16-bit, mono, 16 kHz, at most MAX_SECONDS. */
export function checkWav(buf) {
  if (buf.length < HEADER + 3200) throw new PronounceError(400, 'The recording is too short')
  if (buf.length > MAX_AUDIO_BYTES) throw new PronounceError(413, `Recordings can be up to ${MAX_SECONDS} seconds`)
  const ok =
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE' &&
    buf.toString('ascii', 12, 16) === 'fmt ' &&
    buf.readUInt16LE(20) === 1 && // PCM
    buf.readUInt16LE(22) === 1 && // mono
    buf.readUInt32LE(24) === SAMPLE_RATE &&
    buf.readUInt16LE(34) === 16 &&
    buf.toString('ascii', 36, 40) === 'data'
  if (!ok) throw new PronounceError(400, 'Expected 16 kHz mono 16-bit WAV')
  return (buf.length - HEADER) / (SAMPLE_RATE * 2)
}

/**
 * What the recording is scored against. A card's word ("enjoy [doing something]" is read as "enjoy doing
 * something"), one of its examples, or a free text when there is no card.
 */
export function referenceText(card, body) {
  if (card) {
    if (body?.example !== undefined) {
      const ex = card.examples?.[body.example]
      if (typeof ex !== 'string') throw new PronounceError(404, 'Unknown example')
      return ex
    }
    return spokenWord(card.front)
  }
  const text = typeof body?.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
  if (!text || text.length > MAX_TEXT) throw new PronounceError(400, `Write a text of up to ${MAX_TEXT} characters`)
  return text
}

/**
 * The card's headword as spoken (same rule as src/lib/pronounce.ts): "put [somebody/something] off" →
 * "put somebody off"; optional parts in parentheses dropped; the first of "show up / turn up" or "x vs y".
 */
export function spokenWord(front) {
  return String(front)
    .replace(/\[([^\]/]*)[^\]]*\]/g, '$1')
    .replace(/\([^)]*\)/g, '')
    .split(/\s+\/\s+|\s+vs\.?\s+/)[0]
    .replace(/\s+/g, ' ')
    .trim()
}

/** The Pronunciation-Assessment header: JSON, base64-encoded. */
export function assessmentHeader(reference) {
  const params = {
    ReferenceText: reference,
    GradingSystem: 'HundredMark',
    Granularity: 'Phoneme',
    Dimension: 'Comprehensive',
    EnableMiscue: 'True',
    PhonemeAlphabet: 'IPA',
    NBestPhonemeCount: 5,
  }
  return Buffer.from(JSON.stringify(params), 'utf8').toString('base64')
}

// Azure's en-US phoneme names (SAPI), in case the response doesn't use IPA.
const SAPI = {
  aa: 'ɑ', ae: 'æ', ah: 'ʌ', ao: 'ɔ', aw: 'aʊ', ax: 'ə', ay: 'aɪ', b: 'b', ch: 'tʃ', d: 'd', dh: 'ð', eh: 'ɛ',
  er: 'ɝ', ey: 'eɪ', f: 'f', g: 'ɡ', h: 'h', hh: 'h', ih: 'ɪ', iy: 'i', jh: 'dʒ', k: 'k', l: 'l', m: 'm', n: 'n',
  ng: 'ŋ', ow: 'oʊ', oy: 'ɔɪ', p: 'p', r: 'ɹ', s: 's', sh: 'ʃ', t: 't', th: 'θ', uh: 'ʊ', uw: 'u', v: 'v',
  w: 'w', y: 'j', z: 'z', zh: 'ʒ', ax_r: 'ɚ', axr: 'ɚ',
}
/** One phoneme name as IPA: SAPI names mapped, IPA kept, length marks dropped ("iː" → "i"). */
export const toIpa = (p) => {
  const s = String(p ?? '').trim()
  return (SAPI[s.toLowerCase()] ?? s).replace(/[ːˑ]/g, '').replace(/^r$/, 'ɹ').replace(/^g$/, 'ɡ')
}

const round = (n) => (Number.isFinite(n) ? Math.round(n) : null)
/** Scores may sit in a PronunciationAssessment object or directly on the item (the two shapes in Azure's docs). */
const pa = (x) => x?.PronunciationAssessment ?? x ?? {}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)

// Azure grades how understandable you are, not how native: an Italian accent still scores in the high 90s.
// What gives the accent away is the list of sounds each one matched best (NBestPhonemes): "think" said
// with a t scores θ 100 but matches t first. Natives almost never trip this (1 sound in 3 Polly American
// voices reading "The Walk", 7 in an Italian voice), so such a sound keeps at most SUBSTITUTED of its own
// match, and the overall score leans on accuracy rather than on fluency and completeness.
export const SUBSTITUTED = 0.6
const WEIGHTS = { accuracy: 0.8, fluency: 0.1, completeness: 0.1 }

/** One sound, strict: `heard` (and a lower score) when another sound matched better than the expected one. */
function scorePhoneme(p) {
  const ps = pa(p)
  const ipa = toIpa(p.Phoneme)
  const out = { ipa, accuracy: round(ps.AccuracyScore) ?? 0 }
  const nbest = ps.NBestPhonemes ?? []
  const top = nbest[0]
  if (!top) return out
  const heard = toIpa(top.Phoneme)
  const own = nbest.find((n) => toIpa(n.Phoneme) === ipa)?.Score ?? 0
  if (heard !== ipa && own < top.Score) {
    out.heard = heard
    out.accuracy = Math.min(out.accuracy, Math.round(own * SUBSTITUTED))
  }
  return out
}

/**
 * Azure's detailed response, trimmed to what the app shows and scored strictly (see SUBSTITUTED):
 * { scores: { accuracy, fluency, completeness, overall }, words: [{ word, accuracy, error?, phonemes: [{ ipa, accuracy, heard? }] }], transcript }
 * `heard` is the sound you made instead, when another sound matched better than the expected one.
 */
export function parseAssessment(res) {
  if (res?.RecognitionStatus !== 'Success' && res?.RecognitionStatus !== 0) {
    throw new PronounceError(422, 'No speech was heard. Try again a little closer to the microphone.')
  }
  const best = res.NBest?.[0]
  if (!best) throw new PronounceError(422, 'No speech was heard. Try again a little closer to the microphone.')
  const s = pa(best)
  const spoken = []
  const words = (best.Words ?? []).map((w) => {
    const ws = pa(w)
    let error = ws.ErrorType && ws.ErrorType !== 'None' ? ws.ErrorType : undefined
    const phonemes = (w.Phonemes ?? []).map(scorePhoneme)
    let accuracy = round(ws.AccuracyScore) ?? 0
    if (error !== 'Omission' && error !== 'Insertion' && phonemes.length) {
      spoken.push(...phonemes.map((p) => p.accuracy))
      accuracy = Math.min(accuracy, Math.round(mean(phonemes.map((p) => p.accuracy))))
      if (!error && accuracy < 60) error = 'Mispronunciation'
    }
    return { word: String(w.Word ?? ''), accuracy, ...(error ? { error } : {}), phonemes }
  })
  const fluency = round(s.FluencyScore)
  const completeness = round(s.CompletenessScore)
  let accuracy = round(s.AccuracyScore)
  if (accuracy !== null && spoken.length) accuracy = Math.min(accuracy, Math.round(mean(spoken)))
  const overall =
    accuracy !== null && fluency !== null && completeness !== null
      ? Math.round(accuracy * WEIGHTS.accuracy + fluency * WEIGHTS.fluency + completeness * WEIGHTS.completeness)
      : round(s.PronScore)
  return { scores: { accuracy, fluency, completeness, overall }, words, transcript: String(best.Display ?? res.DisplayText ?? '') }
}

let keyPromise
async function speechKey() {
  if (process.env.AZURE_SPEECH_KEY) return process.env.AZURE_SPEECH_KEY
  const name = process.env.SPEECH_KEY_PARAM
  if (!name || !process.env.AZURE_SPEECH_REGION) throw new PronounceError(503, 'Pronunciation scoring is not set up yet')
  keyPromise ??= (async () => {
    // The SSM client comes with the Lambda runtime; loaded only when needed.
    const { SSMClient, GetParameterCommand } = await import('@aws-sdk/client-ssm')
    try {
      const out = await new SSMClient({}).send(new GetParameterCommand({ Name: name, WithDecryption: true }))
      return out.Parameter.Value
    } catch (e) {
      if (e?.name === 'ParameterNotFound') throw new PronounceError(503, 'Pronunciation scoring is not set up yet (no Azure key in SSM)')
      throw e
    }
  })()
  try {
    return await keyPromise
  } catch (e) {
    keyPromise = undefined
    throw e
  }
}

/** Scores a WAV recording against the reference text. */
export async function assess(wav, reference, lang = 'en-US') {
  const region = process.env.AZURE_SPEECH_REGION
  const key = await speechKey()
  if (!region) throw new PronounceError(503, 'Pronunciation scoring is not set up yet')
  const url = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(lang)}&format=detailed`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
      Accept: 'application/json',
      'Pronunciation-Assessment': assessmentHeader(reference),
    },
    body: wav,
    signal: AbortSignal.timeout(20_000),
  })
  if (res.status === 401 || res.status === 403) throw new PronounceError(503, 'Azure refused the key: check the key and region')
  if (res.status === 429) throw new PronounceError(429, 'Azure says too many requests (the free tier allows a few hours a month)')
  if (!res.ok) {
    console.error('Azure speech error', res.status, await res.text().catch(() => ''))
    throw new PronounceError(502, `Azure speech failed (${res.status})`)
  }
  return { reference, ...parseAssessment(await res.json()) }
}
