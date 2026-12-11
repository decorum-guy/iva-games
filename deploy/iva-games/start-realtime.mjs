import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const env = process.env;
const children = new Set();
let stopping = false;

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
}
function start(file, environment) {
  const child = spawn(process.execPath, [file], { stdio: 'inherit', env: environment });
  children.add(child);
  child.once('error', () => { process.exitCode = 1; stop(); });
  child.once('close', code => {
    children.delete(child);
    if (!stopping || code !== 0) process.exitCode = 1;
    stop();
  });
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
start('/app/dist-realtime/main.js', env);
// The Forpost reader verifies a genuinely empty volume at first startup.
const deadline = Date.now() + 30_000;
while (!stopping && Date.now() < deadline) {
  const forpost = await fetch('http://127.0.0.1:4331/health/ready', {
    signal: AbortSignal.timeout(1000),
  }).catch(() => null);
  if (!stopping && forpost?.ok) {
    const databasePath = env.REALTIME_TYAGA_DATABASE_PATH ?? '/data/tyaga/realtime.sqlite';
    mkdirSync(dirname(databasePath), { recursive: true, mode: 0o700 });
    start('/app/dist-tyaga-realtime/main.js', { ...env, REALTIME_PORT: '4320', REALTIME_DATABASE_PATH: databasePath,
      REALTIME_TRUSTED_KEYS_FILE: env.REALTIME_TYAGA_TRUSTED_KEYS_FILE ?? '/run/iva-realtime/trusted-keys.json',
      REALTIME_ALLOWED_ORIGINS: env.REALTIME_PUBLIC_ORIGIN,
      REALTIME_MAX_MATCHES: env.REALTIME_TYAGA_MAX_MATCHES ?? '1',
      REALTIME_REVISION: env.IVA_BUILD_SHA,
    });
    break;
  }
  await delay(200);
}
if (!stopping && children.size !== 2) {
  console.error('Realtime startup did not reach both games');
  process.exitCode = 1;
  stop();
}
