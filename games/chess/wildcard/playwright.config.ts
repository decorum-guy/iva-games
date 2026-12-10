import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
const root = fileURLToPath(new URL("../../../", import.meta.url)),
  port = process.env.WILDCARD_TEST_PORT ?? "5291",
  external = process.env.WILDCARD_E2E_ORIGIN;
export default defineConfig({
  testDir: fileURLToPath(new URL("./tests/e2e", import.meta.url)),
  outputDir: root + "/.qa/wildcard-playwright",
  timeout: 90000,
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: external ?? `http://127.0.0.1:${port}`,
    headless: true,
    launchOptions: { args: ["--mute-audio", "--enable-unsafe-swiftshader"] },
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "short",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 844, height: 390 },
      },
    },
  ],
  webServer: external
    ? undefined
    : {
        command: `npx vite --config games/chess/wildcard/vite.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
        cwd: root,
        url: `http://127.0.0.1:${port}`,
        reuseExistingServer: false,
        timeout: 60000,
      },
});
