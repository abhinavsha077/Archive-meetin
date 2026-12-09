# Running ArcNotesAi Locally

This is a short operator guide for the local development environment. The canonical setup guide is `docs/LOCAL_DEPLOYMENT.md`; use this file as a quick runbook.

## One-Time Setup

Install dependencies from the repo root:

```powershell
npm install
```

Copy the example environment file:

```powershell
copy .env.example .env
```

Set the important local values in `.env`:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/arcnotesai?schema=public"
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
GOOGLE_REDIRECT_URI="http://localhost:4000/auth/google/callback"
JWT_SECRET="change-this-to-a-random-secret-string"
JWT_EXPIRES_IN="7d"
NEXT_PUBLIC_API_URL="http://localhost:4000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
API_PORT=4000
LOCAL_EXTENSION_TOKEN="change-this-local-extension-token"
LOCAL_DEV_USER_EMAIL="your-google-login-email@example.com"
TRANSLATION_PROVIDER="auto"
# Optional local sidecar for offline translation:
# ARGOS_TRANSLATE_URL="http://localhost:5000"
```

For Google OAuth, add this authorized redirect URI in Google Cloud Console:

```text
http://localhost:4000/auth/google/callback
```

If your OAuth app is in testing mode, add your Gmail address as a test user.

## Database

Start Docker Desktop, then start local Postgres:

```powershell
docker compose up -d postgres
docker compose ps
```

Prepare Prisma:

```powershell
npm run db:generate
npm run db:push
```

## Run API And Web

Terminal 1:

```powershell
npm run dev --workspace @arcnotesai/api
```

Terminal 2:

```powershell
npm run dev --workspace @arcnotesai/web
```

Verify:

```powershell
curl http://localhost:4000/health
```

Open:

```text
http://localhost:3000
```

## Chrome Extension Capture

Build the unpacked extension bundle:

```powershell
npm run build --workspace @arcnotesai/extension
```

Load it in Chrome:

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click `Load unpacked`.
4. Select `T:\ArcX\Archive-meetin\apps\extension\dist`.
5. Open the ArcNotesAi extension popup.
6. Set API URL to `http://localhost:4000`.
7. Set Local extension token to the same value as `LOCAL_EXTENSION_TOKEN` in `.env`.
8. Open a Google Meet URL and click `Start Notes`.

The local extension API is dev-only and requires the `x-arcnotes-local-token` header:

```text
POST /extension/local/start-capture
POST /extension/local/:meetingId/ingest-chunk
POST /extension/local/:meetingId/segment
POST /extension/local/:meetingId/participants
POST /extension/local/:meetingId/highlight
GET /extension/local/:meetingId/stats
POST /extension/local/:meetingId/stop-capture
```

## Agent Path

The worker and agent apps now build, but they are still next-phase services for this local MVP. Real bot joining and full background job handling should be treated as follow-up work unless you are specifically testing that path.

## Current Local Behavior

| Feature | Status |
| --- | --- |
| Google sign-in | Real |
| Calendar sync | Real, read-only |
| Extension transcript capture | Real Meet-caption scraping; optional Whisper audio transcription with `OPENAI_API_KEY` |
| Translation | Provider-based: local Hinglish glossary by default, optional Argos sidecar, optional OpenAI |
| Live transcript WebSocket updates | Real |
| Summaries and action items | Lightweight local extractive summaries from captured transcript |
| Ask AI | Keyword search over transcript |
| Share link | Public share-token access |
| Worker and agent | Placeholder or next-phase services |

## Common Issues

### Docker Is Not Reachable

Start Docker Desktop and rerun:

```powershell
docker compose up -d postgres
```

### OAuth Redirect Mismatch

Make sure Google Cloud Console and `.env` both use:

```text
http://localhost:4000/auth/google/callback
```

### Extension Token Fails

The token in the extension popup must exactly match `LOCAL_EXTENSION_TOKEN` in `.env`. Restart the API after changing `.env`.

### Wrong Extension Folder Loaded

Load `apps\extension\dist`, not `apps\extension`. Rebuild the extension after changing extension files.

### Port Already In Use

Check the process using the port and stop it, or change the local port and matching env values.
