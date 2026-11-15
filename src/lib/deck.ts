import type { Card, Deck, DeckBundle, PracticeQuestion, TopicGroup } from '@/types'

/** Low-priority cards are picked this much less often. */
export const LOW_PRIORITY_FACTOR = 0.3

/** Turns a deck bundle (meta + chapter files) into a ready-to-use deck. Invalid or duplicate cards are skipped. */
export function buildDeck({ meta, chapters, practice = [] }: DeckBundle): Deck {
  const cards: Card[] = []
  const seen = new Set<string>()
  for (const ch of [...chapters].sort((a, b) => a.chapter - b.chapter)) {
    for (const c of ch.cards) {
      if (!c.id || !c.front || !c.back || seen.has(c.id)) {
        console.warn(`Skipping invalid or duplicate card in ${meta.id}`, c)
        continue
      }
      seen.add(c.id)
      const weight = (meta.weights?.[String(ch.chapter)] ?? 1) * (c.priority === 'low' ? LOW_PRIORITY_FACTOR : 1)
      cards.push({ ...c, tags: c.tags ?? [], topic: ch.topic, chapter: ch.chapter, weight })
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
    questions.push({ ...q, topic, weight: meta.weights?.[String(q.chapter)] ?? 1 })
  }

  return { ...meta, cards, practice: questions, topics, topicGroups: topicGroups.filter((g) => g.topics.length) }
}
