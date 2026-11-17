# Flashcards

A private flashcard app with spaced repetition and a random mode, for anything you're learning. Each subject is a **deck** with its own topics, progress and stats. The first deck is AWS Solutions Architect – Associate (SAA-C03): 524 cards and 120 exam-style practice questions built from the SAA-C03 Study Guide (slides v49, checked against the exam guide).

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

Due cards come first (most overdue first), then new cards picked at random, weighted by how often their topic shows up in the exam (see `weights` below), so topics mix and high-yield ones come first. When nothing is due, you can "Study ahead" or switch to Random. The intervals are constants in `src/lib/scheduler.ts`.

**Random mode** draws uniformly from the filtered cards and avoids the last 10 it showed. A "Didn't know" in random mode also puts the card back to 10 minutes, so mistakes feed the SRS queue. A "Knew it" only updates the stats.

**Daily pace** (Home): how many new cards a day it takes to see the whole deck two days before the exam (`PACE_BUFFER_DAYS`), and how many you've started today.

**Exam practice** (Home → *Scenario questions*): exam-style questions, each a short scenario with 4–5 options and one or two right answers ("Select TWO"). Options are shuffled. After *Check answer*, every option says why it's right or wrong, with a button for the guide page. Unanswered questions come first, then the ones you missed last time, weighted by topic like the cards; the topic filter applies. Keys: `1`–`5` choose, `Enter` check / next, `G` guide page. Practice results are stored with your progress but kept apart from card stats.

**Browse cards** (Home): every card of a topic as a list, with answers (switch them off to quiz yourself), your status on each (not seen, learning, mastered, weak), and a search across all topics. Tap a card for its Why and its guide page.

**Filters** (Home): *Topics* (opens a picker, grouped if the deck defines groups), *High-yield topics* (only the deck's highest-weight topics, without low-priority cards; it also applies to practice questions) and *Weak cards* (missed at least as often as known). **Change deck** appears once there is more than one deck.

**On the flipped card:** the answer, a short **Why** (the reasoning, and how the exam tests it), and a button with the page it comes from (for example *Guide p.17*). The button opens that page of the study guide in a popup, with arrows for the neighbouring pages and tap to zoom.

**Keys:** `Space` flip (both ways; tapping the card also flips it) · `←`/`J` didn't know · `→`/`K` knew it · `U` undo · `G` source page · `Esc` home. On a phone, swipe the revealed card right or left.

## Your progress

On the live site **the server is the only copy of your progress** (DynamoDB). The browser never keeps its own copy, so devices can't drift apart:

- Each answer is sent as a small operation (`answer`, `undo`, `practice` or `reset`, each with a unique ID) to `POST /api/progress/{deck}/ops`. The server applies it and returns the new progress, which the app shows.
- Answers that haven't reached the server yet wait in a small **outbox** in the browser (`flashcards:outbox:<deck>`). They're resent automatically (on focus, when back online, every 30 s) and removed once the server confirms them. The server ignores operation IDs it has already applied, so resending is always safe.
- Answers from several devices add up: the newest answer per card wins, and the day counts include every answer once.
- The header shows **Saved**, **Saving…** or **N not saved**; click it to retry.

**Stats → Export** downloads the current deck's progress; **Import** merges a file into your account. Locally (`npm run dev`, no sign-in) progress lives only in the browser.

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
- `source` (`{ "label": "Guide", "pages": 151 }`) names the document cards cite as `"src": "Guide p.17"`, so the flipped card can show that page (see *Source pages* below).
- `weights` (`{ "1": 3, "13": 1 }`, by chapter number, default 1) says how often a topic shows up in the exam. New cards in Study, and all cards in Random, are picked in proportion to their weight, so high-yield topics come first while the rest still appear. Cards due for review are never affected.

A chapter file:

```json
{ "chapter": 1, "topic": "Greetings", "cards": [
  { "id": "greet-001", "front": "Good evening", "back": "Bonsoir",
    "why": "optional: the reasoning behind the answer",
    "note": "optional hint", "tags": [], "src": "optional source" }
  , { "id": "greet-002", "front": "...", "back": "...", "priority": "low" }
]}
```

Practice questions live in `src/data/decks/<deck-id>/practice/*.json`:

```json
{ "questions": [
  { "id": "pq-s3-01", "chapter": 6, "q": "A company stores log files…",
    "options": [ { "text": "Lifecycle rule: …", "why": "Right. …" }, { "text": "…", "why": "Wrong. …" } ],
    "answer": [0], "src": "Guide p.50", "cards": ["s3-023"] }
]}
```

`answer` lists the right option indexes (two for "Select TWO"). `cards` links related card ids. `deck:check` validates them too.

`"priority": "low"` marks a card that's rarely worth drilling: it's picked 70% less often. Card `id`s must be unique within a deck and must not change, because progress is keyed by them. Run `npm run deck:check` after editing: it validates every deck (schema, unique IDs, duplicate questions, groups) and prints the counts. Then `npm run deploy`.

### Source pages

The pages of a deck's source PDF are images in a **private** bucket, never in the app bundle or in git:

```bash
scripts/render-source.sh aws-saa ~/Downloads/AWS-SAA-C03-Study-Guide.pdf   # → sources/aws-saa/p001.png …
npm run deploy                                                              # uploads sources/ to the bucket
```

The API serves them at `GET /api/source/{deck}/{page}` to signed-in users only. Locally, Vite serves the same URL from `sources/`.

## Architecture (AWS, eu-west-1)

```
Browser ── https://flashcards.zattra.dev ── CloudFront ─┬─ /*      → S3 (private, OAC): the app shell only
                                                       └─ /api/*  → API Gateway HTTP API
                                                                       └─ JWT authorizer (Cognito)
                                                                       └─ Lambda flashcards-api
                                                                             ├─ GET /api/decks          (cards bundled in the Lambda)
                                                                             ├─ GET /api/progress/{deck}         → DynamoDB flashcards-progress
                                                                             ├─ POST /api/progress/{deck}/ops    (answers, undo, practice, reset)
                                                                             ├─ PUT /api/progress/{deck}         (merge: import / migration)
                                                                             └─ GET /api/source/{deck}/{page}    → S3 (private): source page images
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
| `npm test` | Unit tests (Vitest for the app, `node --test` for the API logic) |
| `npm run deck:check` | Validate the decks |
| `npm run build` | Type-check and build to `dist/` |
| `npm run deploy` | Deploy everything: stack, API code + decks, web app, cache invalidation |

`npm run deploy` needs the AWS CLI with credentials for the account. To allow another email, add it to `ALLOWED_EMAILS` in `infra/config.env` **and** to the nestboard pre sign-up Lambda's `ALLOWED_EMAILS`, then deploy.

## Costs and upkeep

At personal scale it costs close to nothing: everything is pay-per-request and inside the free tiers, and the hosted zone and certificate are shared with nestboard. Every couple of years AWS deprecates the Lambda Node.js runtime; bump `Runtime` in the template and redeploy. To remove everything: `aws cloudformation delete-stack --stack-name flashcards`. Empty the bucket first. The progress table is kept on purpose (`DeletionPolicy: Retain`).
