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

  /* Vocabulary decks (deck.json "kind": "vocab"): front is the word, back the definition or, without one, the translation. */
  /** Definition in the deck's language. */
  definition?: string
  /** Translation in the learner's language (Italian). */
  translation?: string
  /** Usage notes, traps, related forms. */
  notes?: string[]
  /** Example sentences in the deck's language. */
  examples?: string[]
  /** Pronunciation, e.g. "/ˈbælkəni/". */
  ipa?: string
  /** Grammatical gender, shown next to the word: "m", "f", "m pl", "f pl", "m/f". */
  gender?: string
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
  /** "vocab": cards are words, studied in a chosen direction, with speech. */
  kind?: 'vocab'
  /** BCP 47 language of the cards (e.g. "en-US"), used for speech. */
  lang?: string
  /** Review ladder; without it the deck uses the default (1 h → 1 day → 3 days). */
  schedule?: ScheduleConfig
  /**
   * What the high-yield filter is called and which chapters it covers (weight at least minWeight).
   * Without it the filter covers only the highest-weight chapters.
   */
  highYield?: { label: string; minWeight: number }
  /** The tags cards may use, with labels and the group they're shown in. */
  tags?: TagDef[]
  /** Direction a vocabulary deck starts in. */
  defaultDirection?: Direction
  /**
   * Whether cards show the translation next to the definition (default true; the user can switch it).
   * Decks without definitions always show it, since it's the meaning.
   */
  showTranslation?: boolean
  /** Every card needs at least this many examples (checked by `npm run deck:check`). */
  minExamples?: number
  /** Up to 3 letters shown in the deck's icon (e.g. "EN"), on a colour of this hue (0–360). */
  badge?: string
  hue?: number
}

export interface TagDef {
  id: string
  label: string
  group: string
}

/** deck.json "schedule". */
export interface ScheduleConfig {
  /** Delay after "Didn't know". */
  againMinutes: number
  /** Delay after "Knew it" at each step (days); the last one repeats. */
  days: number[]
  /** From this step on a card counts as mastered. */
  masteredStep: number
  /** Soft lapse: a miss at fromStep or above goes back `back` steps instead of to 0. */
  lapse?: { fromStep: number; back: number }
}

/** A review ladder in milliseconds. */
export interface Schedule {
  again: number
  /** Delay after "Knew it", indexed by the card's current step; the last one repeats. */
  delays: number[]
  masteredStep: number
  lapse?: { fromStep: number; back: number }
}

/**
 * Which side of a vocabulary card is shown first:
 * definition → word, word → meaning, or translation → word.
 */
export type Direction = 'definition' | 'word' | 'translation'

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

export interface Deck extends Omit<DeckMeta, 'schedule' | 'highYield'> {
  /** True when the deck's topics have different weights, so the high-yield filter means something. */
  hasHighYield: boolean
  /** Name of the high-yield filter ("High-yield topics" unless deck.json says otherwise). */
  highYieldLabel: string
  schedule: Schedule
  /** Directions this deck has data for (vocabulary decks only). */
  directions: Direction[]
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
  /** Cards flagged for fixing (bad description, wrong translation…). They don't affect scheduling. */
  flags?: Record<string, FlagState>
  /** Pronunciation scores per card (Say it). They don't affect scheduling. */
  pron?: Record<string, PronState>
  /** Running average score per sound, keyed by IPA ("θ", "æ"), across every scored recording. */
  sounds?: Record<string, SoundState>
}

export interface PronState {
  last: number
  best: number
  attempts: number
  at: number
}

export interface SoundState {
  /** Average accuracy (0–100) over about the last 20 times the sound came up. */
  avg: number
  n: number
  at: number
}

export interface FlagState {
  on: boolean
  /** When it was flagged or unflagged; the newest wins when merging. */
  at: number
  note?: string
}

export interface Filter {
  topics: string[]
  weakOnly: boolean
  /** Only the deck's most-tested topics (highest weight), without low-priority cards. */
  highYield: boolean
  /** Cards with any of these tags (empty: all). */
  tags: string[]
}

export type Mode = 'srs' | 'random'
