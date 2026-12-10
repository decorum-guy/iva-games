import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../../', import.meta.url))
const external = process.env.PARADOX_E2E_URL
const baseURL = external ?? 'http://127.0.0.1:5293'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 95_000,
  expect: { timeout: 8_000 },
  outputDir: fileURLToPath(new URL('../../../.qa/paradox/playwright', import.meta.url)),
  use: { baseURL, browserName: 'chromium', headless: true, launchOptions: { args: ['--mute-audio', '--enable-unsafe-swiftshader'] }, screenshot: 'off', trace: 'off' },
  webServer: external ? undefined : {
    command: 'node apps/server/scripts/variant-e2e-server.mjs 5293',
    cwd: root, url: baseURL + '/api/paradox/health', reuseExistingServer: false, timeout: 30_000,
  },
})
