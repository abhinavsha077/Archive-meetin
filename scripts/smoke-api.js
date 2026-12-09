#!/usr/bin/env node
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.SMOKE_API_PORT || 4100);
const apiEntry = path.join(root, 'apps', 'api', 'dist', 'main.js');

async function main() {
  const childEnv = normalizeWindowsEnv({
    ...process.env,
    API_PORT: String(port),
    NODE_ENV: 'test',
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    JWT_SECRET: process.env.JWT_SECRET || 'smoke-jwt-secret',
    DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/arcnotesai',
    LOCAL_EXTENSION_TOKEN: process.env.LOCAL_EXTENSION_TOKEN || 'smoke-local-token',
    LOCAL_DEV_USER_EMAIL: process.env.LOCAL_DEV_USER_EMAIL || 'local-dev@arcnotesai.test',
  });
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
    await waitForHealth(port, logs, () => ({ childExit, childError }));

    const health = await request('GET', '/health');
    assert(health.statusCode === 200, `expected /health 200, got ${health.statusCode}`);
    assert(JSON.parse(health.body).status === 'ok', 'expected /health status ok');

    const meetings = await request('GET', '/meetings');
    assert(meetings.statusCode === 401, `expected unauthenticated /meetings 401, got ${meetings.statusCode}`);

    const extensionStart = await request('POST', '/extension/local/start-capture', {
      body: JSON.stringify({ meetingUrl: 'https://meet.google.com/abc-defg-hij' }),
      headers: { 'content-type': 'application/json' },
    });
    assert(extensionStart.statusCode === 401, `expected extension start without token 401, got ${extensionStart.statusCode}`);

    console.log('API smoke passed');
  } finally {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }

  function request(method, urlPath, options = {}) {
    return httpRequest(port, method, urlPath, options);
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(`${message}\n\nAPI logs:\n${logs.join('').slice(-3000)}`);
    }
  }
}

async function waitForHealth(portNumber, logs, getChildState) {
  const deadline = Date.now() + 30000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const res = await httpRequest(portNumber, 'GET', '/health');
      if (res.statusCode === 200) return;
    } catch (err) {
      lastError = err;
    }
    const childState = getChildState();
    if (childState.childError) throw childState.childError;
    if (childState.childExit) break;
    await delay(300);
  }
  throw new Error(`API did not become healthy on port ${portNumber}: ${lastError?.message || 'timeout'}\n\nAPI logs:\n${logs.join('').slice(-3000)}`);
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

function httpRequest(portNumber, method, urlPath, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: portNumber,
      path: urlPath,
      method,
      headers: options.headers || {},
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
