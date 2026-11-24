import { api } from './api'
import { authEnabled } from './auth'

// The AI sentence check (api/check.mjs): one sentence with a card's word, judged by an AI model on Bedrock.

export interface CheckResult {
  verdict: 'correct' | 'almost' | 'wrong'
  /** Whether the sentence contains the card's word. */
  usesWord: boolean
  /** The sentence with the fewest changes that make it right. */
  corrected: string
  /** How a native speaker would say it; empty when the corrected one is already natural. */
  natural: string
  explanation: string
}

export const MAX_SENTENCE = 300

/** Only the deployed app has the API. In local development a stub answers, to try the screen. */
const stub = import.meta.env.DEV && !authEnabled
export const checkAvailable = authEnabled || stub

export async function checkSentence(deckId: string, cardId: string, sentence: string): Promise<CheckResult> {
  if (stub) {
    await new Promise((r) => setTimeout(r, 700))
    return {
      verdict: 'almost',
      usesWord: true,
      corrected: sentence.replace(/\s*$/, ''),
      natural: '',
      explanation: 'Local stub: the real check runs only on the deployed app.',
    }
  }
  const res = await api(`/api/check/${encodeURIComponent(deckId)}`, { method: 'POST', body: JSON.stringify({ cardId, sentence }) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error ?? `The check failed (${res.status})`)
  return data as CheckResult
}
