import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const port = process.env.HOTEL_E2E_PORT ?? '5196';
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  outputDir: `${repository}/.qa/grand-hotel/playwright`,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  timeout: 110_000,
  globalTimeout: 12 * 60_000,
  expect: { timeout: 12_000 },
  reporter: 'list',
  use: {
    browserName: 'chromium',
    baseURL: origin,
    viewport: { width: 1366, height: 900 },
    headless: true,
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    // Use the normal installed Chromium. No WebGL fallback, injected renderer,
    // disabled error checks, acceleration flags or alternate executable.
  },
  webServer: {
    command: 'node games/grand-hotel/e2e/server.mjs',
    cwd: repository,
    env: { HOTEL_E2E_PORT: port },
    url: `${origin}/health/ready`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
