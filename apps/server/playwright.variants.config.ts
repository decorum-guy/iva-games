import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const external = process.env.VARIANT_E2E_BASE_URL;
const baseURL = external || 'http://127.0.0.1:5291';
export default defineConfig({
  testDir: './tests/e2e', testMatch: ['**/variants.spec.ts', '**/http-policy.spec.ts', '**/catalogue-invites.spec.ts', '**/catalogue-headers.spec.ts'], timeout: 90_000,
  expect: { timeout: 12_000 }, workers: 1, retries: 0,
  outputDir: fileURLToPath(new URL('../../.qa/variant-online-playwright', import.meta.url)),
  reporter: 'list',
  use: { baseURL, actionTimeout: 15_000, navigationTimeout: 20_000, browserName: 'chromium', headless: true, trace: 'off', video: 'off', screenshot: 'off',
    // This suite accepts 2D/network behavior; each game's own suite accepts 3D rendering.
    launchOptions: { args: ['--mute-audio','--disable-webgl'] },
  },
  webServer: external ? undefined : { command: 'node apps/server/scripts/variant-e2e-server.mjs', cwd: root,
    url: baseURL + '/api/signal/health', reuseExistingServer: false, timeout: 30_000 },
});
