#!/usr/bin/env node
const fs = require('fs');
const net = require('net');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const envPath = path.join(root, '.env');

const requiredFiles = [
  'docker-compose.yml',
  'packages/db/prisma/schema.prisma',
  'apps/api/dist/main.js',
  'apps/web/.next/BUILD_ID',
  'apps/extension/dist/manifest.json',
  'node_modules/@prisma/client',
];

const requiredEnv = [
  'DATABASE_URL',
  'JWT_SECRET',
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_API_URL',
  'LOCAL_EXTENSION_TOKEN',
  'LOCAL_DEV_USER_EMAIL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
];

async function main() {
  const results = [];
  results.push(checkNode());
  results.push(checkCommand('docker', ['--version'], 'Docker CLI'));
  results.push(...checkFiles());
  results.push(...checkEnv());
  results.push(await checkPort(3000, 'Web'));
  results.push(await checkPort(4000, 'API'));
  results.push(await checkPort(5432, 'Postgres'));

  const failed = results.filter((r) => r.status === 'fail');
  const warned = results.filter((r) => r.status === 'warn');
  const info = results.filter((r) => r.status === 'info');

  for (const r of results) {
    const marker = r.status === 'pass'
      ? 'PASS'
      : r.status === 'warn'
        ? 'WARN'
        : r.status === 'info'
          ? 'INFO'
          : 'FAIL';
    console.log(`${marker} ${r.label}${r.detail ? ` - ${r.detail}` : ''}`);
  }

  console.log('');
  if (failed.length > 0) {
    console.log(`Readiness check failed: ${failed.length} blocking issue(s), ${warned.length} warning(s), ${info.length} info item(s).`);
    process.exitCode = 1;
  } else {
    console.log(`Readiness check passed with ${warned.length} warning(s), ${info.length} info item(s).`);
  }
}

function checkNode() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    return result('fail', 'Node.js', `found ${process.version}, need >=18`);
  }
  return result('pass', 'Node.js', process.version);
}

function checkCommand(command, args, label) {
  try {
    const output = execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    return result('pass', label, output.split(/\r?\n/)[0]);
  } catch {
    return result('fail', label, `${command} is not available on PATH`);
  }
}

function checkFiles() {
  return requiredFiles.map((relative) => {
    const exists = fs.existsSync(path.join(root, relative));
    return result(exists ? 'pass' : 'fail', relative, exists ? '' : 'missing');
  });
}

function checkEnv() {
  if (!fs.existsSync(envPath)) {
    return [result('fail', '.env', 'missing; copy .env.example to .env')];
  }

  const env = parseEnv(fs.readFileSync(envPath, 'utf8'));
  const checks = [];
  for (const key of requiredEnv) {
    const value = env[key];
    const isPlaceholder = !value || /^(your-|change-this|change-me)/i.test(value);
    checks.push(result(isPlaceholder ? 'fail' : 'pass', `.env ${key}`, isPlaceholder ? 'missing or placeholder' : 'set'));
  }
  const translationProvider = env.TRANSLATION_PROVIDER || 'auto';
  checks.push(result('info', 'Translation mode', `TRANSLATION_PROVIDER=${translationProvider}`));
  checks.push(result(
    'info',
    'Offline translation sidecar',
    env.ARGOS_TRANSLATE_URL ? `Argos/LibreTranslate at ${env.ARGOS_TRANSLATE_URL}` : 'not configured; using local glossary fallback',
  ));
  checks.push(result(
    'info',
    'Audio ASR',
    env.OPENAI_API_KEY ? 'OpenAI Whisper enabled' : 'OpenAI not configured; extension uses Google Meet captions only',
  ));
  return checks;
}

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx < 1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    value = value.replace(/^["']|["']$/g, '');
    out[key] = value;
  }
  return out;
}

function checkPort(port, label) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(result('warn', `${label} port ${port}`, 'already in use')));
    server.once('listening', () => {
      server.close(() => resolve(result('pass', `${label} port ${port}`, 'available')));
    });
    server.listen(port, '127.0.0.1');
  });
}

function result(status, label, detail) {
  return { status, label, detail };
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
