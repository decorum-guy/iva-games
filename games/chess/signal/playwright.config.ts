import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'
const root = fileURLToPath(new URL('../../..', import.meta.url)),
  gameRoot = fileURLToPath(new URL('.', import.meta.url)),
  port = Number(process.env.SIGNAL_TEST_PORT ?? 5195)
export default defineConfig({
  testDir: gameRoot + '/tests/e2e',
  outputDir: root + '/.qa/signal-playwright',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    headless: true,
    launchOptions: {
      args: [
        '--mute-audio',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
      ],
    },
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
    { name: 'landscape', use: { viewport: { width: 844, height: 390 } } },
  ],
  webServer: {
    cwd: root,
    command: `node node_modules/vite/bin/vite.js preview --config games/chess/signal/vite.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 30000,
  },
})
