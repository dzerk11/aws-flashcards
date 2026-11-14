export interface Card {
  id: string
  topic: string
  /** Guide chapter number, used for ordering new cards. */
  chapter: number
  front: string
  back: string
  note?: string
  tags: string[]
  src?: string
}

export interface CardState {
  /** 0 = learning, 1 = passed once (1 h), 2 = passed twice (1 day), 3 = mastered */
  step: number
  dueAt: number
  seen: number
  right: number
  wrong: number
  lastAt: number
}

export interface DayStats {
  right: number
  wrong: number
}

export interface Progress {
  version: 1
  cards: Record<string, CardState>
  /** Keyed by local date, YYYY-MM-DD */
  days: Record<string, DayStats>
}

export interface Filter {
  topics: string[]
  numbersOnly: boolean
  weakOnly: boolean
}

export type Mode = 'srs' | 'random'
