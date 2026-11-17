export interface Card {
  id: string
  topic: string
  /** Chapter (file) number inside the deck, used for ordering new cards. */
  chapter: number
  front: string
  back: string
  /** Why the answer is what it is: the reasoning, and how the exam tests it. */
  why?: string
  note?: string
  tags: string[]
  src?: string
  /** "low": rarely asked; picked less often. */
  priority?: 'low'
  /** Relative chance of being picked as a new or random card (topic weight × priority). */
  weight: number
  /** In one of the deck's most-tested topics (highest weight) and not low priority. */
  highYield: boolean
}

/** One chapter file: src/data/decks/<deck>/NN-topic.json */
export interface ChapterFile {
  chapter: number
  topic: string
  cards: Omit<Card, 'topic' | 'chapter' | 'weight' | 'highYield'>[]
}

/** src/data/decks/<deck>/deck.json */
export interface DeckMeta {
  id: string
  name: string
  subtitle?: string
  /** ISO local date-time; shows a countdown on the home screen. */
  examDate?: string
  /**
   * The document cards cite as "<label> p.<n>" (e.g. "Guide p.17"). Its pages are rendered with
   * scripts/render-source.sh and served by the API, so a flipped card can show the page.
   */
  source?: { label: string; pages: number }
  /** How often each chapter's topic shows up in the exam, keyed by chapter number (default 1). */
  weights?: Record<string, number>
  /** Optional grouping of chapters for the topic picker. */
  groups?: { name: string; chapters: number[] }[]
}

/** One exam-style question: a scenario with 4–5 options, one or two of them right. */
export interface PracticeQuestionData {
  id: string
  /** Chapter (topic) the question belongs to, as in the chapter files. */
  chapter: number
  q: string
  /** Each option explains why it is right or wrong. */
  options: { text: string; why: string }[]
  /** Indexes of the right options (two for "choose two" questions). */
  answer: number[]
  src?: string
  /** Related card ids. */
  cards?: string[]
}

/** src/data/decks/<deck>/practice/NN-topic.json */
export interface PracticeFile {
  questions: PracticeQuestionData[]
}

export interface PracticeQuestion extends PracticeQuestionData {
  topic: string
  /** Relative chance of being picked, from the chapter's exam weight. */
  weight: number
  /** In one of the deck's most-tested topics (highest weight). */
  highYield: boolean
}

/** What the API (or the local loader) returns for each deck. */
export interface DeckBundle {
  meta: DeckMeta
  chapters: ChapterFile[]
  practice?: PracticeFile[]
}

export interface TopicGroup {
  name: string
  topics: string[]
}

export interface Deck extends DeckMeta {
  /** True when the deck's topics have different weights, so the high-yield filter means something. */
  hasHighYield: boolean
  cards: Card[]
  practice: PracticeQuestion[]
  topics: string[]
  topicGroups: TopicGroup[]
}

export interface CardState {
  /** 0 = learning, 1 = passed once (1 h), 2 = passed twice (1 day), 3 = mastered */
  step: number
  dueAt: number
  seen: number
  right: number
  wrong: number
  lastAt: number
  /** When the card was first answered (missing on cards first answered before this was tracked). */
  firstAt?: number
}

export interface DayStats {
  right: number
  wrong: number
}

/** Results of one practice question. */
export interface PracticeState {
  seen: number
  right: number
  wrong: number
  lastAt: number
  /** Whether the latest attempt was right. */
  last: boolean
}

/** Progress for one deck. */
export interface Progress {
  version: 1
  cards: Record<string, CardState>
  /** Keyed by local date, YYYY-MM-DD */
  days: Record<string, DayStats>
  /** Practice question results, keyed by question id. Separate from cards and daily stats. */
  practice?: Record<string, PracticeState>
}

export interface Filter {
  topics: string[]
  weakOnly: boolean
  /** Only the deck's most-tested topics (highest weight), without low-priority cards. */
  highYield: boolean
}

export type Mode = 'srs' | 'random'
