# Local Deployment Guide

This guide runs the full ArcNotesAi stack locally: Docker Postgres, the Nest API, the Next.js dashboard, the worker, the Playwright agent, and the unpacked Chrome extension.

## Prerequisites

- Node.js 18+
- npm 10+
- Docker Desktop
- Google Chrome (or Brave / Chromium-based browser for the extension)
- Google Cloud OAuth credentials with **your own Gmail added as a Test User** (see Step 6)
- (Optional, for Mode B) ~150 MB free for the Playwright Chromium binary

## 1. Install Dependencies

From the repo root:

```bash
npm install
```

## 2. Configure Environment

Copy the example env file:

```bash
copy .env.example .env
```

Set these values in `.env`:

```bash
# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/arcnotesai?schema=public"

# Auth
JWT_SECRET="change-this-to-a-random-secret-string"
JWT_EXPIRES_IN="7d"

# Google OAuth (see Step 6 for how to obtain)
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
GOOGLE_REDIRECT_URI="http://localhost:4000/auth/google/callback"

# URLs
NEXT_PUBLIC_API_URL="http://localhost:4000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
API_PORT=4000

# Extension auth (must match the value entered in the extension popup)
LOCAL_EXTENSION_TOKEN="change-this-local-extension-token"
LOCAL_DEV_USER_EMAIL="your-google-login-email@example.com"

# Worker / Agent -> API broadcast bridge (any random string; same value in all services)
WORKER_API_TOKEN="change-this-worker-token"

# Translation providers:
# - auto: OpenAI if OPENAI_API_KEY exists, Argos if ARGOS_TRANSLATE_URL exists,
#   otherwise local Hinglish glossary + no-op fallback.
# - none: never translate; keep original text.
# - glossary: no-API local Hinglish cleanup for common meeting phrases.
# - argos: optional Argos/LibreTranslate sidecar.
# - openai: GPT translation; requires OPENAI_API_KEY.
TRANSLATION_PROVIDER="auto"
# ARGOS_TRANSLATE_URL="http://localhost:5000"

# AI providers (optional). The app picks a transcription path automatically:
#
#   1. Meet caption scraping (FREE) - content script reads Google Meet's
#      built-in live captions. Captures everyone in the meeting. Works the
#      moment you click Start Notes - just make sure CC is on (the extension
#      tries to auto-enable it).
#
#   2. OpenAI Whisper (PAID, ~$0.20 per 30-min meeting) - when OPENAI_API_KEY
#      is set, the audio chunks the extension uploads are transcribed by
#      Whisper. Better accuracy than Meet captions, especially for code-mixed
#      Hindi/English. Both paths can run simultaneously and produce segments.
#
#   3. No-caption fallback - if no OPENAI_API_KEY and Meet captions are not
#      available, no fabricated transcript is generated. Enable captions in
#      Google Meet or set OPENAI_API_KEY for audio transcription.
#
OPENAI_API_KEY=""
# Optional model overrides
# OPENAI_TRANSCRIBE_MODEL="whisper-1"
# OPENAI_TRANSLATE_MODEL="gpt-4o-mini"
# Optional: extension chunk duration (must match offscreen.js CHUNK_DURATION_MS)
# EXTENSION_CHUNK_DURATION_MS="10000"

# Agent (optional - only when running apps/agent for Mode B)
AGENT_HEADLESS="false"            # "true" to hide the Playwright window
AGENT_DISPLAY_NAME="ArcNotesAi Bot"
AGENT_ADMIT_TIMEOUT_MS="60000"
AGENT_POLL_INTERVAL_MS="15000"
AGENT_MAX_CONCURRENT="2"
```

`LOCAL_EXTENSION_TOKEN` is dev-only. The matching `/extension/local/*` API endpoints refuse all requests when `NODE_ENV=production`.

`LOCAL_DEV_USER_EMAIL` matches the Google account you sign in with in the dashboard. Extension-created meetings are scoped to this email so the live transcript link is visible from your authenticated web app session.

`WORKER_API_TOKEN` guards `POST /internal/broadcast`, the channel the worker and agent use to push WebSocket events back to the dashboard. Set the same value in every service's environment.

## 3. Start Postgres

```bash
docker compose up -d postgres
```

Check health:

```bash
docker compose ps
```

Postgres listens on `localhost:5432` with database/user/password `arcnotesai`/`postgres`/`postgres`.

## 4. Prepare Prisma

```bash
npm run db:generate
npm run db:push
npm run smoke:api
npm run smoke:web
npm run smoke:local-ai
npm run smoke:extension
npm run check:local
```

`db:generate` creates the Prisma client. `db:push` applies the schema to local Postgres. `smoke:api` starts the built API on a disposable port and verifies health, auth guard, and extension token rejection. `smoke:web` starts the built Next app on a disposable port and verifies login rendering plus dashboard auth redirect. `smoke:local-ai` verifies the no-API translator and extractive summarizer. `smoke:extension` verifies the built Chrome extension manifest, required files, local token wiring, caption scraping controls, and popup controls. `check:local` verifies prerequisites, required `.env` values including Google OAuth, generated/build artifacts, and common port conflicts. It reports optional Argos/OpenAI configuration as info because Meet captions + local glossary are the default lightweight mode. Re-run `db:push` after any change to `packages/db/prisma/schema.prisma`.

If Docker is not available yet, run the non-DB verifier:

```bash
npm run verify:no-docker
```

After Postgres is running and `npm run db:push` has succeeded, run the DB-backed local extension E2E smoke:

```bash
npm run smoke:e2e:extension
```

That command starts the built API on port `4200`, verifies missing/wrong local tokens fail, then uses the correct token to create a meeting, ingest a caption segment, pin a highlight, read popup stats, and stop capture.

## 5. Run the Services

The MVP has four runnable services. Pick the set you need based on what you're testing.

### Minimum to log in and use the dashboard

Two terminals:

```bash
# Terminal A
npm run dev --workspace @arcnotesai/api

# Terminal B
npm run dev --workspace @arcnotesai/web
```

Wait for `ArcNotesAi API running on http://localhost:4000` and Next.js `Ready`.

Verify the API:

```bash
curl http://localhost:4000/health
```

Open the app at `http://localhost:3000`.

### Add summary processing (worker)

After capture stops, the worker generates summaries + action items in the background. Without it, you have to click **Generate Summary** manually on the meeting detail page.

Third terminal:

```bash
npm run dev --workspace @arcnotesai/worker
```

Worker output `[worker] ArcNotesAi worker started (polling every 5000ms)`.

### Add Mode B agent (optional, see limitations below)

The Playwright agent joins Meet as an anonymous guest. **Read the "Mode B limitations" section below before relying on it.**

One-time agent setup:

```bash
cd apps\agent
npm install
npx playwright install chromium
cd ..\..
```

Fourth terminal:

```bash
npm run dev --workspace @arcnotesai/agent
```

## 6. Configure Google OAuth

In [Google Cloud Console](https://console.cloud.google.com), create OAuth credentials for a web application.

### 6.1 Enable the Google Calendar API (required)

The OAuth consent screen lets you **request** scopes, but the API itself has to be enabled separately on the project. If you skip this, calendar sync returns **403** even with a valid token.

1. Open [API Library - Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com)
2. Make sure you're in the same project as your OAuth client (top-left dropdown)
3. Click **Enable** (or confirm it already shows **Manage**)

Without this you'll see "Google rejected the request (403)" on the Calendar page. Enabling takes effect immediately - no need to re-auth.

### 6.2 Authorized redirect URI

```text
http://localhost:4000/auth/google/callback
```

It must match `.env`'s `GOOGLE_REDIRECT_URI` exactly.

### 6.3 Add yourself as a Test User (required)

The OAuth consent screen starts in **Testing** status. Until you publish (which requires Google verification for the `calendar.readonly` scope), only emails on the test-users list can sign in.

1. Open [OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent)
2. Scroll to **Test users** - click **+ ADD USERS**
3. Add your Gmail address
4. Save

Without this you get **`Error 403: access_denied`** at the consent screen.

### 6.4 Refresh tokens expire in 7 days while in Testing

This is a Google policy for unverified apps. When the calendar API starts returning 401 (about a week after sign-in), use the **Disconnect & Re-auth** button on `/dashboard/integrations` to reset the token. No code changes needed.

### 6.5 Scopes requested

The app requests `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/calendar.readonly`. The user, default workspace, and integration record are upserted in Postgres on first sign-in.

If calendar sync returns 403 even after enabling the Calendar API (Step 6.1) and re-authing, the OAuth grant might be cached without the calendar scope. Force a fresh consent:

1. Go to [myaccount.google.com/permissions](https://myaccount.google.com/permissions)
2. Find your ArcNotesAi app - **Remove access**
3. Back in the dashboard - Integrations - **Disconnect & Re-auth**
4. On the consent screen, ensure the calendar checkbox is ticked before clicking Continue

## 7. Test Path A - Dashboard + Extension Capture (Mode A)

This is the path that **works completely** today.

### 7.1 Verify dashboard

1. Go to `http://localhost:3000` - sign in with Google
2. **Integrations** page should show your Google account connected
3. **Calendar** page - click **Sync Calendar** - your upcoming Meet events appear
4. **Meetings** page - click **Paste Meeting Link**, paste any `https://meet.google.com/...` URL, click **Add to Meeting**

### 7.2 Install the extension

The dashboard **Integrations** page has a step-by-step modal. Or follow:

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Run `npm run build --workspace @arcnotesai/extension`
4. Click **Load unpacked** and select `T:\ArcX\Archive-meetin\apps\extension\dist`
5. Click the extension icon in your toolbar
6. In **Local API Settings**:
   - **API URL**: `http://localhost:4000`
   - **Local extension token**: paste the `LOCAL_EXTENSION_TOKEN` value from `.env`
7. Click **Save settings**

### 7.3 Capture a meeting

1. Open any Google Meet URL in Chrome (start one yourself or join an existing one)
2. Click the extension icon - **Start Notes**
3. The popup transitions to "Capturing Meeting" with a **View live transcript** link
4. Click that link, or open `http://localhost:3000/dashboard`. The meeting is live and transcript segments stream over WebSocket from Meet captions. If `OPENAI_API_KEY` is configured, audio chunks are also transcribed.
5. The meeting detail page also shows: speaker rename (click any speaker label), action item toggles, share link copy, Ask AI

### 7.4 Stop and post-process

1. Click **Stop Capture** in the extension popup
2. Meeting transitions to `processing`
3. If the worker is running it picks up the job within 5s, generates summary + action items, and broadcasts `summary.updated` over WebSocket
4. Otherwise click **Generate Summary** in the right rail manually

### 7.5 Share + export

1. Click the **Share** button - URL is copied to clipboard
2. Open it in an incognito window - the public share page renders without auth
3. **Export** - downloads a markdown file of the full meeting

## 8. Test Path B - Agent Joining (Mode B)

> **Warning:** Anonymous Meet join is unreliable in 2025+. Google has been progressively deprecating the "What's your name?" guest-join flow. Many meetings (especially those created from `@gmail.com` accounts) refuse anonymous joins outright with **"You can't join this video call"**. This is a Google policy change, not a bug we can patch.
>
> The MVP code uses anonymous join. For reliable bot joining you'd need a dedicated Google Workspace account that's invited to the meeting (so it auto-admits like any other invitee), or Google's Meet Media API (Developer Preview, requires Google approval).

### 8.1 Trigger a join

1. Sign in at `http://localhost:3000`
2. Paste a Meet link - land on the meeting detail page
3. Click **Join with Bot** in the top-right
4. Status banner appears: `Bot status: scheduling -> launching -> joining -> waiting_for_admit`

### 8.2 Watch the agent

If you set `AGENT_HEADLESS=false`, a Chromium window opens on your machine. The bot:

1. Loads the Meet URL
2. Dismisses pre-join modals (Got it, Continue without camera, etc.)
3. Turns off camera + mic
4. Types the bot display name
5. Waits for the **Ask to join** button to enable
6. Clicks it
7. Sits in the lobby

### 8.3 Admit the bot

In your real Meet host tab, you'll see "ArcNotesAi Bot wants to join". Click **Admit**. Bot status flips to `joined -> capturing`.

### 8.4 If the bot fails

The agent saves a screenshot to `agent-failure-<jobId>.png` in the repo root. Open it to see what Meet was showing when the agent gave up. Common rejection screens:

- **"You can't join this video call"** - Meet refused anonymous join. Use a different meeting or set up a Google account for the bot.
- **"Check your meeting code"** - URL is malformed or the meeting was deleted.

### 8.5 Stale "joining" status

If the dashboard shows `Bot status: joining` for 30+ seconds with no progress, the banner turns amber with a hint. Most likely cause: the agent service isn't running. Check Terminal D and run `npm run dev --workspace @arcnotesai/agent` if needed.

## Endpoints reference

### Public (no auth)
- `POST /calendar/webhook` - Google Calendar push notifications
- `GET /share/:token` - public meeting page
- `GET /health`

### Authenticated (JWT cookie)
- `GET /auth/me`, `GET /auth/me/settings`, `PATCH /auth/me/settings`
- `POST /auth/google/disconnect` - clears Google OAuth integration
- `GET /meetings`, `GET /meetings/:id`, `GET /meetings/search?q=`
- `POST /meetings/from-link`
- `POST /meetings/:id/join` - creates a JoinJob for the agent
- `GET /meetings/:id/join-job` - latest JoinJob status (UI polls this)
- `POST /meetings/:id/start-extension-capture`, `POST /meetings/:id/stop-capture`
- `POST /meetings/:id/ask` - keyword-ranked Q&A
- `PATCH /meetings/:id/action-items/:itemId`
- `POST /meetings/:id/participants` (also has extension-local twin)
- `PATCH /meetings/:meetingId/transcript/speaker` - bulk rename
- `POST /meetings/:meetingId/generate-summary`, `generate-followup-email`, `export`
- `POST /calendar/sync`, `GET /calendar/events`
- `POST /calendar/webhook/register`, `POST /calendar/webhook/unregister`

### Extension-local (LOCAL_EXTENSION_TOKEN header, dev only)
- `POST /extension/local/start-capture`
- `POST /extension/local/:meetingId/ingest-chunk`
- `POST /extension/local/:meetingId/segment`
- `POST /extension/local/:meetingId/highlight`
- `GET /extension/local/:meetingId/stats`
- `POST /extension/local/:meetingId/stop-capture`
- `POST /extension/local/:meetingId/participants`

Header required on every request:
```text
x-arcnotes-local-token: <LOCAL_EXTENSION_TOKEN>
```

### Internal (WORKER_API_TOKEN header, worker -> API only)
- `POST /internal/broadcast` - pushes WebSocket events to a meeting room

## What's real vs mocked

| Feature | Status |
|---------|--------|
| Sign in with Google | Real |
| Calendar sync (read) | Real |
| Calendar webhook | Code is real but only fires with public HTTPS URL (`PUBLIC_API_URL`) |
| Extension audio capture (chunked upload) | Real - self-contained 10s WebM chunks via MediaRecorder stop+restart |
| Live transcript via WebSocket | Real |
| Mixed Hindi/English transcripts | Real through Meet captions when captions are enabled; real Whisper transcription when `OPENAI_API_KEY` is set |
| Translation pipeline | Provider-based: local Hinglish glossary by default, optional Argos/LibreTranslate sidecar, optional OpenAI |
| Summary, action items, follow-up email | Lightweight local extractive summarizer based on captured transcript text |
| Ask AI | Real keyword search over transcript, **no LLM** |
| Speaker rename, action item toggle, share link, export | Real |
| Worker (async summary processing) | Real polling-based; BullMQ stub for when Redis is added |
| Agent joining a Meet (anonymous) | Real Playwright; **Google often refuses anonymous joins** |
| Agent capturing audio inside the meeting | Not yet - bot joins but does not pipe audio to ASR |
| Token encryption | **Not yet** - Google access/refresh tokens are stored plaintext in Postgres |

## Troubleshooting

### `EADDRINUSE :::3000` or `:::4000`

Old dev server still listening. Find and kill:

```powershell
netstat -ano | findstr :3000
Stop-Process -Id <PID> -Force
```

### `Starting...` never finishes (Next.js hangs)

On Windows, especially when the project lives on a non-system drive, the first compile can take 60–90s. Causes and fixes:

1. **Defender real-time scanning** every file Next compiles. Permanent fix in admin PowerShell:
   ```powershell
   Add-MpPreference -ExclusionPath "T:\ArcX\Archive-meetin"
   Add-MpPreference -ExclusionProcess "node.exe"
   ```
2. **Telemetry first-run network call** can hang up to a minute:
   ```bash
   npx next telemetry disable
   ```
3. **Use Turbopack** (5–10× faster compile):
   ```bash
   npx next dev --turbo --port 3000
   ```
4. **Check it's actually compiling** vs truly stuck - in another terminal:
   ```powershell
   Get-Process node | Select-Object Id, CPU
   ```
   If CPU is climbing it's working, just slow. If flat at 0 it's hung - see step 1-3.

### Calendar Sync 500 / 401

The error message now surfaces in the UI. Common cases:

- **"Google account not connected"** - re-sign-in
- **"Google rejected the request (401)"** - access token expired (Testing-mode policy = 7 days). Click **Disconnect & Re-auth** on `/dashboard/integrations`, sign in again.
- **400 with skipped events** - some events have malformed `start.date`. They're now skipped individually; the rest succeed.

### `Error 403: access_denied` at sign-in

Add your Gmail to the OAuth consent screen Test Users list (Step 6.2).

### CSS error: `@import rules must precede all rules`

Turbopack is stricter than webpack about CSS spec ordering. The `@import` for fonts must be the **first non-empty line** in `apps/web/src/app/globals.css`, before the `@tailwind` directives.

### Bot stuck on "Bot status: joining"

The banner turns amber after 30s with a hint. The agent service probably isn't running. Start it with:

```bash
npm run dev --workspace @arcnotesai/agent
```

Or set `AGENT_HEADLESS=false` to see the bot's browser window and debug visually.

### Bot fails with "You can't join this video call"

This is Google refusing anonymous join. See the warning at the top of Section 8 - anonymous join is unreliable. Use a meeting created with anonymous-join allowed, or set up a dedicated Google account for the bot.

### Prisma cannot connect

Confirm Postgres is healthy:

```bash
docker compose ps
```

Then rerun:

```bash
npm run db:generate
npm run db:push
```

### OAuth Redirect Mismatch

`.env`'s `GOOGLE_REDIRECT_URI` must match Google Cloud Console exactly:

```text
http://localhost:4000/auth/google/callback
```

### Extension token fails

The extension popup's **Local extension token** must exactly match `.env`'s `LOCAL_EXTENSION_TOKEN`. Restart the API after any `.env` change - NestJS caches env vars on boot.

### Extension cannot reach the API

Confirm:
- API is running on `http://localhost:4000`
- Extension popup API URL is `http://localhost:4000`
- `apps/extension/manifest.json` `host_permissions` covers `http://localhost:4000/*`
- The unpacked extension was reloaded after manifest changes

### Web app cannot call API (CORS)

Confirm:

```bash
NEXT_PUBLIC_API_URL="http://localhost:4000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

Restart both web and API after changing these. The API reads `NEXT_PUBLIC_APP_URL` at startup to configure CORS.

### Worker doesn't pick up summary jobs

- Confirm the worker is running and logging `[worker] ArcNotesAi worker started`
- Confirm the meeting status is `processing` and `summaryStatus` is `pending` or `failed`
- Use Prisma Studio to inspect the row:
  ```bash
  cd packages\db
  npx prisma studio
  ```

## Database access

```bash
cd packages\db
npx prisma studio
```

Opens a GUI at `http://localhost:5555` to inspect Users, Meetings, TranscriptSegments, JoinJobs, MeetingSummaries, ActionItems, etc. Useful when debugging why something isn't showing in the UI.
