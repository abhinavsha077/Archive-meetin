const DEFAULT_API_URL = 'http://localhost:4000';
const DASHBOARD_URL = 'http://localhost:3000/dashboard';
const contentEl = document.getElementById('content');

let currentConfig = {
  apiUrl: DEFAULT_API_URL,
  localToken: '',
};
let settingsExpanded = false;
let elapsedTimer = null;
let statsTimer = null;

async function init() {
  // Clear any running timers from a previous render
  if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
  if (statsTimer) { clearInterval(statsTimer); statsTimer = null; }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isMeet = tab?.url?.match(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/);

  // sendMessage can resolve to undefined/null if the service worker was just
  // woken up or there's a transient race. Don't let that crash init().
  const [stateResp, configResp] = await Promise.all([
    chrome.runtime.sendMessage({ type: 'GET_STATE' }).catch(() => null),
    chrome.runtime.sendMessage({ type: 'GET_CONFIG' }).catch(() => null),
  ]);
  const state = stateResp?.state || {
    isCapturing: false,
    meetingId: null,
    tabId: null,
    apiUrl: DEFAULT_API_URL,
    startedAtMs: null,
  };
  const config = configResp?.config;
  currentConfig = config || currentConfig;

  if (state.isCapturing) {
    renderCapturing(state);
  } else if (isMeet) {
    renderMeetDetected(tab);
  } else {
    renderNoMeeting();
  }
}

// ─── Settings (collapsible during active capture) ──────────

function settingsHtml(config, options = {}) {
  const collapsible = !!options.collapsible;
  if (collapsible) {
    return `
      <button class="settings-toggle ${settingsExpanded ? 'open' : ''}" id="settings-toggle">
        <span>Local API Settings</span>
        <span class="chevron">v</span>
      </button>
      <div id="settings-body" style="display: ${settingsExpanded ? 'block' : 'none'}; margin-top: 8px;">
        ${settingsCard(config)}
      </div>
    `;
  }
  return settingsCard(config);
}

function settingsCard(config) {
  return `
    <div class="config-card">
      <div class="config-title">Local API Settings</div>
      <label class="field-label" for="api-url-input">API URL</label>
      <input class="input" id="api-url-input" type="url" value="${escapeAttr(config.apiUrl || DEFAULT_API_URL)}" />
      <label class="field-label" for="local-token-input">Local extension token</label>
      <input class="input" id="local-token-input" type="password" value="${escapeAttr(config.localToken || '')}" placeholder="LOCAL_EXTENSION_TOKEN" />
      <button class="btn btn-secondary config-save" id="save-config-btn">Save settings</button>
      <div class="config-help" id="config-help">Must match LOCAL_EXTENSION_TOKEN in the API .env file.</div>
    </div>
  `;
}

function bindSettings() {
  const toggle = document.getElementById('settings-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      settingsExpanded = !settingsExpanded;
      const body = document.getElementById('settings-body');
      if (body) body.style.display = settingsExpanded ? 'block' : 'none';
      toggle.classList.toggle('open', settingsExpanded);
    });
  }

  const saveBtn = document.getElementById('save-config-btn');
  if (!saveBtn) return;

  saveBtn.addEventListener('click', async () => {
    const apiUrl = document.getElementById('api-url-input').value.trim() || DEFAULT_API_URL;
    const localToken = document.getElementById('local-token-input').value.trim();
    let result;
    try {
      result = await chrome.runtime.sendMessage({
        type: 'SET_CONFIG',
        config: { apiUrl, localToken },
      });
    } catch (err) {
      result = { success: false, error: err?.message || 'Extension service worker did not respond.' };
    }

    const help = document.getElementById('config-help');
    if (result.success) {
      currentConfig = result.config;
      help.textContent = 'Settings saved.';
      help.className = 'config-help success';
    } else {
      help.textContent = result.error || 'Failed to save settings.';
      help.className = 'config-help error';
    }
  });
}

// ─── Render: Meet detected, not capturing yet ─────────────

function renderMeetDetected(tab) {
  const meetCode = tab.url.match(/\/([a-z]{3}-[a-z]{4}-[a-z]{3})/)?.[1] || '';

  contentEl.innerHTML = `
    <div class="status-card">
      <div class="status-header">
        <div class="status-dot detecting"></div>
        Google Meet Detected
      </div>
      <div class="meeting-info">
        <span class="meeting-code">${escapeHtml(meetCode)}</span>
      </div>
    </div>
    <div class="actions">
      <button class="btn btn-primary" id="start-btn">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
        </svg>
        Start Notes
      </button>
      <button class="btn btn-secondary" id="dashboard-btn">Open Dashboard</button>
    </div>
    ${settingsHtml(currentConfig)}
  `;
  bindSettings();

  document.getElementById('start-btn').addEventListener('click', async () => {
    const btn = document.getElementById('start-btn');
    btn.disabled = true;
    btn.textContent = 'Starting...';

    let result;
    try {
      result = await chrome.runtime.sendMessage({
        type: 'START_CAPTURE',
        tabId: tab.id,
        meetingUrl: tab.url,
        meetingTitle: tab.title?.replace(' - Google Meet', '').trim() || '',
      });
    } catch (err) {
      result = { success: false, error: err?.message || 'Extension service worker did not respond.' };
    }

    if (result && result.success) {
      // Render the capturing view directly from the response - avoids the
      // race where init() reads stale state before chrome.storage updates.
      renderCapturing({
        isCapturing: true,
        meetingId: result.meetingId,
        tabId: tab.id,
        startedAtMs: Date.now(),
        recordAudio: !!result.recordAudio,
      });
    } else {
      btn.disabled = false;
      btn.textContent = 'Start Notes';
      showError(result?.error || 'Failed to start capture');
    }
  });

  document.getElementById('dashboard-btn').addEventListener('click', () => {
    chrome.tabs.create({ url: DASHBOARD_URL });
  });
}

// ─── Render: Active capture (the rich session view) ───────

function renderCapturing(state) {
  const startedAt = state.startedAtMs || Date.now();

  contentEl.innerHTML = `
    <div class="session-meta">
      <span class="live"><span class="dot"></span> CAPTURING</span>
      <span class="elapsed" id="elapsed-display">00:00</span>
    </div>

    <div class="session-title" id="session-title">Loading meeting...</div>

    <div class="stat-grid">
      <div class="stat-cell"><div class="num" id="stat-segments">-</div><div class="lbl">Segments</div></div>
      <div class="stat-cell"><div class="num" id="stat-people">-</div><div class="lbl">People</div></div>
      <div class="stat-cell"><div class="num" id="stat-pins">-</div><div class="lbl">Pinned</div></div>
    </div>

    <div class="highlight-row">
      <input class="input" id="pin-note-input" type="text" placeholder="Pin a moment (optional note)" maxlength="200" />
      <button class="btn-pin" id="pin-btn" title="Mark this moment in the transcript">Pin</button>
    </div>
    <div class="pin-status" id="pin-status"></div>

    <div class="links-row">
      ${state.meetingId ? `<a href="${DASHBOARD_URL}/meetings/${escapeAttr(state.meetingId)}" target="_blank">Live transcript -></a>` : ''}
      <a href="${DASHBOARD_URL}" target="_blank">Dashboard</a>
    </div>

    <div class="actions">
      <button class="btn btn-danger" id="stop-btn">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="6" y="6" width="12" height="12" rx="2"/>
        </svg>
        Stop &amp; End Capture
      </button>
    </div>

    ${settingsHtml(currentConfig, { collapsible: true })}
  `;
  bindSettings();

  // Live elapsed timer (updates every second)
  function tickElapsed() {
    const el = document.getElementById('elapsed-display');
    if (!el) return;
    const elapsed = Date.now() - startedAt;
    el.textContent = formatDuration(elapsed);
  }
  tickElapsed();
  elapsedTimer = setInterval(tickElapsed, 1000);

  // Stats poll (every 5s)
  async function tickStats() {
    const resp = await chrome.runtime.sendMessage({ type: 'GET_STATS' }).catch(() => null);
    if (!resp?.success || !resp.stats) return;
    const titleEl = document.getElementById('session-title');
    if (titleEl && resp.stats.title) titleEl.textContent = resp.stats.title;
    const segs = document.getElementById('stat-segments');
    if (segs) segs.textContent = String(resp.stats.segmentCount ?? 0);
    const ppl = document.getElementById('stat-people');
    if (ppl) ppl.textContent = String(resp.stats.participantCount ?? 0);
    const pins = document.getElementById('stat-pins');
    if (pins) pins.textContent = String(resp.stats.highlightCount ?? 0);
  }
  tickStats();
  statsTimer = setInterval(tickStats, 5000);

  // Pin highlight
  const pinBtn = document.getElementById('pin-btn');
  const pinInput = document.getElementById('pin-note-input');
  const pinStatus = document.getElementById('pin-status');

  async function pinIt() {
    const note = pinInput.value.trim();
    pinBtn.disabled = true;
    pinStatus.className = 'pin-status';
    pinStatus.textContent = 'Pinning...';
    const resp = await chrome.runtime.sendMessage({ type: 'PIN_HIGHLIGHT', note }).catch(() => null);
    pinBtn.disabled = false;
    if (resp?.success) {
      pinInput.value = '';
      pinStatus.className = 'pin-status success';
      pinStatus.textContent = note ? `Pinned: "${truncate(note, 40)}"` : 'Moment pinned';
      tickStats();
    } else {
      pinStatus.className = 'pin-status error';
      pinStatus.textContent = resp?.error || 'Failed to pin';
    }
    setTimeout(() => { if (pinStatus) { pinStatus.textContent = ''; pinStatus.className = 'pin-status'; } }, 3000);
  }

  pinBtn.addEventListener('click', pinIt);
  pinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') pinIt();
  });

  // Stop
  document.getElementById('stop-btn').addEventListener('click', async () => {
    if (!confirm('Stop capture and finalize this meeting?')) return;
    const stopBtn = document.getElementById('stop-btn');
    stopBtn.disabled = true;
    stopBtn.textContent = 'Stopping...';
    await chrome.runtime.sendMessage({ type: 'STOP_CAPTURE' }).catch(() => {});
    // Force-clear timers + go back to "no meeting / meet detected" view.
    if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
    if (statsTimer) { clearInterval(statsTimer); statsTimer = null; }
    init();
  });
}

// ─── Render: No meeting active ────────────────────────────

function renderNoMeeting() {
  contentEl.innerHTML = `
    <div class="no-meeting">
      <div class="icon">Mic</div>
      <p style="font-weight: 500; color: #cbd5e1; margin-bottom: 6px;">No meeting detected</p>
      <p style="font-size: 12px;">Open a Google Meet call and click this extension to start capturing notes.</p>
    </div>
    <div class="actions" style="padding: 0 4px;">
      <button class="btn btn-secondary" id="open-dashboard">Open Dashboard</button>
    </div>
    ${settingsHtml(currentConfig)}
  `;
  bindSettings();

  document.getElementById('open-dashboard').addEventListener('click', () => {
    chrome.tabs.create({ url: DASHBOARD_URL });
  });
}

// ─── Helpers ──────────────────────────────────────────────

function showError(msg) {
  const el = document.createElement('div');
  el.style.cssText = 'margin-top:10px;padding:8px 12px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.2);border-radius:8px;font-size:11px;color:#f87171;';
  el.textContent = msg;
  contentEl.appendChild(el);
}

function renderFatal(err) {
  const message = err?.message || String(err || 'Unknown popup error');
  contentEl.innerHTML = `
    <div class="status-card">
      <div class="status-header">
        <div class="status-dot idle"></div>
        Extension needs attention
      </div>
      <div class="meeting-info">
        ArcNotesAi could not load its controls.
      </div>
      <div style="margin-top:10px;font-size:11px;color:#f87171;line-height:1.4;word-break:break-word;">
        ${escapeHtml(message)}
      </div>
    </div>
    <div class="actions">
      <button class="btn btn-secondary" id="retry-popup">Retry</button>
      <button class="btn btn-secondary" id="open-dashboard">Open Dashboard</button>
    </div>
    ${settingsHtml(currentConfig)}
  `;
  bindSettings();
  document.getElementById('retry-popup')?.addEventListener('click', () => {
    init().catch(renderFatal);
  });
  document.getElementById('open-dashboard')?.addEventListener('click', () => {
    chrome.tabs.create({ url: DASHBOARD_URL });
  });
}

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '...' : s;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHtml(value);
}

// Cleanup timers when popup closes
window.addEventListener('unload', () => {
  if (elapsedTimer) clearInterval(elapsedTimer);
  if (statsTimer) clearInterval(statsTimer);
});

init().catch(renderFatal);
