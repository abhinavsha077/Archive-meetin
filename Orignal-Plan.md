Yes — this is a strong product idea.



The smartest way to build it is as a \*\*hybrid product\*\*, not only a browser extension. On Chrome, `chrome.tabCapture` works only after the user invokes the extension and it targets the current active tab; MV3 offscreen documents help with DOM/audio work, but they do not remove that user-gesture model. So an extension-first approach is great for \*\*assisted capture in browser meetings\*\*, but not enough by itself for fully autonomous join-and-record across every platform. (\[Chrome for Developers](https://developer.chrome.com/docs/extensions/reference/api/tabCapture "https://developer.chrome.com/docs/extensions/reference/api/tabCapture"))



For Google Meet specifically, there are multiple official surfaces you can use. Meet add-ons live inside the meeting tools panel as an iframe/side panel and are distributed through the Workspace Marketplace and Meet UI; the Meet REST API can fetch participants and transcript artifacts after a conference; and the Meet Media API can access real-time media for transcription-style use cases. The catch is that the Media API is still in Developer Preview and requires the project, OAuth principal, and all participants to be enrolled, plus in-meeting consent rules, so it is not the best universal MVP dependency. (\[Google for Developers](https://developers.google.com/workspace/meet/add-ons/guides/concepts "https://developers.google.com/workspace/meet/add-ons/guides/concepts"))



Calendar-driven joining is realistic. Google Calendar supports watch/webhook notifications for event changes, Microsoft Graph supports change notifications for Outlook events, and Google Meet events can tell you when participants join or leave and when transcript files are generated. That gives you a solid base for “upcoming meeting” reminders, orchestration, and post-meeting syncing. (\[Google for Developers](https://developers.google.com/workspace/calendar/api/guides/push "https://developers.google.com/workspace/calendar/api/guides/push"))



\## What I would build



Build it as \*\*three products in one\*\*:



1\. \*\*Browser extension\*\*  

&#x20;   Detect meeting tabs, start capture, show live notes, and provide one-click “Add Note Keeper”.

&#x20;   

2\. \*\*Web app\*\*  

&#x20;   Searchable meeting library, transcript page, summary page, team workspace, sharing.

&#x20;   

3\. \*\*Backend orchestration + AI pipeline\*\*  

&#x20;   Calendar sync, meeting detection, audio ingestion, transcription, translation, summarization, action-item extraction, exports.

&#x20;   



\## The right product shape



Think of it as a flow across \*\*before, during, and after\*\* the meeting.



\### Before the meeting



\- Connect Google Calendar first, Outlook second.

&#x20;   

\- Parse meeting links from event location, description, and invite body.

&#x20;   

\- Show an upcoming meetings list.

&#x20;   

\- Offer three entry modes:

&#x20;   

&#x20;   - \*\*Scheduled mode\*\*: “Join with Note Keeper” from calendar

&#x20;       

&#x20;   - \*\*Paste-link mode\*\*: user pastes a Meet/Zoom link

&#x20;       

&#x20;   - \*\*Live mode\*\*: user is already inside a meeting and clicks the extension

&#x20;       

\- Let users choose note template:

&#x20;   

&#x20;   - sales call

&#x20;       

&#x20;   - standup

&#x20;       

&#x20;   - interview

&#x20;       

&#x20;   - client sync

&#x20;       

&#x20;   - custom template

&#x20;       



\### During the meeting



\- Live transcription

&#x20;   

\- Automatic language detection per segment

&#x20;   

\- English translation in real time

&#x20;   

\- Speaker labels

&#x20;   

\- Live summary

&#x20;   

\- Action items

&#x20;   

\- Decisions

&#x20;   

\- Questions / follow-ups

&#x20;   

\- Important moments / bookmarks

&#x20;   

\- “Ask AI” on the live transcript

&#x20;   

\- Manual note pinning

&#x20;   



\### After the meeting



\- Clean summary

&#x20;   

\- Full transcript

&#x20;   

\- English-translated transcript

&#x20;   

\- Action items with owner + due date

&#x20;   

\- Follow-up email generator

&#x20;   

\- Shareable meeting page

&#x20;   

\- Export to Google Docs / Notion / Slack / CRM / Jira

&#x20;   

\- Search across all meetings

&#x20;   

\- Ask questions across one meeting or all meetings

&#x20;   



\## The best differentiator for your product



Your wedge should be:



\*\*Multilingual meeting intelligence for code-mixed conversations.\*\*



Not just “transcribe Hindi and English,” but:



\- support \*\*Hindi + English mixed in the same sentence\*\*

&#x20;   

\- keep the \*\*original transcript\*\*

&#x20;   

\- also create an \*\*English canonical transcript\*\*

&#x20;   

\- run summaries and task extraction on the English version

&#x20;   

\- allow search in either Hindi or English

&#x20;   

\- support a \*\*custom glossary\*\* for names, company terms, product names, Indian accents, and Hinglish words

&#x20;   



That is much more valuable than “just captions.”



\## Very important design rule



Do \*\*not\*\* replace the original speech with English.



Store each utterance like this:



\- speaker

&#x20;   

\- start time / end time

&#x20;   

\- source language

&#x20;   

\- original text

&#x20;   

\- translated English text

&#x20;   

\- confidence

&#x20;   

\- tags like action item / question / decision

&#x20;   



That gives you:



\- bilingual transcript

&#x20;   

\- better debugging

&#x20;   

\- better summary quality

&#x20;   

\- user trust

&#x20;   

\- replay and citation support later

&#x20;   



\## Recommended architecture



Use this architecture:



\*\*Calendar/Link Input\*\*  

→ \*\*Meeting Orchestrator\*\*  

→ \*\*Platform Adapter\*\*  

→ \*\*Capture Layer\*\*  

→ \*\*ASR + Language ID + Translation\*\*  

→ \*\*Intelligence Layer\*\*  

→ \*\*Storage + Search + Sharing\*\*



\### 1) Meeting orchestrator



This service should:



\- detect upcoming meetings

&#x20;   

\- parse the platform from the URL

&#x20;   

\- create a meeting session record

&#x20;   

\- trigger reminders

&#x20;   

\- route the session to the right adapter

&#x20;   



\### 2) Platform adapters



Create one adapter per platform:



\- Google Meet web

&#x20;   

\- Zoom web

&#x20;   

\- Teams web later

&#x20;   

\- Desktop/bot adapter later

&#x20;   



Each adapter handles:



\- detecting whether the user is inside a meeting

&#x20;   

\- reading metadata like title and participants

&#x20;   

\- injecting UI controls

&#x20;   

\- mapping roster names to transcript speakers when possible

&#x20;   



This is better than hardcoding everything into one extension.



\### 3) Capture layer



For MVP:



\- capture browser tab audio

&#x20;   

\- optionally capture user microphone separately when permission is granted

&#x20;   

\- send small chunks to backend over WebSocket or WebRTC

&#x20;   



Later:



\- native desktop helper for Zoom/Teams desktop

&#x20;   

\- or bot/assistant that joins as a participant

&#x20;   



\### 4) Intelligence layer



Pipeline:



\- voice activity detection

&#x20;   

\- segment speaker turns

&#x20;   

\- language identification per segment

&#x20;   

\- multilingual ASR

&#x20;   

\- translation to English

&#x20;   

\- summarization

&#x20;   

\- extraction of:

&#x20;   

&#x20;   - action items

&#x20;       

&#x20;   - owners

&#x20;       

&#x20;   - deadlines

&#x20;       

&#x20;   - risks

&#x20;       

&#x20;   - questions

&#x20;       

&#x20;   - decisions

&#x20;       



\### 5) Storage



Store:



\- meeting metadata

&#x20;   

\- transcript segments

&#x20;   

\- summary artifacts

&#x20;   

\- action items

&#x20;   

\- embeddings for semantic search

&#x20;   

\- raw audio only if the user/org allows it

&#x20;   



\## The UI you should copy from the screenshots



The screenshots already show a good information architecture.



\### Home



\- My Calls

&#x20;   

\- Team Calls

&#x20;   

\- Search

&#x20;   

\- Folders / playlists

&#x20;   

\- alerts later

&#x20;   



\### Meeting page



Use a layout like:



\- \*\*Main tabs\*\*: Summary | Transcript | Ask AI

&#x20;   

\- \*\*Right panel\*\*: Action items | Questions | Follow-up email

&#x20;   

\- \*\*Top actions\*\*: Share | Copy summary | Export

&#x20;   



That is a very strong structure.



I would keep \*\*Deals / CRM-heavy surfaces\*\* for later unless you want to go sales-first from day one.



\## MVP I would actually ship first



\### Phase 1: Google Meet web only



Focus only on:



\- Chrome extension

&#x20;   

\- Google Calendar sync

&#x20;   

\- Manual paste-link join

&#x20;   

\- “Add to current meeting”

&#x20;   

\- Hindi/English live transcript

&#x20;   

\- English translation

&#x20;   

\- summary

&#x20;   

\- action items

&#x20;   

\- shareable meeting page

&#x20;   

\- search over transcripts

&#x20;   



This is the fastest path to something real.



\### Phase 2: Team workflows



Add:



\- team workspace

&#x20;   

\- follow-up email drafts

&#x20;   

\- Slack / Notion export

&#x20;   

\- custom meeting templates

&#x20;   

\- glossary and speaker correction

&#x20;   

\- Outlook calendar sync

&#x20;   



\### Phase 3: Cross-platform depth



Add:



\- Zoom web

&#x20;   

\- Zoom/Teams desktop support via native helper or bot

&#x20;   

\- enterprise admin controls

&#x20;   

\- SSO

&#x20;   

\- retention policies

&#x20;   

\- CRM / Jira / Asana integrations

&#x20;   



\## What not to build first



Do not start with:



\- every meeting platform at once

&#x20;   

\- full autonomous bot join on day one

&#x20;   

\- video recording

&#x20;   

\- deep CRM analytics

&#x20;   

\- perfect speaker attribution

&#x20;   



Start with:



\- one platform

&#x20;   

\- one browser

&#x20;   

\- one clean workflow

&#x20;   

\- one excellent post-meeting page

&#x20;   



\## Hard parts you should plan for



\### 1) Auto-join is harder than it looks



A browser extension is great for “user clicks and starts notes.”  

It is weaker for “assistant silently joins meetings automatically.”  

That later mode needs either:



\- a bot participant, or

&#x20;   

\- a native desktop helper

&#x20;   



\### 2) Speaker identification



Raw diarization alone will be messy.  

Best approach:



\- use acoustic diarization

&#x20;   

\- combine it with roster names from the meeting UI

&#x20;   

\- allow manual correction after the meeting

&#x20;   



\### 3) Mixed-language accuracy



Hindi + English + names + acronyms will break naive ASR.  

You need:



\- glossary

&#x20;   

\- domain vocabulary

&#x20;   

\- segment-level language detection

&#x20;   

\- feedback loop for corrections

&#x20;   



\### 4) Privacy and consent



This must be core, not an afterthought:



\- visible “recording/transcribing” state

&#x20;   

\- consent messaging

&#x20;   

\- retention controls

&#x20;   

\- delete meeting option

&#x20;   

\- org-level policies

&#x20;   

\- PII redaction option

&#x20;   



\### 5) DOM fragility



If you rely on page scraping for Meet/Zoom web, UI changes will break selectors.  

So design each platform adapter to be isolated and easy to patch.



\## A smart product decision



You should eventually have \*\*both\*\*:



\- a \*\*browser extension\*\* for fast capture and user workflow

&#x20;   

\- a \*\*Google Meet add-on\*\* for native Meet discovery and in-meeting presence

&#x20;   



If you go that route later, budget extra platform work: Google documents that Meet add-ons use the Workspace add-on model, require the Marketplace SDK and Google Workspace add-ons API, and need publication if other users must install them or if you want certain install/screenshare flows. (\[Google for Developers](https://developers.google.com/workspace/meet/add-ons/guides/deploy-add-on "https://developers.google.com/workspace/meet/add-ons/guides/deploy-add-on"))



\## My blunt recommendation



Build this in this order:



\*\*Step 1:\*\* Google Meet web + Chrome extension  

\*\*Step 2:\*\* Google Calendar integration  

\*\*Step 3:\*\* multilingual transcript to English + summary + action items  

\*\*Step 4:\*\* searchable dashboard + sharing  

\*\*Step 5:\*\* Zoom web  

\*\*Step 6:\*\* desktop helper or bot for true cross-platform automation



That order gives you the highest chance of shipping.



The right next deliverable is a \*\*Phase 1 PRD\*\* for “Google Meet web + Google Calendar + multilingual English-normalized notes,” with user flows, extension architecture, and the first sprint backlog.

