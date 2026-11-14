# Flashcards

A private flashcard app with spaced repetition and a random mode, for anything you're learning. Each subject is a **deck** with its own topics, progress and stats. The first deck is AWS Solutions Architect – Associate (SAA-C03): 516 cards built from the SAA-C03 Study Guide (slides v49, checked against the exam guide).

Live at **https://flashcards.zattra.dev**, behind Google sign-in. Only the emails on the allowlist can get in.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints. Locally there is no sign-in: the decks are read straight from `src/data/decks` and progress stays in the browser. Add `?dev=1` for a dev clock that jumps ahead 10 min, 1 h or 1 day, useful for testing the intervals.

## How it works

**Spaced repetition** (Study button)

| Answer | Next time the card is due |
| --- | --- |
| Didn't know | in 10 minutes, and the card goes back to the start |
| Knew it (1st time) | in 1 hour |
| Knew it (2nd time) | in 1 day |
| Knew it (3rd+ time) | in 3 days (counted as "mastered") |

Due cards come first (most overdue first), then new cards in random order, so topics mix. When nothing is due, you can "Study ahead" or switch to Random. The intervals are constants in `src/lib/scheduler.ts`.

**Random mode** draws uniformly from the filtered cards and avoids the last 10 it showed. A "Didn't know" in random mode also puts the card back to 10 minutes, so mistakes feed the SRS queue. A "Knew it" only updates the stats.

**Filters** (Home): *Topics* (opens a picker, grouped if the deck defines groups) and *Weak cards* (missed at least as often as known). **Change deck** appears once there is more than one deck.

**Keys:** `Space` reveal · `←`/`J` didn't know · `→`/`K` knew it · `U` undo · `Esc` home. On a phone, swipe the revealed card right or left.

## Your progress

Progress is kept per deck. On the live site it syncs through the API to DynamoDB, so your phone and laptop share it, with a copy in the browser as a fallback. When two devices disagree, each card keeps its most recent answer. Locally it lives only in the browser (`flashcards:progress:<deck>`). **Stats → Export / Import** backs up the current deck.

## Decks and cards

Each deck is a folder in `src/data/decks/<deck-id>/`:

```
src/data/decks/french/
  deck.json          { "id": "french", "name": "French", "subtitle": "B1 vocabulary" }
  01-greetings.json  one file per chapter/topic
  02-food.json
```

`deck.json` fields:
- `id` (must match the folder name) and `name` are required.
- `subtitle` is optional.
- `examDate` (for example `"2026-11-20T09:00:00"`) shows a countdown on the home screen.
- `groups` (`[{ "name": "...", "chapters": [1, 3] }]`) groups topics in the picker.

A chapter file:

```json
{ "chapter": 1, "topic": "Greetings", "cards": [
  { "id": "greet-001", "front": "Good evening", "back": "Bonsoir",
    "note": "optional hint", "tags": [], "src": "optional source" }
]}
```

Card `id`s must be unique within a deck and must not change, because progress is keyed by them. Run `npm run deck:check` after editing: it validates every deck (schema, unique IDs, duplicate questions, groups) and prints the counts. Then `npm run deploy`.

## Architecture (AWS, eu-west-1)

```
Browser ── https://flashcards.zattra.dev ── CloudFront ─┬─ /*      → S3 (private, OAC): the app shell only
                                                       └─ /api/*  → API Gateway HTTP API
                                                                       └─ JWT authorizer (Cognito)
                                                                       └─ Lambda flashcards-api
                                                                             ├─ GET /api/decks          (cards bundled in the Lambda)
                                                                             └─ GET|PUT /api/progress/{deck} → DynamoDB flashcards-progress
Sign-in: Cognito user pool (shared with nestboard), Google only, PKCE.
         The pool's pre sign-up Lambda only lets allowlisted emails create an account;
         the API Lambda checks the email again.
```

- The cards are **never** in the public bundle. Builds with Cognito settings replace the local deck loader with a stub (`vite.config.ts`), and the deploy script refuses to publish if card text shows up in `dist/`.
- Everything except the user pool is in `infra/template.yaml` (CloudFormation stack `flashcards`). The settings are in `infra/config.env`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server (no sign-in, local decks) |
| `npm test` | Unit tests (Vitest) |
| `npm run deck:check` | Validate the decks |
| `npm run build` | Type-check and build to `dist/` |
| `npm run deploy` | Deploy everything: stack, API code + decks, web app, cache invalidation |

`npm run deploy` needs the AWS CLI with credentials for the account. To allow another email, add it to `ALLOWED_EMAILS` in `infra/config.env` **and** to the nestboard pre sign-up Lambda's `ALLOWED_EMAILS`, then deploy.

## Costs and upkeep

At personal scale it costs close to nothing: everything is pay-per-request and inside the free tiers, and the hosted zone and certificate are shared with nestboard. Every couple of years AWS deprecates the Lambda Node.js runtime; bump `Runtime` in the template and redeploy. To remove everything: `aws cloudformation delete-stack --stack-name flashcards`. Empty the bucket first. The progress table is kept on purpose (`DeletionPolicy: Retain`).
