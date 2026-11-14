// Flashcards API (Lambda behind an API Gateway HTTP API with a Cognito JWT authorizer).
// CloudFront sends /api/* here, so the browser calls the same origin and needs no CORS.
//
//   GET /api/decks             every deck with its cards (cards are never in the public bundle)
//   GET /api/progress/{deck}   the signed-in user's progress for one deck
//   PUT /api/progress/{deck}   replace it (last write wins; the client merges before saving)
//
// The authorizer has already checked the token's signature, expiry, issuer and audience.
// The email allowlist is checked again here as defence in depth (the user pool is shared).
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'

const decks = JSON.parse(readFileSync(new URL('./decks.json', import.meta.url), 'utf8'))
const decksGz = gzipSync(JSON.stringify(decks)).toString('base64')
const deckIds = new Set(decks.map((d) => d.meta.id))

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}))
const TABLE = process.env.TABLE_NAME
const ALLOWED = (process.env.ALLOWED_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)
// DynamoDB items are limited to 400 KB
const MAX_PROGRESS_BYTES = 350_000

const json = (statusCode, body, headers = {}) => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  body: JSON.stringify(body),
})

export const handler = async (event) => {
  const claims = event.requestContext?.authorizer?.jwt?.claims ?? {}
  const email = String(claims.email ?? '').toLowerCase()
  if (!claims.sub || !ALLOWED.includes(email)) return json(403, { error: 'Forbidden' })
  const userId = String(claims.sub)

  switch (event.routeKey) {
    case 'GET /api/decks': {
      const gzip = /\bgzip\b/.test(event.headers?.['accept-encoding'] ?? '')
      if (!gzip) return json(200, decks)
      return {
        statusCode: 200,
        headers: { 'content-type': 'application/json', 'content-encoding': 'gzip', 'cache-control': 'private, no-store' },
        isBase64Encoded: true,
        body: decksGz,
      }
    }

    case 'GET /api/progress/{deck}': {
      const deck = event.pathParameters?.deck
      if (!deckIds.has(deck)) return json(404, { error: 'Unknown deck' })
      const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { userId, deck } }))
      return {
        statusCode: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        body: Item?.data ?? JSON.stringify({ version: 1, cards: {}, days: {} }),
      }
    }

    case 'PUT /api/progress/{deck}': {
      const deck = event.pathParameters?.deck
      if (!deckIds.has(deck)) return json(404, { error: 'Unknown deck' })
      const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '')
      if (Buffer.byteLength(raw) > MAX_PROGRESS_BYTES) return json(413, { error: 'Progress too large' })
      let data
      try {
        data = JSON.parse(raw)
      } catch {
        return json(400, { error: 'Invalid JSON' })
      }
      if (data?.version !== 1 || typeof data.cards !== 'object' || data.cards === null || typeof (data.days ?? {}) !== 'object') {
        return json(400, { error: 'Not a progress object' })
      }
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: { userId, deck, data: JSON.stringify({ version: 1, cards: data.cards, days: data.days ?? {} }), updatedAt: new Date().toISOString() },
        }),
      )
      return json(200, { ok: true })
    }

    default:
      return json(404, { error: 'Not found' })
  }
}
