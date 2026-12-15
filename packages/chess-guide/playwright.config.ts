import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

const root = fileURLToPath(new URL('../../', import.meta.url))
const port = '54683'
const baseURL = 'http://127.0.0.1:' + port

// Run after npm run build. The standard test server owns a fresh database
// directory and serves the same catalogue paths as the assembled site.
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 120_000,
  expect: { timeout: 12_000 },
  outputDir: root + '.qa/chess-lessons/browser',
  use: {
    browserName: 'chromium', baseURL, headless: true,
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--mute-audio', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'ru-phone', use: { viewport: { width: 360, height: 640 }, locale: 'ru-RU', deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: 'en-laptop', use: { viewport: { width: 1280, height: 720 }, locale: 'en-GB' } },
  ],
  webServer: {
    command: 'node apps/server/scripts/variant-e2e-server.mjs ' + port,
    cwd: root, url: baseURL + '/api/fms/health', reuseExistingServer: false, timeout: 600_000,
  },
})
