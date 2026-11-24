import type { Card } from '@/types'
import { conjugateEn, EN_FORMS, headVerbs, type EnForm, type EnVerb } from './conjugate/en'
import { conjugateFr, frLine, type FrForm, type FrVerb } from './conjugate/fr'
import type { Phrase } from './voice'

// The verbs of a vocabulary deck, found in its cards, with their conjugation.
// English: every card tagged as a verb or phrasal verb gives its head verb ("come up with" → come).
// French: the cards whose word is an infinitive ("avoir besoin de" → avoir), checked against the
// Italian translation (also an infinitive) so nouns and adjectives ending in -er or -ir stay out.

export interface VerbEntry {
  /** The infinitive as listed: "address", "se lever". */
  name: string
  lang: 'en' | 'fr'
  /** Italian, from the card of the verb itself when there is one. */
  translation?: string
  /** The deck's cards that use this verb. */
  cards: Card[]
  irregular: boolean
  en?: EnVerb
  fr?: FrVerb
}

const ITALIAN_INFINITIVE = /^(?:\S+(?:are|ere|ire|rre|rsi)|essere|avere)\b/i

/** The French infinitive a card is about, or null: "avoir besoin de" → "avoir", "se souvenir de" → "se souvenir". */
export function frenchVerbOf(card: Card): string | null {
  const front = card.front.replace(/\([^)]*\)/g, '').trim()
  if (/^(?:le|la|les|un|une|des)\s|^l'/i.test(front)) return null
  if (!ITALIAN_INFINITIVE.test((card.translation ?? card.back).trim())) return null
  const m = front.match(/^((?:se\s+|s')?[a-zàâçéèêëîïôûùüÿœ]+)/i)
  if (!m) return null
  const inf = m[1].toLowerCase().replace(/\s+/, ' ')
  return conjugateFr(inf) ? inf : null
}

export function verbsOf(cards: Card[], lang: string | undefined): VerbEntry[] {
  const fr = lang?.startsWith('fr')
  const byName = new Map<string, Card[]>()
  const add = (name: string, c: Card) => byName.set(name, [...(byName.get(name) ?? []), c])
  for (const c of cards) {
    if (fr) {
      const v = frenchVerbOf(c)
      if (v) add(v, c)
    } else if (c.tags.includes('verb') || c.tags.includes('phrasal-verb')) {
      for (const v of headVerbs(c.front)) add(v, c)
    }
  }
  const entries: VerbEntry[] = []
  for (const [name, list] of byName) {
    // The card that is just the verb ("lean", "aller") has the right translation; else the shortest one.
    const own = [...list].sort((a, b) => a.front.length - b.front.length)[0]
    const translation = own.front.split(/[\s[(]/)[0].toLowerCase() === name.split(' ').at(-1) || own.front.toLowerCase() === name ? own.translation : undefined
    if (fr) {
      const f = conjugateFr(name)!
      entries.push({ name, lang: 'fr', translation: translation ?? own.translation, cards: list, irregular: f.group === 3, fr: f })
    } else {
      const e = conjugateEn(name)
      entries.push({ name, lang: 'en', translation, cards: list, irregular: e.irregular, en: e })
    }
  }
  const key = (e: VerbEntry) => e.name.replace(/^(?:se\s+|s')/, '')
  return entries.sort((a, b) => key(a).localeCompare(key(b), fr ? 'fr' : 'en'))
}

/* ---------- what to say: phrases for the voice (lib/voice.ts) ---------- */

/**
 * French forms that Amazon Polly reads as another word unless given the sounds. Every risky form of the
 * deck's verbs was read with Polly and its sounds checked (Nov 2026): the "nous ...tions" and
 * "vous ...tiez" of verbs in -ter/-tir/-ttre, and every "ils ...ent". Polly got them all right except
 * "nous portions", which it read like the noun (/pɔʁ.sjɔ̃/). Check new verbs the same way (README).
 */
export const FR_SOUNDS: Record<string, string> = { portions: 'pɔʁ.tjɔ̃' }

/** "il/elle est allé(e)" → "il est allé", with exact sounds where Polly needs them. */
export function frPhrase(f: FrForm): Phrase {
  const { say } = frLine(f)
  const out: Phrase = []
  let plain = ''
  for (const tok of say.split(/(\s+)/)) {
    const ipa = FR_SOUNDS[tok]
    if (ipa) {
      if (plain) out.push({ text: plain })
      out.push({ text: tok, ipa })
      plain = ''
    } else plain += tok
  }
  if (plain) out.push({ text: plain })
  return out
}

/** All the persons of a French tense, one after the other. */
export function frTensePhrase(forms: FrForm[]): Phrase {
  return forms.flatMap((f, i) => (i ? [{ pause: true } as const, ...frPhrase(f)] : frPhrase(f)))
}

const role = (form: EnForm): 'verb' | 'past' => (form === 'past' || form === 'participle' ? 'past' : 'verb')
const alternatives = (words: string[], r: 'verb' | 'past'): Phrase => words.flatMap((w, i) => (i ? [{ pause: true } as const, { text: w, role: r }] : [{ text: w, role: r }]))

/** One English form on its own, read as a verb: "address" /əˈdrɛs/, "read" (past) /rɛd/. */
export function enPhrase(v: EnVerb, form: EnForm): Phrase {
  return alternatives(form === 'past' || form === 'participle' ? v[form] : [v[form]], role(form))
}

/** The three forms to learn by heart: "go, went, gone". */
export function enChantPhrase(v: EnVerb): Phrase {
  return [{ text: v.base, role: 'verb' }, { pause: true }, ...alternatives(v.past, 'past'), { pause: true }, ...alternatives(v.participle, 'past')]
}

/** The verb in a short sentence for each tense. */
export function enInUse(v: EnVerb): { label: string; text: string; phrase: Phrase }[] {
  const line = (label: string, lead: string, word: string, r: 'verb' | 'past') => ({ label, text: `${lead} ${word}`, phrase: [{ text: `${lead} ` }, { text: word, role: r }] as Phrase })
  return [
    line('Present', 'she', v.third, 'verb'),
    line('Past', 'she', v.base === 'be' ? 'was' : v.past[0], 'past'),
    line('Present perfect', 'she has', v.participle[0], 'past'),
    line('Continuous', 'she is', v.ing, 'verb'),
    line('Future', 'she will', v.base, 'verb'),
  ]
}

/** The frame a quiz shows around an English form: "she has ___". */
export function enFrame(form: EnForm): string {
  return EN_FORMS.find((f) => f.id === form)!.frame[0]
}
/** The frame with the form in it, to say aloud: "she has" + "addressed". */
export function enFramedPhrase(v: EnVerb, form: EnForm, word = form === 'past' || form === 'participle' ? v[form][0] : v[form]): Phrase {
  return [{ text: `${enFrame(form)} ` }, { text: word, role: role(form) }]
}
