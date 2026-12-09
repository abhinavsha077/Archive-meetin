Yes — below is a **Codex-ready build plan** you can paste directly into Codex.

One important product decision first: if the product must **join the meeting as a participant/member** and capture everyone speaking, do **not** design it as only a browser extension. Chrome extension tab capture is tied to a user action/tab context, while Google’s real-time Meet media access is available but still described by Google as a **Developer Preview** with enrollment requirements for the project, OAuth principal, and all conference participants. Calendar-triggered meeting detection is solid though, because Google Calendar supports push notifications on event changes. So the practical architecture is **hybrid**: extension-assisted capture for MVP, plus a separate **Meeting Agent** service for true “join as attendee” behavior. ([Chrome for Developers](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture?utm_source=chatgpt.com "Audio recording and screen capture  |  Chrome Extensions  |  Chrome for Developers"))

## Codex Build Plan — AI Meeting Note Keeper

### 1. Product name

Working name: **MeetNote AI**  
Category: multilingual AI meeting assistant / meeting copilot

### 2. Product goal

Build a product similar in spirit to Fathom AI that can:

- join meetings as a participant when scheduled or requested
    
- record and process meeting audio
    
- identify who is in the meeting
    
- transcribe multilingual speech including Hindi + English mixed speech
    
- normalize all transcript content into English
    
- generate summary, action items, decisions, questions, and follow-up email
    
- provide searchable meeting history
    
- support Google Meet first, then Zoom, then other platforms
    

### 3. Core product vision

The product should support **two operating modes**:

#### Mode A — Extension Assist Mode

Used when the user is already inside a browser-based meeting and clicks the extension.

Capabilities:

- detect meeting tab
    
- capture tab audio
    
- show live transcript and notes panel
    
- save transcript and summary to backend
    
- allow manual “start notes” / “stop notes”
    

Use this for fastest MVP.

#### Mode B — Agent Join Mode

Used when the product must join the meeting as its own participant/member.

Capabilities:

- scheduled auto-join from calendar
    
- paste meeting link and request “Join with MeetNote”
    
- bot/agent appears as participant in the meeting
    
- captures meeting audio and roster
    
- processes transcription and post-meeting artifacts automatically
    

This is the long-term differentiator and should be a first-class architecture concern from day one.

### 4. Target users

Primary:

- founders
    
- small teams
    
- agencies
    
- recruiters
    
- sales teams
    
- engineering teams
    

Secondary:

- multilingual teams in India and global teams with mixed-language meetings
    

### 5. MVP outcome

A user connects Google Calendar, sees upcoming meetings, and can either:

- click **Join with MeetNote**, or
    
- paste a Meet link and press **Add to Meeting**, or
    
- click the extension while already inside Google Meet
    

The product then:

- captures meeting audio
    
- creates transcript
    
- translates non-English to English
    
- generates meeting summary
    
- extracts action items with owner and due date when detectable
    
- stores everything in a searchable dashboard
    

### 6. Phase 1 scope

Build only these in v1:

- Google Meet web support
    
- Chrome extension
    
- Google Calendar integration
    
- meeting dashboard web app
    
- transcription pipeline
    
- English normalization pipeline
    
- summary and action items
    
- shareable meeting page
    
- follow-up email generation
    

Do not build in v1:

- Zoom desktop app support
    
- Teams support
    
- CRM sync
    
- mobile apps
    
- video recording
    
- perfect speaker ID
    
- org admin panel
    
- billing beyond basic Stripe placeholder
    

### 7. Key product principles

- original speech must be preserved
    
- translated English transcript must also be stored
    
- transcript should be timestamped
    
- speaker labels should be editable after meeting
    
- every summary item should trace back to transcript segments
    
- privacy and consent UX must be obvious
    
- user should always know whether capture is active
    

### 8. Required features

#### A. Before meeting

- connect Google account
    
- connect Google Calendar
    
- fetch upcoming meetings
    
- detect meeting links from calendar events
    
- one-click “Join with MeetNote”
    
- paste-link input for ad hoc meetings
    
- reminders 5 minutes before meeting
    
- choose note template:
    
    - general
        
    - sales
        
    - interview
        
    - standup
        
    - custom
        

#### B. During meeting

- live transcript
    
- language detection per utterance
    
- Hindi/English mixed transcript handling
    
- English normalized transcript
    
- speaker diarization
    
- participant roster capture
    
- live notes panel
    
- live action item detection
    
- manual note pinning
    
- meeting timer
    
- live status: joining / listening / transcribing / saving
    

#### C. After meeting

- summary tab
    
- transcript tab
    
- ask-AI tab
    
- action items panel
    
- questions raised
    
- decisions made
    
- risks / blockers
    
- follow-up email draft
    
- share link
    
- export to markdown / doc
    
- global search across meetings
    

### 9. Important multilingual requirement

The pipeline must store each utterance with:

- `speaker_label`
    
- `speaker_confidence`
    
- `start_ms`
    
- `end_ms`
    
- `original_language`
    
- `original_text`
    
- `english_text`
    
- `segment_confidence`
    
- `tags[]`
    

This is required because the product promise is not just transcription. It is:

- multilingual capture
    
- English normalization
    
- trustworthy summaries
    
- searchable knowledge base
    

### 10. Architecture overview

#### Frontend

- Next.js web app
    
- Tailwind UI
    
- auth pages
    
- dashboard
    
- meeting detail page
    
- settings page
    
- integrations page
    

#### Browser extension

- Chrome MV3 extension
    
- content scripts for meeting tab detection
    
- service worker
    
- offscreen document for capture workflow
    
- lightweight side panel or popup
    
- sends audio chunks / metadata to backend
    

#### Backend API

- Node.js with NestJS or Fastify
    
- REST + WebSocket
    
- auth, meetings, transcripts, summaries, integrations, exports
    

#### Worker layer

- queue-based async workers
    
- transcription jobs
    
- translation jobs
    
- summarization jobs
    
- action item extraction jobs
    
- email draft generation jobs
    

#### Realtime media pipeline

- ingest audio stream
    
- segment speech
    
- language ID
    
- ASR
    
- translation to English
    
- diarization
    
- summary accumulation
    
- live event push to frontend
    

#### Meeting agent service

- handles scheduled joins
    
- joins meeting as participant
    
- reports state back to backend
    
- captures roster / speaking events / audio feed where available
    
- one agent per meeting session
    

#### Database

- PostgreSQL
    
- Redis for queues/cache
    
- object storage for audio artifacts
    
- vector index for semantic search
    

### 11. Platform architecture

Use an adapter model.

Create interfaces:

- `CalendarProvider`
    
- `MeetingPlatformAdapter`
    
- `TranscriptProvider`
    
- `StorageProvider`
    
- `NotificationProvider`
    

First implementations:

- `GoogleCalendarProvider`
    
- `GoogleMeetAdapter`
    

Later:

- `OutlookCalendarProvider`
    
- `ZoomAdapter`
    
- `TeamsAdapter`
    

### 12. Meeting join strategy

Treat meeting joining as a separate subsystem.

#### Join strategy abstraction

Each meeting has:

- `join_mode = extension | agent`
    
- `platform = google_meet | zoom | teams`
    
- `join_source = calendar | pasted_link | manual`
    

#### Extension path

Used when user already opened the meeting in browser.

Flow:

1. Detect supported meeting URL.
    
2. User clicks extension.
    
3. Extension asks backend for meeting session token.
    
4. Extension starts capture.
    
5. Extension streams chunks to backend.
    
6. Backend returns live transcript events.
    

#### Agent path

Used when product must join as a participant.

Flow:

1. User connects calendar or pastes link.
    
2. Backend creates `join_job`.
    
3. Scheduler triggers job before meeting start.
    
4. Agent launches and joins meeting.
    
5. Agent emits lifecycle states:
    
    - scheduled
        
    - launching
        
    - joining
        
    - waiting_for_admit
        
    - joined
        
    - capturing
        
    - failed
        
    - completed
        
6. Audio/transcript pipeline starts.
    
7. Meeting page updates in real time.
    

### 13. User flows

#### Flow 1 — Scheduled meeting

1. User connects Google Calendar.
    
2. Backend imports upcoming events.
    
3. Event contains Google Meet link.
    
4. User sees “Join with MeetNote”.
    
5. User enables auto-join or manual join.
    
6. Agent joins at meeting start.
    
7. Transcript, summary, and action items appear in dashboard.
    

#### Flow 2 — Paste link

1. User pastes Google Meet link.
    
2. Backend validates platform.
    
3. User clicks “Add to Meeting”.
    
4. Agent joins and begins capture.
    
5. Meeting page is created.
    

#### Flow 3 — Already in meeting

1. User is inside Meet in Chrome.
    
2. User clicks extension.
    
3. Extension detects supported platform.
    
4. User presses Start Notes.
    
5. Realtime transcript begins.
    
6. Summary and action items update live.
    

### 14. Dashboard UX

Pages to build:

#### `/app`

- upcoming meetings
    
- recent meetings
    
- search bar
    
- status cards
    

#### `/app/meetings/[id]`

Tabs:

- Summary
    
- Transcript
    
- Ask AI
    

Right rail:

- Action items
    
- Questions
    
- Decisions
    
- Participants
    

Top actions:

- Share
    
- Copy summary
    
- Export
    
- Generate follow-up email
    

#### `/app/integrations`

- Google login
    
- Google Calendar status
    
- extension install status
    
- future: Zoom / Outlook
    

#### `/app/settings`

- default language behavior
    
- transcript retention
    
- bot display name
    
- meeting templates
    
- glossary / vocabulary
    

### 15. Data model

#### users

- id
    
- name
    
- email
    
- avatar_url
    
- created_at
    

#### workspaces

- id
    
- name
    
- owner_user_id
    

#### integrations

- id
    
- user_id
    
- type
    
- access_token_encrypted
    
- refresh_token_encrypted
    
- metadata_json
    
- connected_at
    

#### calendar_events

- id
    
- user_id
    
- provider
    
- external_event_id
    
- title
    
- start_at
    
- end_at
    
- meeting_url
    
- raw_payload_json
    

#### meetings

- id
    
- workspace_id
    
- source_event_id nullable
    
- platform
    
- join_mode
    
- title
    
- scheduled_start_at
    
- actual_start_at
    
- actual_end_at
    
- status
    
- recording_status
    
- summary_status
    
- share_token
    
- created_by_user_id
    

#### meeting_participants

- id
    
- meeting_id
    
- display_name
    
- external_participant_id nullable
    
- join_time
    
- leave_time
    
- inferred_speaker_label
    
- is_host
    
- is_agent
    

#### transcript_segments

- id
    
- meeting_id
    
- participant_id nullable
    
- speaker_label
    
- start_ms
    
- end_ms
    
- original_language
    
- original_text
    
- english_text
    
- confidence
    
- tags_json
    
- embedding nullable
    

#### meeting_summaries

- id
    
- meeting_id
    
- abstract_text
    
- key_takeaways
    
- decisions
    
- blockers
    
- next_steps
    
- generated_at
    
- version
    

#### action_items

- id
    
- meeting_id
    
- owner_name nullable
    
- owner_participant_id nullable
    
- title
    
- due_date nullable
    
- status
    
- confidence
    
- source_segment_ids_json
    

#### join_jobs

- id
    
- meeting_id
    
- platform
    
- join_mode
    
- scheduled_for
    
- started_at
    
- completed_at
    
- status
    
- error_message nullable
    

### 16. API design

#### Auth

- `POST /auth/google/start`
    
- `GET /auth/google/callback`
    
- `POST /auth/logout`
    

#### Meetings

- `GET /meetings`
    
- `POST /meetings/from-link`
    
- `GET /meetings/:id`
    
- `POST /meetings/:id/join`
    
- `POST /meetings/:id/start-extension-capture`
    
- `POST /meetings/:id/stop-capture`
    

#### Calendar

- `POST /integrations/google-calendar/connect`
    
- `POST /calendar/sync`
    
- `POST /calendar/webhook`
    

#### Realtime

- `WS /meetings/:id/live`  
    Events:
    
- `meeting.status`
    
- `participant.joined`
    
- `participant.left`
    
- `transcript.segment`
    
- `summary.updated`
    
- `action_item.created`
    

#### Post-processing

- `POST /meetings/:id/generate-summary`
    
- `POST /meetings/:id/generate-followup-email`
    
- `POST /meetings/:id/export`
    

### 17. AI pipeline design

#### Step 1 — audio ingest

- receive stream chunks
    
- store rolling buffer
    
- add timestamps
    
- track channel/source
    

#### Step 2 — segmentation

- voice activity detection
    
- utterance segmentation
    
- noise filtering
    

#### Step 3 — language + ASR

- detect language per segment
    
- transcribe to original text
    
- translate to English
    

#### Step 4 — speaker attribution

- diarization first
    
- roster matching second
    
- manual correction UI later
    

#### Step 5 — intelligence

- rolling summary
    
- decisions
    
- action items
    
- questions
    
- risks
    
- sentiment optional later
    

#### Step 6 — storage

- persist transcript segments
    
- persist summary versions
    
- index segments for search
    

### 18. Search design

Support:

- keyword search
    
- semantic search
    
- filters by date / participant / platform
    
- bilingual search across original text and English text
    

Example:  
A user searching Hindi words should still find the meeting even if the summary is in English.

### 19. Compliance and trust requirements

Build these from the start:

- visible “recording/transcribing” indicator
    
- meeting join notice shown by agent name
    
- consent banner in product UI
    
- delete meeting permanently
    
- retention settings
    
- redact PII toggle later
    
- audit log of who accessed meeting notes
    

### 20. Engineering constraints

Design the system so platform-specific logic is isolated.

Do not scatter Google Meet selectors or Zoom selectors across the whole codebase.  
Put them inside adapters:

- `packages/platform-google-meet`
    
- `packages/platform-zoom`
    

This is critical because platform UIs change often.

### 21. Monorepo layout

`apps/web`  
`apps/api`  
`apps/worker`  
`apps/agent`  
`apps/extension`  
`packages/ui`  
`packages/db`  
`packages/shared`  
`packages/platform-google-meet`  
`packages/platform-zoom`  
`packages/ai-pipeline`  
`packages/integrations-google`

### 22. Suggested stack

- monorepo: Turborepo or Nx
    
- frontend: Next.js
    
- backend: NestJS
    
- db: PostgreSQL + Prisma
    
- queue: Redis + BullMQ
    
- storage: S3-compatible object store
    
- realtime: WebSocket
    
- auth: Google OAuth
    
- extension: Chrome MV3
    
- observability: OpenTelemetry + structured logs
    

### 23. Build phases

#### Phase 0 — architecture + scaffolding

Deliverables:

- monorepo
    
- auth
    
- database
    
- base UI
    
- extension shell
    
- API shell
    
- worker shell
    

#### Phase 1 — Google Calendar + meetings dashboard

Deliverables:

- Google login
    
- Calendar sync
    
- upcoming meetings UI
    
- meeting model
    
- paste-link flow
    

#### Phase 2 — extension capture MVP

Deliverables:

- detect Google Meet tab
    
- start/stop capture
    
- push audio chunks to backend
    
- live transcript page
    
- basic summary generation
    

#### Phase 3 — post-meeting intelligence

Deliverables:

- action items
    
- decisions
    
- follow-up email
    
- shareable meeting page
    
- export
    

#### Phase 4 — agent join architecture

Deliverables:

- join job model
    
- scheduler
    
- agent lifecycle
    
- agent status UI
    
- platform adapter contracts
    

#### Phase 5 — quality and productization

Deliverables:

- search
    
- glossary
    
- speaker correction
    
- retries
    
- billing hooks
    
- error reporting
    

### 24. Sprint plan

#### Sprint 1

- monorepo setup
    
- DB schema
    
- auth
    
- dashboard shell
    
- extension shell
    

#### Sprint 2

- Google Calendar integration
    
- meeting ingestion
    
- upcoming meetings list
    
- paste-link creation
    

#### Sprint 3

- Meet tab detection
    
- extension capture
    
- backend ingest endpoint
    
- live transcript websocket
    

#### Sprint 4

- transcript persistence
    
- English normalization
    
- summary generation
    
- meeting detail page
    

#### Sprint 5

- action items
    
- follow-up email
    
- share page
    
- export
    

#### Sprint 6

- agent service skeleton
    
- join jobs
    
- job states
    
- pre-meeting scheduler
    

### 25. Acceptance criteria for MVP

MVP is successful only if all of these work:

- user can sign in with Google
    
- user can connect Google Calendar
    
- upcoming Google Meet meetings appear
    
- user can paste a Google Meet link and create a meeting
    
- user can start capture from extension inside a Meet tab
    
- transcript appears within seconds
    
- mixed Hindi/English speech is stored with original and English text
    
- summary is generated after meeting
    
- action items are extracted
    
- meeting page is shareable by secure link
    
- search returns relevant meetings
    

### 26. Biggest risks

- speaker identification quality
    
- browser/platform capture instability
    
- automatic join reliability
    
- multilingual ASR accuracy for mixed speech
    
- legal/privacy expectations by region
    
- DOM changes in meeting platforms
    

### 27. Critical engineering decisions

1. **Store both original and English transcript.**
    
2. **Separate extension mode from agent mode.**
    
3. **Use platform adapters from day one.**
    
4. **Do Google Meet first, Zoom later.**
    
5. **Do audio-first, not video-first.**
    
6. **Make transcript segments the core system record.**
    

### 28. Instructions to Codex

Build this as a production-style monorepo with clear boundaries. Start with Google Meet + Chrome extension + Google Calendar. Do not attempt Zoom or Teams in the first implementation. Use mock AI providers/interfaces first so the system architecture is stable before model/provider choices are finalized. Build the full database schema and API contracts early. Prioritize working end-to-end flow over polish.

### 29. First implementation tasks for Codex

1. Create monorepo and base apps.
    
2. Implement Google OAuth.
    
3. Implement PostgreSQL schema with Prisma.
    
4. Build dashboard and meeting detail UI.
    
5. Add Google Calendar sync.
    
6. Add paste-link meeting creation.
    
7. Build Chrome extension shell.
    
8. Add Google Meet URL detection.
    
9. Implement extension-to-backend audio ingest.
    
10. Implement transcript segment model and live stream events.
    
11. Implement post-meeting summary job.
    
12. Implement action item extraction.
    
13. Implement shareable meeting page.
    
14. Add agent service skeleton and join job table.
    

### 30. Definition of done

The product is “done for MVP” when a user can install the extension, connect Google Calendar, start or schedule a Google Meet note capture, get transcript + English normalization + summary + action items, and review everything in a clean dashboard.

---

Use this as the opening instruction to Codex:

**Build a monorepo MVP for a multilingual AI meeting note keeper similar to Fathom. The MVP supports Google Meet web first, Chrome extension capture first, Google Calendar integration, paste-link meeting creation, transcript storage with original language and English translation, summary generation, action item extraction, and a dashboard with Summary / Transcript / Ask AI tabs. Architect it from day one for a future Meeting Agent service that can join meetings as a participant/member. Keep platform-specific logic in adapters. Use Next.js, Node/NestJS, PostgreSQL/Prisma, Redis/BullMQ, and Chrome MV3.**

Next step: turn this into a repo scaffold prompt with exact folder-by-folder tasks.