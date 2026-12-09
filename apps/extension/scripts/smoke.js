const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const manifestPath = path.join(dist, 'manifest.json');

function main() {
  assertFile(manifestPath);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assertEqual(manifest.manifest_version, 3, 'manifest_version');
  assertIncludes(manifest.permissions, 'storage', 'permissions');
  assertIncludes(manifest.permissions, 'tabCapture', 'permissions');
  assertIncludes(manifest.permissions, 'offscreen', 'permissions');
  assertIncludes(manifest.host_permissions, 'https://meet.google.com/*', 'host_permissions');
  assertIncludes(manifest.host_permissions, 'http://localhost:4000/*', 'host_permissions');

  const background = manifest.background?.service_worker;
  const popup = manifest.action?.default_popup;
  const contentScripts = manifest.content_scripts || [];
  const contentScript = contentScripts.find((script) => (script.matches || []).includes('https://meet.google.com/*'));

  assert(background, 'background service worker is configured');
  assert(popup, 'default popup is configured');
  assert(contentScript, 'Google Meet content script is configured');

  assertFile(path.join(dist, background));
  assertFile(path.join(dist, popup));
  for (const js of contentScript.js || []) {
    assertFile(path.join(dist, js));
  }

  const backgroundText = readDist(background);
  const contentText = readDist('src/content.js');
  const popupText = readDist('src/popup/popup.js');
  const popupHtml = readDist(popup);
  const offscreenText = readDist('src/offscreen.js');

  assertContains(backgroundText, 'x-arcnotes-local-token', 'background sends local token header');
  assertContains(backgroundText, 'ensureMeetContentScriptReady', 'background verifies content script before capture');
  assertContains(backgroundText, 'START_PARTICIPANT_POLL', 'background starts content capture');
  assertContains(backgroundText, 'STOP_PARTICIPANT_POLL', 'background stops content capture');
  assertContains(backgroundText, 'recordAudio', 'background honors API recordAudio flag');

  assertContains(contentText, 'START_PARTICIPANT_POLL', 'content script handles capture start');
  assertContains(contentText, 'STOP_PARTICIPANT_POLL', 'content script handles capture stop');
  assertContains(contentText, 'CAPTION_SEGMENT', 'content script forwards captions');
  assertContains(contentText, 'Waiting for Meet captions', 'content script warns when captions are missing');

  assertContains(popupText, 'renderFatal', 'popup has fatal fallback UI');
  assertContains(popupText, 'STOP_CAPTURE', 'popup can stop capture');
  assertContains(popupText, 'PIN_HIGHLIGHT', 'popup can pin highlights');
  assertContains(popupText, 'Local API Settings', 'popup exposes local API settings');
  assertContains(popupHtml, 'popup.js', 'popup loads controller script');

  assertContains(offscreenText, 'MediaRecorder', 'offscreen audio recorder exists');
  assertContains(offscreenText, 'x-arcnotes-local-token', 'offscreen sends local token header');

  console.log('Extension smoke passed');
}

function readDist(relativePath) {
  return fs.readFileSync(path.join(dist, relativePath), 'utf8');
}

function assertFile(filePath) {
  assert(fs.existsSync(filePath), `missing file: ${path.relative(root, filePath)}`);
}

function assertContains(value, expected, label) {
  assert(value.includes(expected), `${label} missing "${expected}"`);
}

function assertIncludes(list, expected, label) {
  assert(Array.isArray(list) && list.includes(expected), `${label} missing ${expected}`);
}

function assertEqual(actual, expected, label) {
  assert(actual === expected, `${label} expected ${expected}, got ${actual}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main();
