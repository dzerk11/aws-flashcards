import type { Card, Deck, DeckBundle, PracticeQuestion, TopicGroup } from '@/types'

/** Low-priority cards are picked this much less often. */
export const LOW_PRIORITY_FACTOR = 0.3

/** Turns a deck bundle (meta + chapter files) into a ready-to-use deck. Invalid or duplicate cards are skipped. */
export function buildDeck({ meta, chapters, practice = [] }: DeckBundle): Deck {
  const topicWeight = (chapter: number) => meta.weights?.[String(chapter)] ?? 1
  const weights = chapters.map((ch) => topicWeight(ch.chapter))
  const maxWeight = Math.max(1, ...weights)
  const hasHighYield = new Set(weights).size > 1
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
      const highYield = topicWeight(ch.chapter) === maxWeight && c.priority !== 'low'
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
    questions.push({ ...q, topic, weight, highYield: weight === maxWeight })
  }

  return { ...meta, hasHighYield, cards, practice: questions, topics, topicGroups: topicGroups.filter((g) => g.topics.length) }
}
