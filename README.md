# ArcNotesAi

ArcNotesAi is a multilingual AI meeting assistant MVP. The repo contains a Next.js dashboard, NestJS API, Prisma/Postgres data layer, Chrome extension capture flow, and placeholder worker/agent services for future async and autonomous meeting work.

## Apps and Packages

- `apps/web` - Next.js dashboard on `http://localhost:3000`
- `apps/api` - NestJS API on `http://localhost:4000`
- `apps/extension` - Manifest V3 Chrome extension for Google Meet capture
- `apps/worker` - placeholder async worker
- `apps/agent` - placeholder autonomous meeting agent
- `packages/db` - Prisma schema and Prisma client singleton
- `packages/shared` - shared constants, types, and utilities
- `packages/ai-pipeline` - transcription, translation, and summarization contracts
- `packages/platform-google-meet` - Google Meet adapter helpers

## Common Commands

```bash
npm install
docker compose up -d postgres
npm run db:generate
npm run db:push
npm run check:local
npm run dev
```

Useful checks:

```bash
npm run build
npm run lint
npm run smoke:api
npm run smoke:web
npm run smoke:local-ai
npm run smoke:extension
npm run verify:no-docker
npm run check:local
```

After Postgres is running and `npm run db:push` has been applied, run the DB-backed extension E2E check:

```bash
npm run smoke:e2e:extension
```

## Local Deployment

Use [docs/LOCAL_DEPLOYMENT.md](docs/LOCAL_DEPLOYMENT.md) for the full local setup, including Docker Postgres, Google OAuth, Prisma, web/API startup, and Chrome extension testing.

## Current MVP Behavior

The local MVP stores real users, meetings, transcript segments, summaries, and action items in Postgres. The Chrome extension now prefers Google Meet live-caption scraping for free local transcripts. If `OPENAI_API_KEY` is set, tab audio chunks are also uploaded and transcribed with Whisper. Summaries/action items use a lightweight local extractive summarizer, so they are based on the captured transcript instead of fixed mock text.

Translation is provider-based. By default (`TRANSLATION_PROVIDER=auto`) the app uses OpenAI when `OPENAI_API_KEY` exists, an Argos/LibreTranslate sidecar when `ARGOS_TRANSLATE_URL` exists, and otherwise a lightweight local Hinglish glossary with a no-op fallback. This keeps local development usable without bundling heavy models.
