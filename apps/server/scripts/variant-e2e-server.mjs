import { chessGames } from '../../../packages/game-registry/src/index.ts';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const directory = await mkdtemp(join(tmpdir(), 'iva-variant-browser-'));
const port = process.argv[2] ?? '5291';
const env = { ...process.env, NODE_ENV: 'test', PORT: port, HOST: '127.0.0.1',
  PUBLIC_ORIGIN: 'http://127.0.0.1:' + port, STATIC_DIR: join(root, 'dist') };
for (const { chess } of chessGames) {
  if (chess.database) env[chess.database.environment] = join(directory, chess.database.file);
}
const child = spawn(process.execPath, ['dist-server/main.js'], { cwd: root, env, stdio: 'inherit' });
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => child.kill(signal));
child.once('error', async error => { console.error(error.message); await rm(directory, { recursive: true, force: true }); process.exitCode = 1; });
child.once('exit', async code => { await rm(directory, { recursive: true, force: true }); process.exitCode = code ?? 1; });
