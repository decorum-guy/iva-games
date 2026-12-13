import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:5198', headless: true, trace: 'off', screenshot: 'off', video: 'off',
    // An iPhone descriptor defaults to WebKit. Only force Chromium with an explicit Chrome binary.
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {
      browserName: 'chromium',
      launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
    } : {}) },
  webServer: {
    command: 'node ../../node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5198 --strictPort',
    url: 'http://127.0.0.1:5198',
    reuseExistingServer: false,
  },
});
