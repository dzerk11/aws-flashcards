// Flashcards API (Lambda behind an API Gateway HTTP API with a Cognito JWT authorizer).
// CloudFront sends /api/* here, so the browser calls the same origin and needs no CORS.
//
// DynamoDB is the only home of a user's progress. Browsers never keep their own copy: they
// send each answer as an operation and show what the server returns.
//
//   GET  /api/decks                 every deck with its cards (cards are never in the public bundle)
//   GET  /api/progress/{deck}       the signed-in user's progress for one deck
//   POST /api/progress/{deck}/ops   apply operations (answer, undo, reset); returns the new progress
//   PUT  /api/progress/{deck}       merge a whole progress object in (import, or a one-time migration
//                                   of an old browser copy); newest answer per card wins
//   GET  /api/source/{deck}/{page}  one page of the deck's source (e.g. the study guide) as a PNG,
//                                   read from a private bucket
//   POST /api/check/{deck}          { cardId, sentence }: an AI model judges a sentence written with the
//                                   card's word (vocabulary decks; see check.mjs)
//   POST /api/speak                 { lang, parts, rate }: verb forms read by Amazon Polly as MP3, with
//                                   hints so "address" (verb) and "read" (past) sound right (speak.mjs)
//   POST /api/pronounce/{deck}      { audio (base64 WAV), cardId?, example?, text? }: the recording scored
//                                   sound by sound by Azure Pronunciation Assessment (pronounce.mjs)
//
// The authorizer has already checked the token's signature, expiry, issuer and audience.
// The email allowlist is checked again here as defence in depth (the user pool is shared).
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { applyOps, emptyProgress, isProgress, mergeProgress } from './progress.mjs'
import { CheckError, MAX_SENTENCE, checkSentence } from './check.mjs'
import { SpeakError, buildSsml, synthesize } from './speak.mjs'
import { LANGS, MAX_AUDIO_BYTES, PronounceError, assess, checkWav, referenceText } from './pronounce.mjs'

const decks = JSON.parse(readFileSync(new URL('./decks.json', import.meta.url), 'utf8'))
const decksGz = gzipSync(JSON.stringify(decks)).toString('base64')
const deckIds = new Set(decks.map((d) => d.meta.id))
// Vocabulary cards by deck and id, for the sentence check.
const vocabCards = new Map(
  decks
    .filter((d) => d.meta.kind === 'vocab')
    .map((d) => [d.meta.id, new Map(d.chapters.flatMap((ch) => ch.cards).map((c) => [c.id, c]))]),
)

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}))
const TABLE = process.env.TABLE_NAME
const s3 = new S3Client({})
const SOURCE_BUCKET = process.env.SOURCE_BUCKET
const sourcePages = new Map(decks.map((d) => [d.meta.id, d.meta.source?.pages ?? 0]))
const ALLOWED = (process.env.ALLOWED_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)
// DynamoDB items are limited to 400 KB
const MAX_BYTES = 350_000
const MAX_OPS = 500

const json = (statusCode, body, headers = {}) => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
})

function readBody(event, max = MAX_BYTES) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '')
  if (Buffer.byteLength(raw) > max) return { error: json(413, { error: 'Request too large' }) }
  try {
    return { data: JSON.parse(raw) }
  } catch {
    return { error: json(400, { error: 'Invalid JSON' }) }
  }
}

/**
 * Read-modify-write with optimistic locking: two devices saving at the same moment
 * never lose each other's changes. `change` receives { progress, applied } and mutates nothing.
 */
async function update(userId, deck, change) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { userId, deck }, ConsistentRead: true }))
    const current = { progress: Item ? JSON.parse(Item.data) : emptyProgress(), applied: Item?.applied ?? [] }
    const next = change(current)
    const data = JSON.stringify(next.progress)
    if (Buffer.byteLength(data) > MAX_BYTES) return json(413, { error: 'Progress too large' })
    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: { userId, deck, data, applied: next.applied, updatedAt: new Date().toISOString() },
          ...(Item
            ? { ConditionExpression: 'updatedAt = :prev', ExpressionAttributeValues: { ':prev': Item.updatedAt } }
            : { ConditionExpression: 'attribute_not_exists(userId)' }),
        }),
      )
      return json(200, data)
    } catch (e) {
      if (e?.name !== 'ConditionalCheckFailedException') throw e
      console.warn('Concurrent progress update, retrying', { deck, attempt })
    }
  }
  return json(409, { error: 'Too many concurrent updates, try again' })
}

/** Must match scripts/render-source.sh: <deck>/p017.png */
const sourceKey = (deck, page) => `${deck}/p${String(page).padStart(3, '0')}.png`

export const handler = async (event) => {
  const claims = event.requestContext?.authorizer?.jwt?.claims ?? {}
  const email = String(claims.email ?? '').toLowerCase()
  if (!claims.sub || !ALLOWED.includes(email)) return json(403, { error: 'Forbidden' })
  const userId = String(claims.sub)

  if (event.routeKey === 'GET /api/decks') {
    const gzip = /\bgzip\b/.test(event.headers?.['accept-encoding'] ?? '')
    if (!gzip) return json(200, decks)
    return {
      statusCode: 200,
      headers: { 'content-type': 'application/json', 'content-encoding': 'gzip', 'cache-control': 'private, no-store' },
      isBase64Encoded: true,
      body: decksGz,
    }
  }

  if (event.routeKey === 'POST /api/speak') {
    const { data, error } = readBody(event)
    if (error) return error
    try {
      const audio = await synthesize(buildSsml(data))
      return {
        statusCode: 200,
        // The same request always gives the same audio; the browser keeps its own copy too.
        headers: { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=31536000' },
        isBase64Encoded: true,
        body: audio.toString('base64'),
      }
    } catch (e) {
      if (e instanceof SpeakError) return json(e.status, { error: e.message })
      throw e
    }
  }

  const deck = event.pathParameters?.deck
  if (!deckIds.has(deck)) return json(404, { error: 'Unknown deck' })

  if (event.routeKey === 'GET /api/source/{deck}/{page}') {
    const page = Number(event.pathParameters?.page)
    if (!Number.isInteger(page) || page < 1 || page > sourcePages.get(deck)) return json(404, { error: 'No such page' })
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket: SOURCE_BUCKET, Key: sourceKey(deck, page) }))
      return {
        statusCode: 200,
        // The page never changes for a given deck version; let the browser keep it for a week.
        headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=604800' },
        isBase64Encoded: true,
        body: Buffer.from(await obj.Body.transformToByteArray()).toString('base64'),
      }
    } catch (e) {
      if (e?.name === 'NoSuchKey') return json(404, { error: 'Page not uploaded' })
      throw e
    }
  }

  switch (event.routeKey) {
    case 'GET /api/progress/{deck}': {
      const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { userId, deck }, ConsistentRead: true }))
      return json(200, Item?.data ?? JSON.stringify(emptyProgress()))
    }

    case 'POST /api/progress/{deck}/ops': {
      const { data, error } = readBody(event)
      if (error) return error
      const ops = data?.ops
      if (!Array.isArray(ops) || ops.length > MAX_OPS || !ops.every((o) => typeof o?.opId === 'string')) {
        return json(400, { error: 'Expected { ops: [...] }' })
      }
      return update(userId, deck, ({ progress, applied }) => applyOps(progress, applied, ops))
    }

    case 'PUT /api/progress/{deck}': {
      const { data, error } = readBody(event)
      if (error) return error
      if (!isProgress(data)) return json(400, { error: 'Not a progress object' })
      return update(userId, deck, ({ progress, applied }) => ({ progress: mergeProgress(progress, data), applied }))
    }

    case 'POST /api/check/{deck}': {
      const cards = vocabCards.get(deck)
      if (!cards) return json(404, { error: 'This deck has no sentence check' })
      const { data, error } = readBody(event)
      if (error) return error
      const card = cards.get(data?.cardId)
      const sentence = typeof data?.sentence === 'string' ? data.sentence.trim() : ''
      if (!card) return json(404, { error: 'Unknown card' })
      if (!sentence || sentence.length > MAX_SENTENCE) {
        return json(400, { error: `Write a sentence of up to ${MAX_SENTENCE} characters` })
      }
      try {
        return json(200, await checkSentence(card, sentence, decks.find((d) => d.meta.id === deck).meta.lang))
      } catch (e) {
        if (e instanceof CheckError) return json(e.status, { error: e.message })
        throw e
      }
    }

    case 'POST /api/pronounce/{deck}': {
      const meta = decks.find((d) => d.meta.id === deck).meta
      if (!LANGS.has(meta.lang)) return json(404, { error: 'Pronunciation scoring is only for English (US) decks' })
      // Base64 makes the audio a third bigger, plus a little JSON around it.
      const { data, error } = readBody(event, Math.ceil(MAX_AUDIO_BYTES * 1.4) + 4096)
      if (error) return error
      try {
        let card
        if (data?.cardId !== undefined) {
          card = vocabCards.get(deck)?.get(data.cardId)
          if (!card) return json(404, { error: 'Unknown card' })
        }
        const reference = referenceText(card, data)
        const wav = Buffer.from(typeof data?.audio === 'string' ? data.audio : '', 'base64')
        checkWav(wav)
        return json(200, await assess(wav, reference, meta.lang))
      } catch (e) {
        if (e instanceof PronounceError) return json(e.status, { error: e.message })
        throw e
      }
    }

    default:
      return json(404, { error: 'Not found' })
  }
}
