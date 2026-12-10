import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repository = fileURLToPath(new URL('../../../', import.meta.url));
const port = Number(process.env.HOTEL_E2E_PORT ?? '5196');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid isolated test port');
for (const file of ['dist-platform/main.js', 'apps/portal/dist/index.html']) {
  if (!existsSync(join(repository, file))) throw new Error(`Missing ${file}: run npm run build:foundation before the browser suite`);
}
const directory = mkdtempSync(join(tmpdir(), 'iva-grand-hotel-browser-'));
const origin = `http://127.0.0.1:${port}`;
const qa = join(repository, '.qa/grand-hotel');
mkdirSync(qa, { recursive: true, mode: 0o700 });
const metadata = join(qa, `e2e-runtime-${port}.json`);
writeFileSync(metadata, JSON.stringify({ directory, origin, mailbox: join(directory, 'mail') }), { mode: 0o600 });
Object.assign(process.env, {
  NODE_ENV: 'development', PLATFORM_HOST: '127.0.0.1', PLATFORM_PORT: String(port),
  PORTAL_ORIGIN: origin, PLATFORM_ALLOWED_HOSTS: `127.0.0.1:${port}`, PLATFORM_ALLOWED_ORIGINS: origin,
  PLATFORM_DATABASE_PATH: join(directory, 'platform.sqlite'),
  PLATFORM_LAB_DATABASE_PATH: join(directory, 'platform-lab.sqlite'),
  PORTAL_DIST_DIRECTORY: join(repository, 'apps/portal/dist'),
  MAIL_MODE: 'file', MAIL_FILE_DIRECTORY: join(directory, 'mail'),
  TELEGRAM_ENABLED: 'false', TELEGRAM_AUTH_ENABLED: 'false', TRUSTED_PROXY_IPS: '',
});
process.once('exit', () => {
  // Only the directory created by this process is disposable. Never touch the
  // developer's preview fixture or a configured production database.
  rmSync(directory, { recursive: true, force: true });
  if (existsSync(metadata)) {
    try { if (JSON.parse(readFileSync(metadata, 'utf8')).directory === directory) rmSync(metadata); } catch { /* Another isolated run owns its own metadata. */ }
  }
});
await import(pathToFileURL(join(repository, 'dist-platform/main.js')).href);
