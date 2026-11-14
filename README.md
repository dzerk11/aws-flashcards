# SAA Cards

Flashcards for the AWS Certified Solutions Architect – Associate (SAA-C03) exam, with spaced repetition and a random mode. It has 516 cards built from the SAA-C03 Study Guide (slides v49, checked against the exam guide).

## Run

```bash
npm install
npm run dev
```

Open the URL Vite prints (http://localhost:5173 by default). Add `?dev=1` to get a dev clock that jumps ahead 10 min, 1 h or 1 day, which is useful for testing the intervals.

## How it works

**Spaced repetition** (Study button)

| Answer | Next time the card is due |
| --- | --- |
| Didn't know | in 10 minutes, and the card goes back to the start |
| Knew it (1st time) | in 1 hour |
| Knew it (2nd time) | in 1 day |
| Knew it (3rd+ time) | in 3 days (counted as "mastered") |

Due cards come first (most overdue first), then new cards in chapter order. When nothing is due, you can "Study ahead" or switch to Random. The intervals are constants in `src/lib/scheduler.ts`.

**Random mode** draws uniformly from the filtered cards and avoids the last 10 it showed. A "Didn't know" in random mode also puts the card back to 10 minutes, so mistakes feed the SRS queue. A "Knew it" only updates the stats.

**Filters** (Home): topics, *Numbers only* (limits, throughput, timeouts, retention) and *Weak cards* (missed at least as often as known).

**Keys:** `Space` reveal · `←`/`J` didn't know · `→`/`K` knew it · `U` undo · `Esc` home. On a phone, swipe the revealed card right or left.

## Your progress

Progress is saved in the browser's localStorage under `saa-cards:progress:v1`. It stores only card IDs and stats, so editing the card text keeps your progress. Use **Stats → Export** to back it up or to move it to another browser, and **Import** to restore it.

## Cards

The cards are in `src/data/cards/NN-topic.json`, one file per guide chapter:

```json
{ "chapter": 6, "topic": "S3", "cards": [
  { "id": "s3-030", "front": "S3 request rate per prefix?",
    "back": "3,500 PUT/COPY/POST/DELETE and 5,500 GET/HEAD per second per prefix.",
    "note": "optional exam hint", "tags": ["numbers"], "src": "Guide p.52" }
]}
```

The tags are `numbers`, `vs` (X versus Y) and `changed` (newer than the slides). Run `npm run deck:check` after editing. It validates the schema, unique IDs and duplicate questions, and prints the counts.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm test` | Scheduler unit tests (Vitest) |
| `npm run deck:check` | Validate the card files |
| `npm run build` | Type-check and build to `dist/` |

## Moving to AWS later

1. **Static hosting:** `npm run build`, upload `dist/` to a private S3 bucket, and put CloudFront in front of it with Origin Access Control. The app has no backend and uses hash routing, so no rewrite rules are needed. At this point stats are still per browser.
2. **Synced stats:** implement `ProgressStore` (`src/lib/store.ts`) as an `ApiStore` that calls API Gateway → Lambda → DynamoDB (one item per user, `PK = userId`, holding the `Progress` JSON, which stays far below 400 KB). Add Cognito User Pools for sign-in with a JWT authorizer on the API, and swap the store in `src/lib/app.ts`.
