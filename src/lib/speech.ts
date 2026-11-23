import { ref } from 'vue'

// Reads words, definitions and examples aloud with the browser's own voices (Web Speech API).
// On Android Chrome these are Google's voices; on desktop it depends on the system.

export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

/** Text being spoken right now, so its button can show it. */
export const speaking = ref<string | null>(null)
/** Bumped when the browser's voice list arrives (it loads asynchronously). */
export const voicesVersion = ref(0)
if (speechSupported) speechSynthesis.addEventListener?.('voiceschanged', () => voicesVersion.value++)

/**
 * What to say for a card's text: drops placeholders and labels that aren't spoken.
 * "rely on [somebody/something]" → "rely on somebody or something", "fed up (inf)" → "fed up",
 * "l'assiette (f)" → "l'assiette", "beau / belle" → "beau, belle".
 */
export function speakable(text: string, word = false): string {
  // In a headword, anything in parentheses is a label or a gloss ("put [somebody] down (belittle)").
  if (word) text = text.replace(/\([^)]*\)/g, ' ')
  return text
    .replace(/\[([^\]]+)\]/g, (_, inner: string) => inner.replace(/\s*\/\s*/g, ' or '))
    .replace(/\((?:inf|formal|fml|vulg|US|UK|m|f|m\/f|m\.|f\.|pl|adj|noun|verb)\)/gi, '')
    .replace(/\s+\/\s+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Voices for a language ("en-US"), best first: exact region, then Google / Natural / Neural ones. */
export function voicesFor(lang: string): SpeechSynthesisVoice[] {
  if (!speechSupported) return []
  void voicesVersion.value
  const base = lang.split('-')[0].toLowerCase()
  const norm = (l: string) => l.replace('_', '-').toLowerCase()
  const score = (v: SpeechSynthesisVoice) =>
    (norm(v.lang) === lang.toLowerCase() ? 4 : 0) + (/google|natural|neural|premium|enhanced/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1)
  return speechSynthesis
    .getVoices()
    .filter((v) => norm(v.lang).split('-')[0] === base)
    .sort((a, b) => score(b) - score(a))
}

/**
 * Says `text` in `lang`. Saying the same text while it plays stops it; anything else replaces it.
 * `voice` is a voice name from voicesFor (empty: the best one).
 */
export function speak(text: string, lang: string, opts: { voice?: string; rate?: number; word?: boolean } = {}) {
  if (!speechSupported || !text) return
  const say = speakable(text, opts.word)
  const same = speaking.value === say
  speechSynthesis.cancel()
  if (same) {
    speaking.value = null
    return
  }
  const u = new SpeechSynthesisUtterance(say)
  u.lang = lang
  const voices = voicesFor(lang)
  const v = (opts.voice && voices.find((x) => x.name === opts.voice)) || voices[0]
  if (v) u.voice = v
  u.rate = opts.rate ?? 1
  u.onend = u.onerror = () => {
    if (speaking.value === say) speaking.value = null
  }
  speaking.value = say
  speechSynthesis.speak(u)
}

export function stopSpeaking() {
  if (!speechSupported) return
  speechSynthesis.cancel()
  speaking.value = null
}
