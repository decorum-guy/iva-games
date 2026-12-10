import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
const repository = fileURLToPath(new URL("../../../", import.meta.url));
const port = process.env.CHORUS_TEST_PORT ?? "5212";
export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: repository + "/.qa/chorus-playwright",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${port}/chorus/`,
    actionTimeout: 15_000,
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
    launchOptions: {
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    },
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1366, height: 900 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "short-mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 600 } },
    },
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --config games/chess/chorus/vite.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: repository,
    url: `http://127.0.0.1:${port}/chorus/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
