// ArcNotesAi Extension - Content Script
// Injected into Google Meet pages. Detects meeting state and
// communicates with the service worker.

(function () {
  'use strict';

  const MEET_URL_PATTERN = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/;

  // Only run on actual meeting pages
  if (!MEET_URL_PATTERN.test(window.location.href)) {
    return;
  }

  console.log('[ArcNotesAi] Content script loaded on Google Meet');

  // Notify background that we're on a meeting page
  chrome.runtime.sendMessage({
    type: 'MEETING_DETECTED',
    meetingUrl: window.location.href,
    meetingCode: window.location.pathname.slice(1),
  });

  // ── Floating widget (the primary control surface during capture) ──
  // The popup is unreliable while the user is actively in a Meet (Chrome
  // closes it on tab switches, popup races with state, etc.). Instead we
  // inject a small persistent widget right onto the Meet page. It shows
  // status + elapsed timer + segment count and exposes Stop and Pin
  // controls so the user can manage capture without ever opening the popup.

  const WIDGET_ID = 'arcnotesai-widget';
  let widgetTimers = { elapsed: null, stats: null };
  let widgetMeetingId = null;
  let widgetStartedAtMs = 0;

  function injectWidgetStyles() {
    if (document.getElementById('arcnotesai-widget-styles')) return;
    const style = document.createElement('style');
    style.id = 'arcnotesai-widget-styles';
    style.textContent = `
      #${WIDGET_ID} {
        position: fixed; bottom: 20px; right: 20px; z-index: 99999;
        width: 260px;
        background: rgba(15, 15, 23, 0.95);
        backdrop-filter: blur(16px);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 14px;
        font-family: 'Inter', system-ui, sans-serif;
        color: #e2e8f0;
        box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        overflow: hidden;
        transition: width 0.2s, height 0.2s, transform 0.2s;
      }
      #${WIDGET_ID}.collapsed {
        width: 56px; height: 56px;
        border-radius: 50%;
        cursor: pointer;
      }
      #${WIDGET_ID}.collapsed > .anai-w-body { display: none; }
      #${WIDGET_ID}.collapsed > .anai-w-collapsed-icon { display: flex; }
      #${WIDGET_ID} > .anai-w-collapsed-icon { display: none; }
      #${WIDGET_ID}.collapsed > .anai-w-collapsed-icon {
        width: 56px; height: 56px;
        align-items: center; justify-content: center;
      }
      #${WIDGET_ID} .anai-w-header {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.04);
      }
      #${WIDGET_ID} .anai-w-status {
        display: flex; align-items: center; gap: 8px; font-size: 11px;
        font-weight: 600; letter-spacing: 0.5px; color: #34d399;
        text-transform: uppercase;
      }
      #${WIDGET_ID} .anai-w-status .dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #34d399; animation: anai-pulse 2s ease-in-out infinite;
        box-shadow: 0 0 8px rgba(52,211,153,0.6);
      }
      #${WIDGET_ID} .anai-w-elapsed {
        font-family: ui-monospace, monospace; font-size: 12px; color: #818cf8;
      }
      #${WIDGET_ID} .anai-w-collapse-btn {
        background: none; border: none; color: #64748b; cursor: pointer;
        padding: 2px 6px; font-size: 14px;
      }
      #${WIDGET_ID} .anai-w-collapse-btn:hover { color: #cbd5e1; }
      #${WIDGET_ID} .anai-w-title {
        font-size: 12px; padding: 8px 14px 6px; color: #94a3b8;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #${WIDGET_ID} .anai-w-stats {
        display: flex; gap: 6px; padding: 4px 14px 10px;
      }
      #${WIDGET_ID} .anai-w-stat {
        flex: 1; text-align: center; padding: 6px;
        background: rgba(255,255,255,0.03); border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.04);
      }
      #${WIDGET_ID} .anai-w-stat .num {
        font-size: 14px; font-weight: 700; color: #e2e8f0;
      }
      #${WIDGET_ID} .anai-w-stat .lbl {
        font-size: 9px; color: #64748b; text-transform: uppercase;
        letter-spacing: 0.5px; margin-top: 2px;
      }
      #${WIDGET_ID} .anai-w-pin {
        display: flex; gap: 6px; padding: 0 14px 10px;
      }
      #${WIDGET_ID} .anai-w-pin input {
        flex: 1; padding: 6px 10px; border-radius: 8px;
        background: rgba(255,255,255,0.05);
        border: 1px solid rgba(255,255,255,0.06);
        color: #e2e8f0; font-size: 11px; outline: none;
        font-family: inherit;
      }
      #${WIDGET_ID} .anai-w-pin input:focus { border-color: rgba(129,140,248,0.4); }
      #${WIDGET_ID} .anai-w-pin button {
        padding: 6px 10px; border-radius: 8px;
        background: rgba(129,140,248,0.15); color: #a5b4fc;
        border: 1px solid rgba(129,140,248,0.25);
        font-size: 11px; cursor: pointer;
        font-family: inherit;
      }
      #${WIDGET_ID} .anai-w-pin button:hover { background: rgba(129,140,248,0.25); }
      #${WIDGET_ID} .anai-w-actions {
        display: flex; gap: 6px; padding: 0 14px 12px;
      }
      #${WIDGET_ID} .anai-w-actions button, #${WIDGET_ID} .anai-w-actions a {
        flex: 1; padding: 8px; border-radius: 8px;
        font-size: 11px; font-weight: 600; cursor: pointer;
        text-align: center; border: 1px solid transparent;
        text-decoration: none; display: flex; align-items: center;
        justify-content: center; gap: 4px;
        font-family: inherit;
      }
      #${WIDGET_ID} .anai-w-stop {
        background: rgba(239,68,68,0.12); color: #f87171;
        border-color: rgba(239,68,68,0.2);
      }
      #${WIDGET_ID} .anai-w-stop:hover { background: rgba(239,68,68,0.2); }
      #${WIDGET_ID} .anai-w-dash {
        background: rgba(255,255,255,0.04); color: #cbd5e1;
        border-color: rgba(255,255,255,0.06);
      }
      #${WIDGET_ID} .anai-w-dash:hover { background: rgba(255,255,255,0.08); }
      #${WIDGET_ID} .anai-w-toast {
        font-size: 10px; padding: 4px 14px; color: #34d399;
        text-align: center; min-height: 14px;
      }
      #${WIDGET_ID} .anai-w-toast.error { color: #f87171; }
      @keyframes anai-pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.5; transform: scale(0.85); }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildWidgetHtml(meetingId) {
    const dashUrl = 'http://localhost:3000/dashboard';
    return `
      <div class="anai-w-collapsed-icon" title="Click to expand ArcNotesAi controls">
        <div style="width:14px;height:14px;border-radius:50%;background:#34d399;
          box-shadow:0 0 12px rgba(52,211,153,0.7);
          animation: anai-pulse 2s ease-in-out infinite;"></div>
      </div>
      <div class="anai-w-body">
        <div class="anai-w-header">
          <div class="anai-w-status">
            <div class="dot"></div>
            <span>Capturing</span>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="anai-w-elapsed" id="anai-w-elapsed">00:00</span>
            <button class="anai-w-collapse-btn" id="anai-w-collapse-btn" title="Minimize">-</button>
          </div>
        </div>
        <div class="anai-w-title" id="anai-w-title">ArcNotesAi recording...</div>
        <div class="anai-w-stats">
          <div class="anai-w-stat"><div class="num" id="anai-w-segs">-</div><div class="lbl">Lines</div></div>
          <div class="anai-w-stat"><div class="num" id="anai-w-people">-</div><div class="lbl">People</div></div>
          <div class="anai-w-stat"><div class="num" id="anai-w-pins">-</div><div class="lbl">Pinned</div></div>
        </div>
        <div class="anai-w-pin">
          <input id="anai-w-pin-input" type="text" placeholder="Pin a moment..." maxlength="200" />
          <button id="anai-w-pin-btn" title="Pin a marker">Pin</button>
        </div>
        <div class="anai-w-actions">
          <button class="anai-w-stop" id="anai-w-stop">Stop</button>
          <a class="anai-w-dash" href="${dashUrl}/meetings/${meetingId}" target="_blank">Live -></a>
        </div>
        <div class="anai-w-toast" id="anai-w-toast"></div>
      </div>
    `;
  }

  function showWidget(meetingId) {
    injectWidgetStyles();
    widgetMeetingId = meetingId;
    widgetStartedAtMs = Date.now();

    let widget = document.getElementById(WIDGET_ID);
    if (!widget) {
      widget = document.createElement('div');
      widget.id = WIDGET_ID;
      document.body.appendChild(widget);
    }
    widget.innerHTML = buildWidgetHtml(meetingId);
    widget.classList.remove('collapsed');

    // ── Bindings ────────────────────────────────────────────
    const collapseBtn = widget.querySelector('#anai-w-collapse-btn');
    const collapsedIcon = widget.querySelector('.anai-w-collapsed-icon');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        widget.classList.add('collapsed');
      });
    }
    if (collapsedIcon) {
      collapsedIcon.addEventListener('click', () => {
        widget.classList.remove('collapsed');
      });
    }

    const stopBtn = widget.querySelector('#anai-w-stop');
    if (stopBtn) {
      stopBtn.addEventListener('click', async () => {
        if (!confirm('Stop ArcNotesAi capture and finalize this meeting?')) return;
        stopBtn.disabled = true;
        stopBtn.textContent = 'Stopping...';
        await chrome.runtime.sendMessage({ type: 'STOP_CAPTURE' }).catch(() => {});
        // Backend will broadcast 'meeting.status' = processing; just hide ourselves.
        hideWidget();
      });
    }

    const pinInput = widget.querySelector('#anai-w-pin-input');
    const pinBtn = widget.querySelector('#anai-w-pin-btn');
    const toast = widget.querySelector('#anai-w-toast');
    async function pinMoment() {
      const note = (pinInput?.value || '').trim();
      if (toast) { toast.classList.remove('error'); toast.textContent = 'Pinning...'; }
      const resp = await chrome.runtime.sendMessage({ type: 'PIN_HIGHLIGHT', note }).catch(() => null);
      if (resp?.success) {
        if (pinInput) pinInput.value = '';
        if (toast) toast.textContent = note ? `Pinned: "${note.slice(0, 30)}"` : 'Moment pinned';
      } else {
        if (toast) { toast.classList.add('error'); toast.textContent = resp?.error || 'Pin failed'; }
      }
      setTimeout(() => { if (toast) toast.textContent = ''; }, 2500);
    }
    if (pinBtn) pinBtn.addEventListener('click', pinMoment);
    if (pinInput) pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') pinMoment(); });

    // ── Live timers ─────────────────────────────────────────
    if (widgetTimers.elapsed) clearInterval(widgetTimers.elapsed);
    if (widgetTimers.stats) clearInterval(widgetTimers.stats);

    function updateElapsed() {
      const el = widget.querySelector('#anai-w-elapsed');
      if (!el) return;
      const total = Math.max(0, Math.floor((Date.now() - widgetStartedAtMs) / 1000));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      const pad = (n) => String(n).padStart(2, '0');
      el.textContent = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    }
    updateElapsed();
    widgetTimers.elapsed = setInterval(updateElapsed, 1000);

    async function updateStats() {
      const resp = await chrome.runtime.sendMessage({ type: 'GET_STATS' }).catch(() => null);
      if (!resp?.success || !resp.stats) return;
      const titleEl = widget.querySelector('#anai-w-title');
      if (titleEl && resp.stats.title) titleEl.textContent = resp.stats.title;
      const segs = widget.querySelector('#anai-w-segs');
      if (segs) segs.textContent = String(resp.stats.segmentCount ?? 0);
      const ppl = widget.querySelector('#anai-w-people');
      if (ppl) ppl.textContent = String(resp.stats.participantCount ?? 0);
      const pins = widget.querySelector('#anai-w-pins');
      if (pins) pins.textContent = String(resp.stats.highlightCount ?? 0);
    }
    updateStats();
    widgetTimers.stats = setInterval(updateStats, 5000);
  }

  function hideWidget() {
    if (widgetTimers.elapsed) { clearInterval(widgetTimers.elapsed); widgetTimers.elapsed = null; }
    if (widgetTimers.stats) { clearInterval(widgetTimers.stats); widgetTimers.stats = null; }
    const w = document.getElementById(WIDGET_ID);
    if (w) w.remove();
    widgetMeetingId = null;
  }

  // Recover the widget on page load if the SW says we're already capturing
  // (e.g. user reloaded the Meet tab mid-capture).
  setTimeout(async () => {
    const resp = await chrome.runtime.sendMessage({ type: 'GET_STATE' }).catch(() => null);
    if (resp?.state?.isCapturing && resp.state.meetingId) {
      showWidget(resp.state.meetingId);
    }
  }, 2000);

  // ── Participant scraping ─────────────────────────────────
  // Google Meet exposes participant tiles with attribute `data-participant-id`
  // and the display name inside element[data-self-name] (self) or in tiles
  // matching common selectors. The selectors are best-effort and may need to
  // be updated as Meet's DOM evolves.

  function scrapeParticipants() {
    const out = new Map();

    // Self
    const selfNameEl = document.querySelector('[data-self-name]');
    if (selfNameEl) {
      const name = selfNameEl.getAttribute('data-self-name') || selfNameEl.textContent?.trim();
      if (name) {
        out.set(name, { displayName: name, isHost: false, externalParticipantId: 'self' });
      }
    }

    // Participant tiles
    const tiles = document.querySelectorAll('[data-participant-id]');
    tiles.forEach((tile) => {
      const id = tile.getAttribute('data-participant-id');
      // Meet usually renders the speaker name inside a child with role
      const nameEl = tile.querySelector('[data-self-name], [class*="participant-name"], [class*="ZjFb7c"]');
      const name = (nameEl?.textContent || tile.getAttribute('aria-label') || '').trim();
      if (name && id) {
        if (!out.has(name)) {
          out.set(name, { displayName: name, isHost: false, externalParticipantId: id });
        }
      }
    });

    return Array.from(out.values());
  }

  let participantInterval = null;
  let lastSent = '';

  function startParticipantPolling(meetingId) {
    if (participantInterval) clearInterval(participantInterval);
    participantInterval = setInterval(() => {
      const participants = scrapeParticipants();
      if (participants.length === 0) return;
      const fingerprint = participants.map((p) => p.displayName).sort().join('|');
      if (fingerprint === lastSent) return;
      lastSent = fingerprint;
      chrome.runtime.sendMessage({
        type: 'PARTICIPANTS_UPDATE',
        meetingId,
        participants,
      });
    }, 8000);
  }

  function stopParticipantPolling() {
    if (participantInterval) clearInterval(participantInterval);
    participantInterval = null;
    lastSent = '';
  }

  // ── Meet caption scraping (free transcription path) ──────
  //
  // Approach: Track each visible caption block by its DOM element. While a
  // block is on screen its text grows as the speaker continues. When the
  // block disappears (Meet replaces it with a new speaker's block), we
  // FINALIZE it - sending the last text we saw to the API as one segment.
  //
  // This avoids both problems with naive scraping:
  //   * Sending half-typed captions (we wait until the block leaves the DOM)
  //   * Sending duplicates (each block produces one segment)
  //
  // Selectors are best-effort. Meet's DOM changes frequently - if scraping
  // breaks, open DevTools on a live Meet, find the elements, and update
  // the selector list below.

  let captionsInterval = null;
  let currentCaptureMeetingId = null;
  // Map of caption-block element to { speaker, text }. Lets us notice when
  // a block disappears (= caption finalized).
  let trackedBlocks = new Map();
  // Fingerprints of segments we've already sent (cleared per session)
  let sentFingerprints = new Set();
  let captionMissCount = 0;

  function setWidgetCaptionStatus(message, isError = false) {
    const toast = document.getElementById('anai-w-toast');
    if (!toast) return;
    toast.classList.toggle('error', isError);
    toast.textContent = message || '';
  }
  // Last seen "live" text per element - emit it as final when element gone
  let pendingFinalize = [];

  function findCaptionsContainer() {
    return (
      document.querySelector('[role="region"][aria-label*="captions" i]')
      || document.querySelector('[role="region"][aria-label*="caption" i]')
      || document.querySelector('div[jscontroller][class*="iOzk"]')
      || document.querySelector('.a4cQT')
      || null
    );
  }

  function tryEnableMeetCaptions() {
    const candidates = document.querySelectorAll('button[aria-label]');
    for (const btn of candidates) {
      const label = (btn.getAttribute('aria-label') || '').toLowerCase();
      if (/turn on captions|turn on subtitles|enable captions/.test(label)) {
        btn.click();
        return true;
      }
    }
    return false;
  }

  /**
   * Walk the captions container and return the visible "caption blocks".
   * A block is one speaker's currently-displayed line. Returns an array
   * of { element, speaker, text }.
   */
  function findVisibleBlocks(container) {
    const blocks = [];

    // Heuristic 1: blocks that have BOTH a name and text inside them.
    // Common Meet structures put each speaker in their own div with a name
    // span and a text span.
    const candidates = container.querySelectorAll('div');
    for (const el of candidates) {
      // Skip parents that contain other candidates (we want leaf-ish blocks)
      const text = (el.innerText || '').trim();
      if (!text || text.length < 3) continue;
      // Detect "block" pattern: short first-line speaker name, then text below
      const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
      if (lines.length < 2) continue;
      const speaker = lines[0];
      const captionText = lines.slice(1).join(' ');
      // Speaker name shouldn't be too long; caption text shouldn't be empty
      if (speaker.length > 64 || captionText.length < 2) continue;
      // Dedupe - only take the deepest matching element
      const isDescendantOfExisting = blocks.some((b) => b.element.contains(el));
      if (isDescendantOfExisting) continue;
      // Remove any existing block that is an ancestor of this one
      for (let i = blocks.length - 1; i >= 0; i--) {
        if (el.contains(blocks[i].element)) blocks.splice(i, 1);
      }
      blocks.push({ element: el, speaker, text: captionText });
    }

    return blocks;
  }

  function sendSegment(speaker, text) {
    const fp = `${speaker}|${text}`;
    if (sentFingerprints.has(fp)) return;
    sentFingerprints.add(fp);
  chrome.runtime.sendMessage({
    type: 'CAPTION_SEGMENT',
    meetingId: currentCaptureMeetingId,
    speakerLabel: speaker || 'Speaker',
    originalText: text,
    originalLanguage: 'auto',
  }).then((resp) => {
    if (!resp?.success) {
      console.warn('[ArcNotesAi] Caption segment was not accepted:', resp?.error || resp);
    }
  }).catch((err) => {
    console.warn('[ArcNotesAi] Caption segment upload failed:', err?.message || err);
  });
}

  function pollCaptions() {
    if (!currentCaptureMeetingId) return;
    const container = findCaptionsContainer();
    if (!container) {
      captionMissCount += 1;
      if (captionMissCount === 10) {
        setWidgetCaptionStatus('Waiting for Meet captions. Turn captions on if no lines appear.', true);
        tryEnableMeetCaptions();
      }
      return;
    }
    captionMissCount = 0;

    const visible = findVisibleBlocks(container);
    const visibleSet = new Set(visible.map((b) => b.element));

    // 1. Update tracked blocks with their latest text
    for (const block of visible) {
      trackedBlocks.set(block.element, { speaker: block.speaker, text: block.text });
    }

    // 2. Find blocks that disappeared since last poll, then finalize them
    const toFinalize = [];
    for (const [el, info] of trackedBlocks.entries()) {
      if (!visibleSet.has(el)) {
        toFinalize.push(info);
        trackedBlocks.delete(el);
      }
    }
    for (const info of toFinalize) {
      if (info.text && info.text.length > 1) {
        sendSegment(info.speaker, info.text);
        setWidgetCaptionStatus('Caption line saved.', false);
      }
    }
  }

  function flushAllPending() {
    for (const [, info] of trackedBlocks.entries()) {
      if (info.text && info.text.length > 1) {
        sendSegment(info.speaker, info.text);
      }
    }
    trackedBlocks.clear();
  }

  function startCaptionScraping(meetingId) {
    if (captionsInterval) clearInterval(captionsInterval);
    currentCaptureMeetingId = meetingId;
    trackedBlocks = new Map();
    sentFingerprints = new Set();
    captionMissCount = 0;

    setTimeout(() => tryEnableMeetCaptions(), 1000);
    setTimeout(() => tryEnableMeetCaptions(), 3000);

    captionsInterval = setInterval(pollCaptions, 1000);
  }

  function stopCaptionScraping() {
    if (captionsInterval) clearInterval(captionsInterval);
    captionsInterval = null;
    flushAllPending();
    currentCaptureMeetingId = null;
    trackedBlocks = new Map();
    sentFingerprints = new Set();
    captionMissCount = 0;
    setWidgetCaptionStatus('', false);
  }

  // Listen for messages from the popup/background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'GET_MEETING_INFO') {
      sendResponse({
        url: window.location.href,
        code: window.location.pathname.slice(1),
        title: document.title,
      });
    }
    if (message.type === 'START_PARTICIPANT_POLL') {
      startParticipantPolling(message.meetingId);
      startCaptionScraping(message.meetingId);
      // Show the floating widget so the user can stop / pin / monitor from
      // the Meet page itself instead of fighting with the popup.
      showWidget(message.meetingId);
      sendResponse({ ok: true });
    }
    if (message.type === 'STOP_PARTICIPANT_POLL') {
      stopParticipantPolling();
      stopCaptionScraping();
      hideWidget();
      sendResponse({ ok: true });
    }
  });
})();
