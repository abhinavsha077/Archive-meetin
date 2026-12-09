#!/usr/bin/env node
const { execFileSync } = require('child_process');
const path = require('path');

const npmCli = process.platform === 'win32'
  ? path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  : null;
const npmCommand = npmCli ? process.execPath : 'npm';
const steps = [
  ['db:generate', ['run', 'db:generate'], 120000],
  ['build', ['run', 'build'], 360000],
  ['smoke:api', ['run', 'smoke:api'], 90000],
  ['smoke:web', ['run', 'smoke:web'], 90000],
  ['smoke:local-ai', ['run', 'smoke:local-ai'], 120000],
  ['smoke:extension', ['run', 'smoke:extension'], 90000],
];

async function main() {
  for (const [label, args, timeout] of steps) {
    console.log(`\n[verify:no-docker] ${label}`);
    run(npmCommand, npmCli ? [npmCli, ...args] : args, timeout);
  }
  console.log('\nverify:no-docker passed');
}

function run(command, args, timeout) {
  execFileSync(command, args, {
    stdio: 'inherit',
    timeout,
    windowsHide: true,
    env: normalizeWindowsEnv({
      ...process.env,
      NEXT_TELEMETRY_DISABLED: process.env.NEXT_TELEMETRY_DISABLED || '1',
    }),
  });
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

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
