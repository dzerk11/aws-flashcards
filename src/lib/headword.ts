// Words like "put [something] off" have slots in brackets: placeholders, not part of the phrase.
// They're shown without the brackets, in a lighter italic, so the phrase itself stands out.
// Verb-form slots get a colour of their own, always the same: "doing" teal, "to do" violet,
// also where the phrase spells them out ("stop to do vs stop doing").

export type PartKind = 'text' | 'slot' | 'ing' | 'to'

export interface WordPart {
  text: string
  kind: PartKind
}

const VERB_FORM = /(\bdoing\b|\(to\) do\b|\bto do\b)/

function formOf(text: string): PartKind | null {
  if (/^doing\b/.test(text)) return 'ing'
  if (/^(\(to\) |to )do\b/.test(text)) return 'to'
  return null
}

/** "catch [somebody] off guard" → catch · somebody (slot) · off guard; "enjoy [doing something]" → enjoy · doing something (ing) */
export function wordParts(text: string): WordPart[] {
  const out: WordPart[] = []
  for (const piece of text.split(/(\[[^\]]+\])/)) {
    if (!piece) continue
    if (piece.startsWith('[') && piece.endsWith(']')) {
      const inner = piece.slice(1, -1)
      out.push({ text: inner, kind: formOf(inner) ?? 'slot' })
      continue
    }
    for (const bit of piece.split(VERB_FORM)) {
      if (bit) out.push({ text: bit, kind: formOf(bit) ?? 'text' })
    }
  }
  return out
}

/** The same text as plain words, for places that can't show italics (titles, labels). */
export function plainWord(text: string): string {
  return text.replace(/\[([^\]]+)\]/g, '$1')
}

/** The verb patterns a card is tagged with, as short labels for the back of the card. */
export const PATTERNS = [
  { tag: 'ing-form', label: '+ -ing', kind: 'ing' },
  { tag: 'to-infinitive', label: '+ to do', kind: 'to' },
] as const
