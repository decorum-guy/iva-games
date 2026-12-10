/** Decode every page through Chromium's audio stack and time each route. */
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { narratedRoutes } from "./routes.mjs";
import { voiceURL } from "../voice.js";

const game = fileURLToPath(new URL("../", import.meta.url));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--disable-gpu"],
});
const durations = new Map();
try {
  const page = await browser.newPage();
  await page.goto("about:blank");
  for (const { entry, route, ending, pages } of narratedRoutes()) {
    for (const lang of ["ru", "en"]) {
      let seconds = 0;
      for (const leaf of pages) {
        const url = voiceURL(leaf, lang);
        assert.ok(url, `Missing ${lang} reading in ${entry}/${route}/${ending}`);
        if (!durations.has(url)) {
          const ogg = await readFile(join(game, url));
          assert.ok(ogg.includes("OpusTags") && ogg.includes("Original game prose synthesized with Piper."));
          const info = await page.evaluate(async (data) => {
            const context = new OfflineAudioContext(1, 1, 48000);
            const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
            const audio = await context.decodeAudioData(bytes.buffer);
            const pcm = audio.getChannelData(0);
            let energy = 0, peak = 0;
            for (const s of pcm) {
              energy += s * s;
              peak = Math.max(peak, Math.abs(s));
            }
            return { duration: audio.duration, channels: audio.numberOfChannels, rms: Math.sqrt(energy / pcm.length), peak };
          }, ogg.toString("base64"));
          assert.equal(info.channels, 1, url);
          assert.ok(info.duration > 5 && info.duration < 90 && info.rms > 0.02 && info.peak < 1, url);
          durations.set(url, info.duration);
        }
        seconds += durations.get(url);
      }
      console.log(`${entry} ${route} ${ending} ${lang}: ${pages.length} pages, ${seconds.toFixed(3)} s`);
    }
  }
  for (const lang of ["ru", "en"]) {
    const files = await readdir(join(game, "assets/voice", lang));
    for (const file of files) assert.ok(durations.has(`./assets/voice/${lang}/${file}`), "Retired clip: " + file);
  }
  console.log(`${durations.size} unique recordings decoded with Chromium ${browser.version()}`);
} finally {
  await browser.close();
}
