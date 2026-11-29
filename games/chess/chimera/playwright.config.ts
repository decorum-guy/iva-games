import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
const root = fileURLToPath(new URL("../../../", import.meta.url));
export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: root + "/.qa/chimera-playwright",
  timeout: 60000,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5193/",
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
        viewport: { width: 1366, height: 768 },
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
    command:
      "node node_modules/vite/bin/vite.js preview --config games/chess/chimera/vite.config.ts --host 127.0.0.1 --port 5193 --strictPort",
    cwd: root,
    url: "http://127.0.0.1:5193",
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
