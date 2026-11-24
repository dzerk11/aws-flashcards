// Spoken verb forms with Amazon Polly's neural voices. Plain browser voices guess words like
// "address" (noun /ˈædrɛs/, verb /əˈdrɛs/) or "read" (present /rid/, past /rɛd/) from a short line
// and often guess wrong. Polly takes hints in SSML:
//   <w role="amazon:VB">address</w>   read as a verb
//   <w role="amazon:VBD">read</w>     read as a past tense or past participle
//   <phoneme alphabet="ipa" ph="pɔʁ.tjɔ̃">portions</phoneme>   exact sounds, where Polly would pick
//                                      the noun ("nous portions" sounds like "les portions" otherwise)
// The browser sends the text in parts with those hints; this module checks them and writes the SSML,
// so nothing the browser sends ends up in the SSML unescaped.
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly'

export const VOICES = { 'en-US': 'Danielle', 'fr-FR': 'Lea' }
export const MAX_CHARS = 400
const MAX_PARTS = 80
const ROLES = { verb: 'amazon:VB', past: 'amazon:VBD' }
// IPA letters, diacritics, stress, length, syllable and liaison marks; nothing that could close an attribute.
const IPA = /^[\p{L}\p{M}ˈˌːˑ.‿ ]{1,80}$/u

export class SpeakError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
const esc = (s) => s.replace(/[&<>"']/g, (c) => ESCAPES[c])

/**
 * Checks a request and builds its SSML.
 * Body: { lang: "en-US" | "fr-FR", rate?: 0.5–1.5, parts: [{ text, role?: "verb" | "past", ipa? } | { pause: true }] }.
 * Parts are joined as they are, so the browser puts the spaces in ("she " + "addresses").
 */
export function buildSsml(body) {
  const { lang, parts, rate } = body ?? {}
  if (!Object.hasOwn(VOICES, lang)) throw new SpeakError(400, 'Unsupported language')
  if (!Array.isArray(parts) || !parts.length || parts.length > MAX_PARTS) throw new SpeakError(400, 'Expected { parts: [...] }')
  let chars = 0
  const out = []
  for (const p of parts) {
    if (p?.pause === true) {
      out.push(' <break time="450ms"/> ')
      continue
    }
    const text = typeof p?.text === 'string' ? p.text : ''
    if (!text.trim()) throw new SpeakError(400, 'Empty part')
    chars += text.length
    if (p.ipa !== undefined) {
      if (typeof p.ipa !== 'string' || !IPA.test(p.ipa)) throw new SpeakError(400, 'Bad IPA')
      out.push(`<phoneme alphabet="ipa" ph="${p.ipa}">${esc(text)}</phoneme>`)
    } else if (p.role !== undefined) {
      if (!Object.hasOwn(ROLES, p.role)) throw new SpeakError(400, 'Bad role')
      out.push(`<w role="${ROLES[p.role]}">${esc(text)}</w>`)
    } else {
      out.push(esc(text))
    }
  }
  if (chars > MAX_CHARS) throw new SpeakError(413, 'Too much text')
  const pct = typeof rate === 'number' && Number.isFinite(rate) ? Math.round(Math.min(1.5, Math.max(0.5, rate)) * 100) : 100
  const inner = out.join('')
  return { lang, ssml: `<speak>${pct === 100 ? inner : `<prosody rate="${pct}%">${inner}</prosody>`}</speak>` }
}

let client
const getClient = () => (client ??= new PollyClient({ region: process.env.AWS_REGION || 'eu-west-1' }))

/** MP3 bytes for the SSML. */
export async function synthesize({ lang, ssml }) {
  try {
    const res = await getClient().send(
      new SynthesizeSpeechCommand({
        Engine: 'neural',
        VoiceId: VOICES[lang],
        LanguageCode: lang,
        OutputFormat: 'mp3',
        SampleRate: '24000',
        TextType: 'ssml',
        Text: ssml,
      }),
    )
    return Buffer.from(await res.AudioStream.transformToByteArray())
  } catch (e) {
    // A hint Polly doesn't accept (e.g. an IPA symbol it doesn't know) is the request's fault.
    if (/InvalidSsml|SsmlMarksNotSupported|TextLengthExceeded|LexiconNotFound/.test(e?.name ?? '')) {
      throw new SpeakError(400, `Polly refused the text: ${e.message}`)
    }
    throw e
  }
}
