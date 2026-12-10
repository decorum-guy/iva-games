import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../../', import.meta.url))
const external = process.env.DOUBLES_E2E_URL
const baseURL = external ?? 'http://127.0.0.1:5301'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 95_000,
  expect: { timeout: 8_000 },
  outputDir: fileURLToPath(new URL('../../../.qa/doubles/playwright', import.meta.url)),
  use: { baseURL, browserName: 'chromium', headless: true, launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--mute-audio', '--enable-unsafe-swiftshader'] }, screenshot: 'off', trace: 'off' },
  webServer: external ? undefined : {
    command: 'node apps/server/scripts/variant-e2e-server.mjs 5301',
    cwd: root, url: baseURL + '/api/doubles/health', reuseExistingServer: false, timeout: 30_000,
  },
})
