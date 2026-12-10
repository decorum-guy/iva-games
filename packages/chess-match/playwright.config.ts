import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../', import.meta.url))
const external = process.env.MATCH_E2E_URL
const port = '54679'
const baseURL = external ?? 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.ts', workers: 1, reporter: 'list',
  timeout: 150_000, expect: { timeout: 10_000 }, outputDir: root + '.qa/three-chess/browser',
  use: { baseURL, browserName: 'chromium', headless: true, launchOptions: { args: ['--mute-audio','--enable-unsafe-swiftshader'] }, screenshot: 'off', trace: 'off' },
  webServer: external ? undefined : { command: 'node apps/server/scripts/variant-e2e-server.mjs ' + port,
    cwd: root, url: baseURL + '/api/impostor/health', reuseExistingServer: false, timeout: 30_000 },
})
