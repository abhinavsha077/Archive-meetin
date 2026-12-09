#!/usr/bin/env node
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.SMOKE_E2E_API_PORT || 4200);
const apiEntry = path.join(root, 'apps', 'api', 'dist', 'main.js');
const env = readEnv(path.join(root, '.env'));
const localToken = process.env.LOCAL_EXTENSION_TOKEN || env.LOCAL_EXTENSION_TOKEN;

async function main() {
  assert(localToken, 'LOCAL_EXTENSION_TOKEN must be set in .env or the process environment');

  const childEnv = normalizeWindowsEnv({
    ...process.env,
    API_PORT: String(port),
    NODE_ENV: 'development',
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    JWT_SECRET: process.env.JWT_SECRET || env.JWT_SECRET || 'smoke-jwt-secret',
    DATABASE_URL: process.env.DATABASE_URL || env.DATABASE_URL,
    LOCAL_EXTENSION_TOKEN: localToken,
    LOCAL_DEV_USER_EMAIL: process.env.LOCAL_DEV_USER_EMAIL || env.LOCAL_DEV_USER_EMAIL || 'local-dev@arcnotesai.test',
  });

  assert(childEnv.DATABASE_URL, 'DATABASE_URL must be set; start Postgres and run npm run db:push first');

  const child = spawn(process.execPath, [apiEntry], {
    cwd: root,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const logs = [];
  let childExit = null;
  let childError = null;
  child.stdout.on('data', (chunk) => logs.push(chunk.toString()));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString()));
  child.on('error', (err) => {
    childError = err;
    logs.push(`child process error: ${err.message}\n`);
  });
  child.on('exit', (code, signal) => {
    childExit = { code, signal };
    logs.push(`child process exited: code=${code} signal=${signal}\n`);
  });

  try {
    await waitForHealth(() => ({ childExit, childError, logs }));

    const missingToken = await request('POST', '/extension/local/start-capture', {
      meetingUrl: 'https://meet.google.com/abc-defg-hij',
    });
    assert(missingToken.statusCode === 401, `expected missing token 401, got ${missingToken.statusCode}`);

    const wrongToken = await request('POST', '/extension/local/start-capture', {
      meetingUrl: 'https://meet.google.com/abc-defg-hij',
    }, 'wrong-token');
    assert(wrongToken.statusCode === 401, `expected wrong token 401, got ${wrongToken.statusCode}`);

    const start = await request('POST', '/extension/local/start-capture', {
      meetingUrl: 'https://meet.google.com/abc-defg-hij',
      title: `Smoke Extension ${new Date().toISOString()}`,
    }, localToken);
    assert(start.statusCode === 201, `expected start-capture 201, got ${start.statusCode}: ${start.body}`);
    const started = parseJson(start.body);
    assert(started.meetingId, 'start-capture did not return meetingId');
    assert(started.recordAudio === Boolean(process.env.OPENAI_API_KEY || env.OPENAI_API_KEY), 'recordAudio flag does not match OpenAI config');

    const meetingId = started.meetingId;
    const segment = await request('POST', `/extension/local/${meetingId}/segment`, {
      speakerLabel: 'Asha',
      originalText: 'Haan, maine kal wala task complete kar diya hai.',
      originalLanguage: 'hi',
      startMs: 0,
      endMs: 3500,
    }, localToken);
    assert(segment.statusCode === 201, `expected segment ingest 201, got ${segment.statusCode}: ${segment.body}`);
    const createdSegment = parseJson(segment.body);
    assert(createdSegment.originalText.includes('task complete'), 'segment response did not include captured text');
    assert(createdSegment.englishText, 'segment response did not include englishText');

    const highlight = await request('POST', `/extension/local/${meetingId}/highlight`, {
      note: 'Follow up on launch checklist',
      atMs: 3600,
    }, localToken);
    assert(highlight.statusCode === 201, `expected highlight 201, got ${highlight.statusCode}: ${highlight.body}`);

    const stats = await rawRequest('GET', `/extension/local/${meetingId}/stats`, undefined, localToken);
    assert(stats.statusCode === 200, `expected stats 200, got ${stats.statusCode}: ${stats.body}`);
    const parsedStats = parseJson(stats.body);
    assert(parsedStats.segmentCount >= 1, `expected at least one caption segment, got ${parsedStats.segmentCount}`);
    assert(parsedStats.highlightCount >= 1, `expected at least one highlight, got ${parsedStats.highlightCount}`);

    const stop = await request('POST', `/extension/local/${meetingId}/stop-capture`, {}, localToken);
    assert(stop.statusCode === 201, `expected stop-capture 201, got ${stop.statusCode}: ${stop.body}`);
    assert(parseJson(stop.body).status === 'processing', 'stop-capture did not mark meeting processing');

    console.log(`Local extension E2E smoke passed for meeting ${meetingId}`);
  } finally {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }

  function request(method, urlPath, body, token) {
    return rawRequest(method, urlPath, body, token);
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(`${message}\n\nAPI logs:\n${logs.join('').slice(-3000)}`);
    }
  }
}

async function waitForHealth(getChildState) {
  const deadline = Date.now() + 30000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const res = await rawRequest('GET', '/health');
      if (res.statusCode === 200) return;
    } catch (err) {
      lastError = err;
    }
    const state = getChildState();
    if (state.childError) throw state.childError;
    if (state.childExit) break;
    await delay(300);
  }
  const state = getChildState();
  throw new Error(`API did not become healthy on port ${port}: ${lastError?.message || 'timeout'}\n\nAPI logs:\n${state.logs.join('').slice(-3000)}`);
}

function rawRequest(method, urlPath, body, token) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const headers = {};
    if (payload) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = Buffer.byteLength(payload);
    }
    if (token) headers['x-arcnotes-local-token'] = token;

    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: urlPath,
      method,
      headers,
    }, (res) => {
      let responseBody = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        responseBody += chunk;
      });
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: responseBody }));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function readEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const parsed = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx < 1) continue;
    parsed[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
  }
  return parsed;
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Expected JSON response, got: ${text.slice(0, 300)}`);
  }
}

function normalizeWindowsEnv(env) {
  if (process.platform !== 'win32') return env;
  const normalized = { ...env };
  const pathKey = Object.keys(normalized).find((key) => key.toLowerCase() === 'path');
  for (const key of Object.keys(normalized)) {
    if (key.toLowerCase() === 'path' && key !== pathKey) delete normalized[key];
  }
  return normalized;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
