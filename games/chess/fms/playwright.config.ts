import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const external = process.env.FMS_E2E_URL
const baseURL = external ?? 'http://127.0.0.1:5318'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 45_000,
  outputDir: fileURLToPath(new URL('../../../.qa/fms/playwright', import.meta.url)),
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: external ? undefined : {
    command: 'node apps/server/scripts/variant-e2e-server.mjs 5318',
    cwd: root, url: baseURL + '/api/fms/health', reuseExistingServer: false, timeout: 30_000,
  },
})
