// ArcNotesAi Extension - Offscreen audio capture
// Produces SELF-CONTAINED audio files every CHUNK_DURATION_MS. We accomplish
// this by stopping and restarting the MediaRecorder for each chunk so each
// upload is a complete WebM file with its own header - that's required for
// Whisper / any standalone transcriber to parse it.
//
// (Naive `mediaRecorder.start(3000)` produces continuation fragments that are
// only valid when concatenated to the first chunk.)

const CHUNK_DURATION_MS = 10000;

let stream = null;
let recorder = null;
let chunkIndex = 0;
let currentMeetingId = null;
let currentApiUrl = null;
let currentLocalToken = null;
let recording = false;
let chunkLoopAbort = false;

chrome.runtime.onMessage.addListener(async (message) => {
  if (message.target !== 'offscreen') return;

  if (message.type === 'START_RECORDING') {
    await startRecording(message.streamId, message.meetingId, message.apiUrl, message.localToken);
  }

  if (message.type === 'STOP_RECORDING') {
    await stopRecording();
  }
});

async function startRecording(streamId, meetingId, apiUrl, localToken) {
  if (recording) return;

  currentMeetingId = meetingId;
  currentApiUrl = String(apiUrl || 'http://localhost:4000').replace(/\/+$/, '');
  currentLocalToken = localToken || '';
  chunkIndex = 0;
  chunkLoopAbort = false;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId,
        },
      },
      video: false,
    });
  } catch (err) {
    chrome.runtime.sendMessage({ type: 'CAPTURE_ERROR', error: err.message });
    return;
  }

  recording = true;
  chrome.runtime.sendMessage({ type: 'RECORDING_STARTED' });

  // Run the chunk loop. Each iteration captures one self-contained chunk.
  runChunkLoop();
}

async function runChunkLoop() {
  while (recording && !chunkLoopAbort) {
    try {
      await captureOneChunk();
    } catch (err) {
      console.error('[ArcNotesAi] chunk capture error:', err);
      // Brief pause then keep going so a single bad chunk doesn't kill capture
      await sleep(500);
    }
  }
}

function captureOneChunk() {
  return new Promise((resolve) => {
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    recorder = new MediaRecorder(stream, { mimeType });
    const blobs = [];

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) blobs.push(event.data);
    };

    recorder.onstop = async () => {
      const blob = new Blob(blobs, { type: mimeType });
      // Don't bother uploading if the chunk is tiny (no audio captured)
      if (blob.size > 1000) {
        try {
          const audioBase64 = await blobToBase64(blob);
          const indexAtUpload = chunkIndex;
          chunkIndex++;
          const res = await fetch(`${currentApiUrl}/extension/local/${currentMeetingId}/ingest-chunk`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-arcnotes-local-token': currentLocalToken,
            },
            body: JSON.stringify({ audioBase64, chunkIndex: indexAtUpload }),
          });
          if (!res.ok) {
            console.warn('[ArcNotesAi] Chunk upload non-2xx:', res.status);
          }
        } catch (err) {
          // Network errors here are usually transient (API restarting, etc).
          // Use warn so they're not flagged as scary errors in chrome://extensions.
          console.warn('[ArcNotesAi] Chunk upload failed (will retry next chunk):', err?.message || err);
        }
      }
      resolve();
    };

    recorder.start();
    // Stop after CHUNK_DURATION_MS. The onstop handler fires asynchronously
    // and resolves this promise.
    setTimeout(() => {
      if (recorder && recorder.state === 'recording') {
        recorder.stop();
      }
    }, CHUNK_DURATION_MS);
  });
}

async function stopRecording() {
  recording = false;
  chunkLoopAbort = true;

  // Cleanly stop the in-flight recorder if any
  if (recorder && recorder.state === 'recording') {
    try {
      recorder.stop();
    } catch {}
  }

  // Give the last chunk a moment to upload before tearing down the stream
  await sleep(200);

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }

  stream = null;
  recorder = null;
  currentMeetingId = null;
  currentApiUrl = null;
  currentLocalToken = null;
  chunkIndex = 0;
  chrome.runtime.sendMessage({ type: 'RECORDING_STOPPED' });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function blobToBase64(blob) {
  return new Promise(async (resolve, reject) => {
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      // Process in chunks to avoid call-stack overflow on big buffers
      const CHUNK_SIZE = 32768;
      for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK_SIZE));
      }
      resolve(btoa(binary));
    } catch (err) {
      reject(err);
    }
  });
}
