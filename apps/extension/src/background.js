const DEFAULT_API_URL = 'http://localhost:4000';
const OFFSCREEN_PATH = 'src/offscreen.html';
const STATE_KEY = 'captureState';

const EMPTY_STATE = {
  isCapturing: false,
  meetingId: null,
  tabId: null,
  apiUrl: DEFAULT_API_URL,
};

// ─── Persistent state helpers ───────────────────────────────
// Service worker can be terminated at any time (MV3). Always read/write to
// chrome.storage.local so the popup sees consistent state.

async function getCaptureState() {
  const stored = await chrome.storage.local.get(STATE_KEY);
  return stored[STATE_KEY] || EMPTY_STATE;
}

async function setCaptureState(state) {
  await chrome.storage.local.set({ [STATE_KEY]: state });
}

async function clearCaptureState() {
  await chrome.storage.local.remove(STATE_KEY);
}

// ─── Message router ─────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'RECORDING_STARTED') {
    console.log('[ArcNotesAi] Recording started');
    return;
  }
  if (message.type === 'RECORDING_STOPPED') {
    console.log('[ArcNotesAi] Recording stopped');
    closeOffscreenDocument();
    clearCaptureState();
    return;
  }
  if (message.type === 'CAPTURE_ERROR') {
    console.error('[ArcNotesAi] Capture error:', message.error);
    clearCaptureState();
    closeOffscreenDocument();
    return;
  }

  switch (message.type) {
    case 'GET_STATE':
      getCaptureState().then((state) => sendResponse({ state }));
      return true;

    case 'GET_CONFIG':
      getConfig().then((config) => sendResponse({ config }));
      return true;

    case 'SET_CONFIG':
      setConfig(message.config)
        .then((config) => sendResponse({ success: true, config }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    case 'START_CAPTURE':
      handleStartCapture(message.tabId, message.meetingUrl, message.meetingTitle)
        .then((result) => sendResponse({
          success: true,
          meetingId: result.meetingId,
          attached: result.attached,
          recordAudio: result.recordAudio,
        }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    case 'STOP_CAPTURE':
      handleStopCapture()
        .then(() => sendResponse({ success: true }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    case 'MEETING_DETECTED':
      console.log('[ArcNotesAi] Meeting detected:', message.meetingUrl);
      sendResponse({ acknowledged: true });
      break;

    case 'PARTICIPANTS_UPDATE':
      forwardParticipants(message.meetingId, message.participants)
        .then(() => sendResponse({ success: true }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    case 'CAPTION_SEGMENT':
      forwardCaptionSegment(message)
        .then(() => sendResponse({ success: true }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    case 'PIN_HIGHLIGHT':
      pinHighlight(message.note)
        .then((segment) => sendResponse({ success: true, segment }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    case 'GET_STATS':
      getStats()
        .then((stats) => sendResponse({ success: true, stats }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;

    default:
      sendResponse({ error: 'Unknown message type' });
  }
});

async function pinHighlight(note) {
  const state = await getCaptureState();
  if (!state.isCapturing || !state.meetingId) {
    throw new Error('Not currently capturing a meeting');
  }
  const config = state.localToken
    ? { apiUrl: state.apiUrl || DEFAULT_API_URL, localToken: state.localToken }
    : await getConfig();
  const res = await fetch(`${config.apiUrl}/extension/local/${state.meetingId}/highlight`, {
    method: 'POST',
    headers: localHeaders(config),
    body: JSON.stringify({ note: note || '' }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status} ${text}`);
  }
  return res.json();
}

async function getStats() {
  const state = await getCaptureState();
  if (!state.isCapturing || !state.meetingId) {
    return null;
  }
  const config = state.localToken
    ? { apiUrl: state.apiUrl || DEFAULT_API_URL, localToken: state.localToken }
    : await getConfig();
  const res = await fetch(`${config.apiUrl}/extension/local/${state.meetingId}/stats`, {
    headers: localHeaders(config),
  });
  if (!res.ok) return null;
  return res.json();
}

async function forwardParticipants(meetingId, participants) {
  if (!meetingId || !Array.isArray(participants) || participants.length === 0) return;
  const config = await getActiveConfig();
  if (!config.localToken) return;
  const res = await fetch(`${config.apiUrl}/extension/local/${meetingId}/participants`, {
    method: 'POST',
    headers: localHeaders(config),
    body: JSON.stringify({ participants }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Participants upload failed: ${res.status}${text ? ` ${text}` : ''}`);
  }
}

async function forwardCaptionSegment(message) {
  if (!message.meetingId || !message.originalText) return;
  const config = await getActiveConfig();
  if (!config.localToken) return;
  const res = await fetch(`${config.apiUrl}/extension/local/${message.meetingId}/segment`, {
    method: 'POST',
    headers: localHeaders(config),
    body: JSON.stringify({
      speakerLabel: message.speakerLabel || 'Speaker',
      originalText: message.originalText,
      originalLanguage: message.originalLanguage || 'auto',
      tags: ['caption'],
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Caption upload failed: ${res.status}${text ? ` ${text}` : ''}`);
  }
}

async function getActiveConfig() {
  const state = await getCaptureState();
  if (state.localToken) {
    return {
      apiUrl: normalizeApiUrl(state.apiUrl || DEFAULT_API_URL),
      localToken: state.localToken,
    };
  }
  return getConfig();
}

async function getConfig() {
  const stored = await chrome.storage.local.get(['apiUrl', 'localToken']);
  return {
    apiUrl: normalizeApiUrl(stored.apiUrl || DEFAULT_API_URL),
    localToken: stored.localToken || '',
  };
}

async function setConfig(config) {
  const next = {
    apiUrl: normalizeApiUrl(config?.apiUrl || DEFAULT_API_URL),
    localToken: config?.localToken || '',
  };
  await chrome.storage.local.set(next);
  return next;
}

function normalizeApiUrl(url) {
  return String(url || DEFAULT_API_URL).replace(/\/+$/, '');
}

function localHeaders(config) {
  return {
    'Content-Type': 'application/json',
    'x-arcnotes-local-token': config.localToken,
  };
}

// ─── Capture lifecycle ──────────────────────────────────────

async function handleStartCapture(tabId, meetingUrl, meetingTitle) {
  const config = await getConfig();
  if (!config.localToken) {
    throw new Error('Set LOCAL_EXTENSION_TOKEN in extension settings first.');
  }

  await ensureMeetContentScriptReady(tabId);

  // Always attempt to attach to an existing meeting for this URL - avoids the
  // "duplicate meeting" issue when the user has already pasted the link from
  // the dashboard. Backend returns `attached: true` when it reused an existing
  // meeting, or `attached: false` when it had to create a new one.
  const meetingRes = await fetch(`${config.apiUrl}/extension/local/start-capture`, {
    method: 'POST',
    headers: localHeaders(config),
    body: JSON.stringify({
      meetingUrl,
      title: meetingTitle || `Meeting - ${new Date().toLocaleTimeString()}`,
      attachToExisting: true,
    }),
  });

  if (!meetingRes.ok) {
    const text = await meetingRes.text().catch(() => '');
    throw new Error(`Failed to create meeting: ${meetingRes.status}${text ? ` ${text}` : ''}`);
  }

  const result = await meetingRes.json();
  const meetingId = result.meetingId || result.meeting?.id;
  const recordAudio = !!result.recordAudio;

  // Only start the audio recorder when the server has a real transcriber
  // (i.e. OPENAI_API_KEY is set). Otherwise the chunks would just upload to
  // nothing - Meet caption scraping is the active transcription path.
  if (recordAudio) {
    const streamId = await getTabCaptureStreamId(tabId);
    await ensureOffscreenDocument();
    chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'START_RECORDING',
      streamId,
      meetingId,
      apiUrl: config.apiUrl,
      localToken: config.localToken,
    });
  } else {
    console.log('[ArcNotesAi] Audio recording skipped (no OPENAI_API_KEY) - using Meet caption scraping.');
  }

  await setCaptureState({
    isCapturing: true,
    meetingId,
    tabId,
    apiUrl: config.apiUrl,
    localToken: config.localToken,
    startedAtMs: Date.now(),
    recordAudio,
  });

  // Tell content script to start scraping Meet captions + participants.
  const contentStarted = await chrome.tabs
    .sendMessage(tabId, { type: 'START_PARTICIPANT_POLL', meetingId })
    .catch((err) => ({ ok: false, error: err?.message || String(err) }));

  if (!contentStarted?.ok) {
    console.warn('[ArcNotesAi] Meet content script did not start capture:', contentStarted?.error || contentStarted);
  }

  return { meetingId, attached: !!result.attached, recordAudio };
}

async function ensureMeetContentScriptReady(tabId) {
  const response = await chrome.tabs
    .sendMessage(tabId, { type: 'GET_MEETING_INFO' })
    .catch((err) => ({ error: err?.message || String(err) }));

  if (!response || response.error) {
    throw new Error('ArcNotesAi cannot reach the Google Meet page. Reload the Meet tab, then start capture again.');
  }
}

async function handleStopCapture() {
  const state = await getCaptureState();
  if (state.meetingId) {
    // Only signal the recorder if we actually had one running
    if (state.recordAudio) {
      chrome.runtime.sendMessage({ target: 'offscreen', type: 'STOP_RECORDING' });
    }

    if (state.tabId) {
      chrome.tabs.sendMessage(state.tabId, { type: 'STOP_PARTICIPANT_POLL' }).catch(() => {});
    }

    // Use the same config that was active when capture started, so the right
    // localToken is sent even if the user changed settings mid-capture.
    const config = state.localToken
      ? { apiUrl: state.apiUrl || DEFAULT_API_URL, localToken: state.localToken }
      : await getConfig();
    await fetch(`${config.apiUrl}/extension/local/${state.meetingId}/stop-capture`, {
      method: 'POST',
      headers: localHeaders(config),
    }).catch(() => {});
  }

  await clearCaptureState();
  await closeOffscreenDocument();
}

function getTabCaptureStreamId(tabId) {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (streamId) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(streamId);
      }
    });
  });
}

async function ensureOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)],
  });
  if (existingContexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: chrome.runtime.getURL(OFFSCREEN_PATH),
    reasons: ['USER_MEDIA'],
    justification: 'Capture meeting tab audio for live transcription',
  });
}

async function closeOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
  });
  if (existingContexts.length > 0) {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url?.includes('meet.google.com')) {
    const meetCodeMatch = tab.url?.match(/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})/);
    if (meetCodeMatch) {
      console.log('[ArcNotesAi] Google Meet tab detected:', meetCodeMatch[1]);
    }
  }
});

// On extension reload / install, clear stale capture state - there's no
// MediaRecorder running anymore, but storage might still say isCapturing=true.
chrome.runtime.onStartup.addListener(() => {
  clearCaptureState();
});
chrome.runtime.onInstalled.addListener(() => {
  clearCaptureState();
});
