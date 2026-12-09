#!/usr/bin/env node
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'apps', 'web');
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
const port = Number(process.env.SMOKE_WEB_PORT || 3100);

async function main() {
  const child = spawn(process.execPath, [nextBin, 'start', '--port', String(port)], {
    cwd: webDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || `http://localhost:${port}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const logs = [];
  child.stdout.on('data', (chunk) => logs.push(chunk.toString()));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString()));

  try {
    await waitForRoute('/login');

    const login = await request('GET', '/login');
    assert(login.statusCode === 200, `expected /login 200, got ${login.statusCode}`);
    assert(login.body.includes('Continue with Google'), 'expected login page to render Google sign-in');

    const dashboard = await request('GET', '/dashboard');
    assert([307, 308].includes(dashboard.statusCode), `expected unauthenticated /dashboard redirect, got ${dashboard.statusCode}`);
    assert((dashboard.headers.location || '').includes('/login'), 'expected /dashboard redirect to /login');

    console.log('Web smoke passed');
  } finally {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }

  function request(method, urlPath) {
    return httpRequest(port, method, urlPath);
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(`${message}\n\nWeb logs:\n${logs.join('').slice(-3000)}`);
    }
  }
}

async function waitForRoute(urlPath) {
  const deadline = Date.now() + 20000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const res = await httpRequest(port, 'GET', urlPath);
      if (res.statusCode) return;
    } catch (err) {
      lastError = err;
    }
    await delay(300);
  }
  throw new Error(`Web app did not start on port ${port}: ${lastError?.message || 'timeout'}`);
}

function httpRequest(portNumber, method, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: portNumber,
      path: urlPath,
      method,
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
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
