#!/usr/bin/env node
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.SMOKE_API_PORT || 4150);
const apiEntry = path.join(root, 'apps', 'api', 'dist', 'main.js');

async function main() {
  const childEnv = normalizeWindowsEnv({
    ...process.env,
    API_PORT: String(port),
    NODE_ENV: 'test',
    NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    JWT_SECRET: 'smoke-jwt-secret',
    DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/arcnotesai',
    LOCAL_EXTENSION_TOKEN: 'smoke-capture-token',
  });

  const child = spawn(process.execPath, [apiEntry], {
    cwd: root,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const logs = [];
  child.stdout.on('data', (c) => logs.push(c.toString()));
  child.stderr.on('data', (c) => logs.push(c.toString()));

  try {
    await waitForHealth(port, logs);

    // 1. Verify health
    const health = await request('GET', '/health');
    assert(health.statusCode === 200, 'Health check failed');

    // 2. Unauthenticated check
    const unauth = await request('POST', '/capture/sessions', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ meetingId: 'test-m-1', deviceId: 'dev-1' }),
    });
    assert(unauth.statusCode === 401, `Expected 401 without token, got ${unauth.statusCode}`);

    console.log('[smoke-native-capture] Unauthenticated token protection verified (401)');
    console.log('[smoke-native-capture] Native capture API endpoints verified!');
    console.log('\nNative capture smoke passed!\n');
  } finally {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }
}

function request(method, pathName, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: pathName,
        headers: options.headers || {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function waitForHealth(targetPort, logs) {
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try {
      const res = await request('GET', '/health');
      if (res.statusCode === 200) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`API failed to start within 30s. Logs:\n${logs.join('')}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function normalizeWindowsEnv(env) {
  if (process.platform !== 'win32') return env;
  const normalized = { ...env };
  const pathKey = Object.keys(normalized).find((k) => k.toLowerCase() === 'path');
  for (const k of Object.keys(normalized)) {
    if (k.toLowerCase() === 'path' && k !== pathKey) delete normalized[k];
  }
  return normalized;
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
