# flashcards

My own flashcard app. Started it to pass the AWS SAA exam (it worked), now I mostly use it for English and French.

Spaced repetition, a random mode, exam-style questions for AWS, and for the language decks: voice, a sentence checker (Bedrock), pronunciation scoring (Azure) and a verbs tab.

Lives at https://flashcards.zattra.dev — Google sign-in, allowlist only, so it's just me.

## run it

```bash
npm install
npm run dev
```

No login locally, progress stays in the browser. `?dev=1` gives you a fake clock to skip ahead.

## cards

Decks are in `src/data/decks/<deck>/`, one json per topic. After editing:

```bash
npm run deck:check
npm run deploy
```

Don't change card ids, progress is keyed on them.

English/French come from WordTheme exports (`scripts/import-wordtheme.mjs`), my mistakes from `scripts/import-mistakes.mjs`.

## the rest

AWS, eu-west-1: CloudFront + S3 for the app, API Gateway + Lambda + DynamoDB behind it, Cognito for login. Everything's in `infra/`. Costs basically nothing.

Cards never go in the public bundle, the deploy script checks.
