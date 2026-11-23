import type { Card, Deck, DeckBundle, Direction, PracticeQuestion, TopicGroup } from '@/types'
import { toSchedule } from './scheduler'

/** Low-priority cards are picked this much less often. */
export const LOW_PRIORITY_FACTOR = 0.3

/** Turns a deck bundle (meta + chapter files) into a ready-to-use deck. Invalid or duplicate cards are skipped. */
export function buildDeck({ meta, chapters, practice = [] }: DeckBundle): Deck {
  const topicWeight = (chapter: number) => meta.weights?.[String(chapter)] ?? 1
  const weights = chapters.map((ch) => topicWeight(ch.chapter))
  const maxWeight = Math.max(1, ...weights)
  // Vocabulary decks pick their levels directly (Core, High…), so they get no separate high-yield switch.
  const hasHighYield = meta.kind !== 'vocab' && new Set(weights).size > 1
  // deck.json can widen "high-yield" to every chapter from a given weight (e.g. Core + High).
  const highYieldMin = meta.highYield?.minWeight ?? maxWeight
  const isHighYieldChapter = (chapter: number) => topicWeight(chapter) >= highYieldMin
  const cards: Card[] = []
  const seen = new Set<string>()
  for (const ch of [...chapters].sort((a, b) => a.chapter - b.chapter)) {
    for (const c of ch.cards) {
      if (!c.id || !c.front || !c.back || seen.has(c.id)) {
        console.warn(`Skipping invalid or duplicate card in ${meta.id}`, c)
        continue
      }
      seen.add(c.id)
      const weight = topicWeight(ch.chapter) * (c.priority === 'low' ? LOW_PRIORITY_FACTOR : 1)
      const highYield = isHighYieldChapter(ch.chapter) && c.priority !== 'low'
      cards.push({ ...c, tags: c.tags ?? [], topic: ch.topic, chapter: ch.chapter, weight, highYield })
    }
  }
  const topics = [...new Set(cards.map((c) => c.topic))]

  const topicOf = new Map(chapters.map((ch) => [ch.chapter, ch.topic]))
  const used = new Set<number>()
  const topicGroups: TopicGroup[] = (meta.groups ?? []).map((g) => {
    g.chapters.forEach((n) => used.add(n))
    return { name: g.name, topics: g.chapters.map((n) => topicOf.get(n)).filter((t): t is string => !!t) }
  })
  const rest = [...chapters].sort((a, b) => a.chapter - b.chapter).filter((ch) => !used.has(ch.chapter)).map((ch) => ch.topic)
  if (rest.length) topicGroups.push({ name: topicGroups.length ? 'Other' : 'Topics', topics: rest })

  const questions: PracticeQuestion[] = []
  const seenQ = new Set<string>()
  for (const q of practice.flatMap((f) => f.questions)) {
    const topic = topicOf.get(q.chapter)
    const valid = q.id && q.q && topic && q.options?.length >= 2 && q.answer?.length && q.answer.every((i) => q.options[i])
    if (!valid || seenQ.has(q.id)) {
      console.warn(`Skipping invalid or duplicate practice question in ${meta.id}`, q)
      continue
    }
    seenQ.add(q.id)
    const weight = topicWeight(q.chapter)
    questions.push({ ...q, topic, weight, highYield: isHighYieldChapter(q.chapter) })
  }

  const { schedule, highYield, ...base } = meta
  return {
    ...base,
    hasHighYield,
    highYieldLabel: highYield?.label ?? 'High-yield topics',
    schedule: toSchedule(schedule),
    directions: meta.kind === 'vocab' ? vocabDirections(cards) : [],
    cards,
    practice: questions,
    topics,
    topicGroups: topicGroups.filter((g) => g.topics.length),
  }
}

/** The directions a vocabulary deck has data for: definition → word needs definitions, translation → word translations. */
function vocabDirections(cards: Card[]): Direction[] {
  const out: Direction[] = []
  // The description is never the cue: you start from the translation (as in WordTheme) or from the word.
  if (cards.some((c) => c.translation)) out.push('translation')
  else if (cards.some((c) => c.definition)) out.push('definition')
  out.push('word')
  return out
}
