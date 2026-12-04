# Flashcards

A private flashcard app with spaced repetition and a random mode, for anything you're learning. Each subject is a **deck** with its own topics, progress and stats:

- **AWS Solutions Architect – Associate** (SAA-C03): 524 cards and 120 exam-style practice questions built from the SAA-C03 Study Guide (slides v49, checked against the exam guide).
- **English** (towards C1, American English): 1,256 words and sentences by urgency (Core, High, Medium, Low, Passive): 753 from WordTheme's 740 words (a few split into one card per meaning), 275 added by hand (idioms, phrasal verbs, everyday phrases and informal American slang) and 228 from my own mistakes (Tags → *My mistakes*), with definitions, Italian translations, notes, examples, General American IPA and tags.
- **French** (A1 → B2): 840 words imported from WordTheme, by level, with Italian translations, notes and examples.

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

**Browse** (header, or the tab bar on a phone): every card of a topic, or *All*, as a list, with answers (switch them off to quiz yourself), your status on each (not seen, learning, mastered, weak), and a search across all topics. *Tags* narrows the list to cards with any of the picked tags (kept per deck, separate from the study filters); topic counts follow it. Tap a card for its Why and its guide page.

**Filters** (Home → Focus on): *Topics* / *Levels* (a picker, grouped if the deck defines groups; for AWS it also holds the *High-yield topics only* switch: the highest-weight topics without low-priority cards, also applied to practice questions), *Tags*, and *Only weak cards* (missed at least as often as known). The **deck menu** (top left: the deck's icon and name) switches decks; each keeps its own progress. **Study / Browse / Stats** (plus **Verbs** on a language deck) are in the header, and in a tab bar at the bottom on a phone.

**On the flipped card:** the answer, a short **Why** (the reasoning, and how the exam tests it), and a button with the page it comes from (for example *Guide p.17*). The button opens that page of the study guide in a popup, with arrows for the neighbouring pages and tap to zoom.

**Keys:** `Space` flip (both ways; tapping the card also flips it) · `←`/`J` didn't know · `→`/`K` knew it · `U` undo · `G` source page · `Esc` home. A study session has the whole screen: no app header, no hints and no stats (counts, progress bars and card status stay on Home, Browse and Stats); there is no Show answer button: tap the card to turn it (a quiet line at the bottom says so, in the same slot where *Didn't know* / *Knew it* then appear, so nothing moves). On a phone the card fills the screen and the answer buttons sit at the bottom under the thumb, with a short vibration on each answer where the phone supports it; on a computer the ⌨ button in the top bar lists the keys.

### Vocabulary decks (English, French)

Decks with `"kind": "vocab"` in `deck.json` study words:

- **Direction** (Home → Card and voice → Show first): *Translation → word* (the Italian first, as in WordTheme: say the word, use it in a sentence, then turn) or *Word → meaning*. The English description is never the cue; it's on the back. *Definition → word* exists only for a deck with descriptions and no translations. Words in the definition shown on the front are blanked out, since many definitions mention the word.
- **Card and voice** (Home → Card): *Show first*, *Italian translation* (off by default for English via `"showTranslation": false` in deck.json; always shown in French, where it is the meaning), *Say the word when the card turns*, speed and voice. The back shows the word and translation, then the meaning with its notes right under it (smaller, grey: the notes often finish the meaning, such as a figurative sense, the register or a trap). The examples wait behind a tab, *Meaning | Examples* (`E` switches to them and back); in French, which has no definitions, the Italian note is always shown and an *Examples* button opens the examples below it. On short phone screens (under 760 px tall) the text is a little tighter so the back still fits; only the few words with 6–7 notes need a short scroll there.
- **Listening**: the word is said when the card turns, and every text in the deck's language has a 🔊 to play it again: the word, the definition and each example. It uses the device's own voices (Google's on Android), chosen in Card and voice. English is read with an American (en-US) voice. Keys: `S` the word, `Shift+S` the definition.
- **Flag** (`F`, on the back of the card or in Browse): marks a card to fix later (bad description, wrong translation…) with an optional note. It doesn't affect scheduling. *Browse → Flagged* lists them across topics, and *Copy flagged* copies them as JSON to paste to Claude for fixing.
- **Tags** (Home → Tags): study only, say, phrasal verbs, work words, false friends or a hard American sound (`th`, flap t, /æ ʌ ɑ/…). Cards with any picked tag are included. Together with the levels (Home → Levels: tick Core and High for the C1 essentials), these are the study "modes".
- **Try a sentence** (language decks only): tap the round 🎤 in the card's bottom-right corner and a panel slides up over the lower half of the card and starts listening; say one sentence with the word, and tap the 🎤 when you're done, or just stay quiet for 3 seconds; then it is checked. Pauses shorter than that don't end it: Chrome ends its recognition after any short pause, so the panel quietly starts a new take and adds its words (dropping the repeats Chrome on Android sends; `src/lib/dictation.ts`). If nothing is said, it stops after 8 seconds; a session never runs longer than a minute. Tap the 🎤 again for a new attempt, which replaces the text. You can also type in the panel and press Enter; `C` opens it to type; ✕, `Esc` or a tap anywhere outside the panel closes it (that tap only closes it: it doesn't also turn or answer the card), and a new card closes it too. An an AI model on Amazon Bedrock answers *Correct* / *Almost* / *Not quite*, with a corrected sentence, a more natural one when it helps, and a one-line explanation (in English for English, in Italian for French). The API looks the card up itself (`POST /api/check/{deck}`, `api/check.mjs`, Bedrock Converse with a JSON schema); sentences are capped at 300 characters. The model is `CHECK_MODEL` in `infra/config.env`: Kimi K3.1 (`global.moonshotai.kimi-k3.1`), which needs no sign-up form and was the best of the open models at Italian learners' traps such as *eventually* / *eventualmente*. A Claude model (`anthropic.claude-haiku-5-5`) works too once the account has Anthropic access. Locally (no API) a stub answers, to try the screen.
- **Words with slots**: `[something]` / `[somebody]` show without brackets in a light italic. Verb forms have a colour of their own, always the same: *doing* teal, *to do* violet (`src/lib/headword.ts`). Cards with a verb pattern carry the `ing-form` / `to-infinitive` tags (Tags → Verb pattern), set by the importer from the word and its "Pattern: … + -ing" notes, and show a matching *+ -ing* / *+ to do* label on the back.
- **Review ladder**: 10 min after a miss, then 1 day → 3 days → 1 week → 2 weeks → 1 month → 3 months; mastered from 2 weeks. A miss on a word at 1 week or more only drops it two steps (it comes back in 10 minutes, then resumes from there), so one slip doesn't throw away months.

### Say it: pronunciation scoring (English)

Home → **Say it** (US English decks): read a word, one of its example sentences, or your own text (up to 30 seconds), and **Azure Speech Pronunciation Assessment** scores the recording against what you meant to say, sound by sound. It doesn't guess words the way speech-to-text does, so a "warm" said like "worm" shows up as a low /ɔ/ instead of the word "worm".

- 🔊 plays the Polly model (normal or 0.7×), 🎤 records (`Space` starts and stops), ▶ plays your own take back.
- Results: overall, accuracy, fluency and completeness (0–100); every word coloured by score (tap one for its sounds); and up to four sounds to work on, each with what it sounded like instead and a mouth tip written for an Italian speaker (`src/lib/sounds.ts`).
- It uses the Home filters, so a **Sound** tag (`th`, `flap-t`, `/æ ʌ ɑ/`…) drills one sound. Stats → **Weakest sounds** lists the five lowest running averages (about the last 20 times each sound came up), with **Drill** where a tag exists.
- Scores are saved in the progress (`pron` per card, `sounds` per sound, through a `pron` op) and never change the review schedule. Recordings aren't kept.
- How it works: the browser records 16 kHz mono WAV (`src/lib/recorder.ts`) and sends it to `POST /api/pronounce/{deck}` (`api/pronounce.mjs`), which takes the reference text from the server's copy of the card and calls Azure's REST endpoint for short audio (en-US, phoneme granularity, miscue detection). Prosody scoring is left off because Azure charges extra for it.
- Scores vary a little between takes. Watch the trend, and trust a sound that scores low across several words more than one bad attempt.
- **One-time setup:** create a free Azure account and a *Speech* resource (free tier F0: 5 audio hours a month), then put its key in SSM and its region in `infra/config.env`, and deploy:
  ```bash
  aws ssm put-parameter --region eu-west-1 --name /flashcards/azure-speech-key --type SecureString --value <key>
  ```
  `AZURE_SPEECH_REGION=westeurope` (the resource's region), then `npm run deploy`. Locally, `AZURE_SPEECH_KEY=… AZURE_SPEECH_REGION=… npm run dev` scores for real; without them a stub answers with made-up scores.

### Verbs tab (English, French)

Vocabulary decks get a fourth tab, **Verbs**, with every verb found in the deck's cards (`src/lib/verbs.ts`): in English the head verb of each *verb* and *phrasal verb* card (*come up with* → come; 263 verbs), in French each card whose word is an infinitive (*avoir besoin de* → avoir; 148 verbs; nouns and adjectives in -er/-ir stay out because their Italian translation isn't an infinitive).

- **One verb** (tap it): French shows a tense at a time (*Présent, Passé composé, Imparfait, Futur, Conditionnel, Subjonctif, Impératif*), a row per person, with the group (*1er/2e/3e groupe*) and the auxiliary; être verbs agree (*allé(e)s*), pronominal verbs come with their pronoun (*je me suis levé(e)*, *lève-toi*). English shows the five forms (base, he/she/it, past, past participle, -ing) with how the ending sounds (*-ed* /t/, /d/ or /ɪd/; *-s* /s/, /z/ or /ɪz/), then the verb in use (*she has addressed*). *Hide* blanks the forms to test yourself; tap one to see it.
- **Listening**: every form has a 🔊, a tense or the three forms (*go · went · gone*) can be played in one go, and the speed follows the deck's voice speed. These are read by **Amazon Polly** (neural voices Danielle, en-US, and Léa, fr-FR) through `POST /api/speak` (`api/speak.mjs`), not by the browser, because Polly takes hints: each English form is marked as a verb or a past form (`<w role="amazon:VB">` / `amazon:VBD`), so *address* is /əˈdrɛs/ and not the noun /ˈædrɛs/, *read* in the past is /rɛd/, *wind* (up) is /waɪnd/, *wound* is /waʊnd/, *bow* (out) is /baʊ/, *tear* (down) is /tɛr/. In French the pronoun gives the context, and the few forms Polly still reads as another word get their exact sounds (`FR_SOUNDS` in `src/lib/verbs.ts`: *nous portions* is /pɔʁ.tjɔ̃/, not the noun /pɔʁ.sjɔ̃/). Every form was checked against Polly's speech marks (the mouth shapes it chose): the hints changed 13 English forms, all for the better, and *portions* was the only French miss among 364 risky forms (*-tions*/*-tiez* after a t, every *ils … -ent*). Each phrase is fetched once and kept in the browser (Cache Storage). Without the API the browser's voice reads the same words, without the hints.
- **From a card**: the back of every card with a verb (*praise somebody*, *come up with*, *avoir besoin de*) has a *Conjugate* / *Conjuguer* button next to the flag (`V`), which opens the same forms over the card; *suggest / recommend* lets you switch between its two verbs. Closing it brings back the card, still turned.
- **Practice** (*Write* or *Listen*): a random verb (irregular ones three times as often), tense and person; write the form after the subject shown (*nous ___*, *she has ___*). *Listen* plays the form and you write what you hear. Accents missing gives *Almost*; *allé*, *allée* and *allé(e)* are all right; curly apostrophes, capitals and typing the subject again don't matter. The right form is read after each answer. The chips choose the tenses (French) or forms (English), kept per deck. From a verb, *Practice this verb* / *Listen to it* drills only that one. Practice doesn't touch the cards' schedule.
- The conjugations are generated, not stored: `src/lib/conjugate/fr.ts` (regular -er verbs with their spelling changes, -ir like *finir*, -re like *vendre*, and the irregular ones from their principal parts; a verb it doesn't know gives nothing rather than a guess) and `src/lib/conjugate/en.ts` (American forms first: *gotten*, *dove*, *practiced*, *marshaled*). New verbs in the deck show up by themselves; a new French irregular verb needs its principal parts in `fr.ts`.

## Your progress

On the live site **the server is the only copy of your progress** (DynamoDB). The browser never keeps its own copy, so devices can't drift apart:

- Each answer is sent as a small operation (`answer`, `undo`, `practice`, `flag` or `reset`, each with a unique ID) to `POST /api/progress/{deck}/ops`. The server applies it and returns the new progress, which the app shows.
- Answers that haven't reached the server yet wait in a small **outbox** in the browser (`flashcards:outbox:<deck>`). They're resent automatically (on focus, when back online, every 30 s) and removed once the server confirms them. The server ignores operation IDs it has already applied, so resending is always safe.
- Answers from several devices add up: the newest answer per card wins, and the day counts include every answer once.
- The header shows **Saved**, **Saving…** or **N not saved**; click it to retry.

**Stats → Export** downloads the current deck's progress; **Import** merges a file into your account. Locally (`npm run dev`, no sign-in) progress lives only in the browser.

## Decks and cards

Each deck is a folder in `src/data/decks/<deck-id>/`:

```
src/data/decks/french/
  deck.json          { "id": "french", "name": "French" }
  01-greetings.json  one file per chapter/topic
  02-food.json
```

`deck.json` fields:
- `id` (must match the folder name) and `name` are required.
- `examDate` (for example `"2026-11-20T09:00:00"`) shows a countdown on the home screen.
- `groups` (`[{ "name": "...", "chapters": [1, 3] }]`) groups topics in the picker.
- `source` (`{ "label": "Guide", "pages": 151 }`) names the document cards cite as `"src": "Guide p.17"`, so the flipped card can show that page (see *Source pages* below).
- `weights` (`{ "1": 3, "13": 1 }`, by chapter number, default 1) says how often a topic shows up in the exam. New cards in Study, and all cards in Random, are picked in proportion to their weight, so high-yield topics come first while the rest still appear. Cards due for review are never affected.
- `highYield` (`{ "label": "…", "minWeight": 4 }`) names the high-yield filter and makes it cover every chapter with at least that weight (by default only the top weight). It's a switch in the Topics sheet, and only for decks that aren't vocabulary: those pick their levels directly.
- `schedule` (`{ "againMinutes": 10, "days": [1, 3, 7, 14, 30, 90], "masteredStep": 4, "lapse": { "fromStep": 3, "back": 2 } }`) sets the review ladder; without it the deck uses 1 h → 1 day → 3 days.
- `tags` (`[{ "id": "phrasal-verb", "label": "Phrasal verbs", "group": "Type" }]`) lists the tags cards may use, for the Tags filter; `deck:check` rejects others.
- `badge` (up to 3 letters, e.g. `"EN"`) and `hue` (0–360) give the deck its icon in the deck menu.
- `minExamples` (e.g. `3`, set for English) makes `deck:check` reject a card with fewer examples.
- `kind: "vocab"`, `lang` (`"en-US"`, used for speech) and `defaultDirection` make it a vocabulary deck. Its cards can also have `definition`, `translation`, `notes` (list), `examples` (list) and `ipa` (`"/ˈbælkəni/"`); `front` is the word and `back` the definition (or the translation when there is none).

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

### Importing from WordTheme

```bash
node scripts/import-wordtheme.mjs ~/Downloads/English_….wt --deck english [--extras extras.json]
node scripts/import-wordtheme.mjs ~/Downloads/French_….wt --deck french
```

While importing, labels and hints are taken out of the text: register labels in the word become tags (`fed up (inf)` → `fed up` + Informal), French genders become a small label next to the word (`l'assiette (f)`), sense glosses and the grammar hints at the end of translations are dropped (`(postpone)`, `(verbo frasale)`), and so are sense numbers like `(1)`. Optional parts of a phrase stay (`follow up (on [something])`). The script rewrites the deck's chapter files (`deck.json` stays as it is) and writes `imports/<deck>-progress.json` (git-ignored). Load that file once with **Stats → Import** while the deck is selected. How the export is read is set per deck in `scripts/wordtheme.mjs`. English chapters come from the urgency tags; the new/old themes are ignored. French chapters come from the level themes, and its WordTheme tags become topic tags. WordTheme scores become ladder steps: 44+ → 1 month, 30+ → 2 weeks (mastered), 15+ → 3 days, 1+ → 1 day, negative → weak. Overdue words are spread over the next week. `--extras` adds `ipa` and `tags` per card id. On a re-import, the `ipa` and `tags` already in the chapter files are kept, examples added there top WordTheme's up to three (`MIN_EXAMPLES`), and so are cards added by hand: their id starts with `<prefix>own-` (e.g. `en-own-flaky`), and they go back into the chapter they were in.

**One card per meaning.** A card joins words only when they're synonyms or variants (*doable / feasible*, *go round / go around*, *like [doing] / like to do*). Words that mean different things get a card each, with their own Italian cue: *take an exam*, *pass an exam*, *fail / flunk an exam*. Nine WordTheme words were split like this by hand in the chapter files; they're listed in `split` in `scripts/wordtheme.mjs`, so a re-import keeps those cards instead of writing the joined word back (the first card keeps the WordTheme id and its progress; the others are `en-own-…`). Splitting them in WordTheme too, then removing them from `split`, is the cleaner long-term fix.

### My mistakes (English)

```bash
node scripts/import-mistakes.mjs ~/Documents/english/english-mistakes-cards.json
```

`english-mistakes-cards.json` is a list of my own English mistakes (corrections, gap-fills, false friends, calques, multiple choice), made outside this repo. The script (`scripts/mistakes.mjs`) turns each one into an English card that goes from the Italian to the **right** English, since a card's word is what Say it reads and the sentence check uses: a correction's front is the corrected sentence, with the rule and the wrong version (`✗ …`) in the notes; a gap-fill's is the filled sentence; a false friend's or calque's is the English, with the Italian (and its context) as the translation. A multiple-choice card has no Italian, so its cue is the gapped sentence with its options (in `definition`); a spelling one becomes the word with its Italian. The options aren't clickable: you answer as on every card.

- Ids become `en-own-<id>` (`en-own-corr-001`), so the WordTheme re-import keeps them, and every card gets the `my-mistakes` tag plus its grammar tag (*Grammar & usage* in Tags: Dative, Tenses, Prepositions…), `false-friend` or `calque`. The file's `priority:` and `source:` tags aren't kept.
- Levels: High, except a few words that only come up in a rare context (Medium; `MEDIUM_IDS`). Nothing goes to Core.
- A card that joins different meanings (*rarely / is unlikely to*) becomes one card each (`SPLITS`: the first keeps the id, the next ones get `-2`, `-3`, each with its own Italian cue).
- Cards that repeat another are folded into it (`MERGES`: its rule becomes a note, its sentence an example), and so are mistakes the deck already has a card for (`INTEGRATE`, or `into` in `SPLITS`: *take into account*, *if need be*, *possibly*, *show up*, *assess*, *lay out*, *provide*, *make up for*; those move up to High if they were lower). The script refuses to write if a card still repeats another or a word of the deck: add it to one of the two lists, or to `KEEP_APART` when it's a different lesson.
- Examples: the file has one per card at most, so `scripts/mistakes-examples.json` adds more by key (`corr-001`, `ff-033-2`) to reach three; the script warns about a card still under three, or examples for a card that's gone.
- Running it again, or with a newer version of the file, replaces the cards it added by id, so their progress stays. Run it again after a WordTheme re-import, which resets the notes and levels of the cards in `INTEGRATE`.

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
                                                                             ├─ POST /api/progress/{deck}/ops    (answers, undo, practice, flags, reset)
                                                                             ├─ PUT /api/progress/{deck}         (merge: import / migration)
                                                                             ├─ GET /api/source/{deck}/{page}    → S3 (private): source page images
                                                                             ├─ POST /api/check/{deck}           → Bedrock (sentence check)
                                                                             ├─ POST /api/speak                  → Polly (verb forms read aloud)
                                                                             └─ POST /api/pronounce/{deck}       → Azure Speech (pronunciation scoring; key in SSM)
Sign-in: Cognito user pool (shared with nestboard), Google only, PKCE.
         The pool's pre sign-up Lambda only lets allowlisted emails create an account;
         the API Lambda checks the email again.
```

- The cards are **never** in the public bundle. Builds with Cognito settings replace the local deck loader with a stub (`vite.config.ts`), and the deploy script refuses to publish if card text shows up in `dist/`.
- Everything except the user pool is in `infra/template.yaml` (CloudFormation stack `flashcards`). The settings are in `infra/config.env`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server (no sign-in, local decks; the verb voice calls Polly with your local AWS credentials, or falls back to the browser's voice) |
| `npm test` | Unit tests (Vitest for the app, `node --test` for the API logic and the WordTheme importer) |
| `npm run deck:check` | Validate the decks |
| `npm run build` | Type-check and build to `dist/` |
| `npm run deploy` | Deploy everything: stack, API code + decks, web app, cache invalidation |

`npm run deploy` needs the AWS CLI with credentials for the account. To allow another email, add it to `ALLOWED_EMAILS` in `infra/config.env` **and** to the nestboard pre sign-up Lambda's `ALLOWED_EMAILS`, then deploy.

## Costs and upkeep

At personal scale it costs close to nothing: everything is pay-per-request and inside the free tiers, and the hosted zone and certificate are shared with nestboard. Polly's neural voices cost $16 per million characters (a verb form is about 15 characters, and each one is fetched once per browser), so even daily practice stays well under a dollar a month. Every couple of years AWS deprecates the Lambda Node.js runtime; bump `Runtime` in the template and redeploy. To remove everything: `aws cloudformation delete-stack --stack-name flashcards`. Empty the bucket first. The progress table is kept on purpose (`DeletionPolicy: Retain`).

## UI building blocks

`src/style.css` defines one family of clickable elements; use these instead of one-off classes:

- Buttons: `btn-primary`, `btn-soft`, `btn-ghost`, `btn-plain` (accent text), `btn-tinted`, `btn-good`, `btn-bad`. Sizes: `btn-lg` (56px, the main action), default (44px), `btn-sm` (36px), `btn-xs` (30px). `btn-icon` makes it round and icon-only.
- `chip` (a filter toggle, on with `aria-pressed="true"`), `segmented` + `segment` (on with `aria-pressed` or `aria-current="page"`).
- Lists: `section-label`, then `list-group` holding `list-row` / `list-row-btn` rows, with a `row-icon`.
- `popover` + `menu-item` for menus, `pill` for labels that aren't clickable.
