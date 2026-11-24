import { ref } from 'vue'
import { api } from './api'
import { authEnabled } from './auth'
import { speechSupported, voicesFor } from './speech'

// Verb forms read aloud by Amazon Polly (POST /api/speak), which takes hints a browser voice can't:
// "address" as a verb, "read" as a past tense, the exact sounds of "nous portions". Each phrase is
// fetched once and kept in the browser (Cache Storage), so replaying it is instant and free.
// Without the API (local development with no AWS credentials, or offline) it falls back to the
// browser's own voice, which reads the same words without the hints.

export interface SayPart {
  text: string
  /** "verb": read as a verb (present); "past": as a past tense or participle. */
  role?: 'verb' | 'past'
  /** Exact sounds, for forms Polly would otherwise read as another word. */
  ipa?: string
}
export type Phrase = (SayPart | { pause: true })[]

/** Key of the phrase playing now, and of the one loading, so its button can show it. */
export const voicePlaying = ref<string | null>(null)
export const voiceLoading = ref<string | null>(null)

/** In local development Vite answers /api/speak with the local AWS credentials (vite.config.ts). */
const cloud = authEnabled || import.meta.env.DEV
let cloudDown = false
let audio: HTMLAudioElement | null = null
const urls = new Map<string, string>()
const CACHE = 'verb-voice-v1'

export const phraseKey = (lang: string, phrase: Phrase, rate = 1) => JSON.stringify([lang, rate, phrase])
export const voiceAvailable = cloud || speechSupported

async function hash(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function audioUrl(key: string, body: string): Promise<string> {
  const known = urls.get(key)
  if (known) return known
  const cacheKey = `/voice-cache/${await hash(key)}`
  let blob: Blob | undefined
  try {
    blob = await (await (await caches.open(CACHE)).match(cacheKey))?.blob()
  } catch {
    /* no Cache Storage (private window): fetch every time */
  }
  if (!blob) {
    const init = { method: 'POST', body }
    const res = authEnabled ? await api('/api/speak', init) : await fetch('/api/speak', { ...init, headers: { 'Content-Type': 'application/json' } })
    if (!res.ok) throw new Error(`Voice unavailable (${res.status})`)
    blob = await res.blob()
    try {
      await (await caches.open(CACHE)).put(cacheKey, new Response(blob, { headers: { 'content-type': 'audio/mpeg' } }))
    } catch {
      /* ignore */
    }
  }
  const url = URL.createObjectURL(blob)
  urls.set(key, url)
  return url
}

export function stopVoice() {
  audio?.pause()
  audio = null
  if (speechSupported) speechSynthesis.cancel()
  voicePlaying.value = null
  voiceLoading.value = null
}

/** The browser's own voice, for when Polly can't be reached: the same words, without the hints. */
function browserSay(key: string, phrase: Phrase, lang: string, rate: number) {
  if (!speechSupported) return
  const text = phrase.map((p) => ('pause' in p ? ', ' : p.text)).join('').replace(/\s*,\s*/g, ', ')
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  const v = voicesFor(lang)[0]
  if (v) u.voice = v
  u.rate = rate
  u.onend = u.onerror = () => {
    if (voicePlaying.value === key) voicePlaying.value = null
  }
  voicePlaying.value = key
  speechSynthesis.speak(u)
}

/** Says a phrase; saying the one that is playing (or loading) stops it. */
export async function say(phrase: Phrase, lang: string, rate = 1) {
  const key = phraseKey(lang, phrase, rate)
  const same = voicePlaying.value === key || voiceLoading.value === key
  stopVoice()
  if (same) return
  if (!cloud || cloudDown) return browserSay(key, phrase, lang, rate)
  voiceLoading.value = key
  try {
    const url = await audioUrl(key, JSON.stringify({ lang, rate, parts: phrase }))
    if (voiceLoading.value !== key) return // stopped, or another phrase asked for, while loading
    voiceLoading.value = null
    const a = new Audio(url)
    audio = a
    a.onended = a.onerror = () => {
      if (audio === a) voicePlaying.value = null
    }
    voicePlaying.value = key
    await a.play()
  } catch (e) {
    if (voiceLoading.value !== key && voicePlaying.value !== key) return
    console.warn('Polly voice unavailable, using the browser voice:', e)
    voiceLoading.value = null
    // Locally, without AWS credentials, don't try again on every tap.
    if (!authEnabled) cloudDown = true
    browserSay(key, phrase, lang, rate)
  }
}
