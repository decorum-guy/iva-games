// Re-render the catalogue art with the real model and the track's sunset.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] });
try {
  const p = await browser.newPage({ viewport: { width: 1890, height: 1000 } });
  await p.goto(new URL('/tidebreak', process.argv[2]).href);
  await p.waitForSelector('.tb-poster');
  const bytes = await p.evaluate(async () => {
    const source = performance
      .getEntriesByType('resource')
      .find((e) => e.name.includes('/tidebreak/src/engine.ts'));
    const { build } = await import(source.name);
    const { createRace } = await import(new URL('./race.ts', source.name));
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:1890px;height:1000px';
    document.body.appendChild(canvas);
    const engine = await build(canvas);
    const race = createRace();
    const hero = race.racers[0];
    hero.s = 2876;
    hero.speed = 54;
    hero.turbo = 0.32;
    engine.frame(race, { shot: 'garage', view: 0, angle: 0.27, t: 2.08, countdown: 0, dt: 0.01 });
    const card = document.createElement('canvas');
    card.width = 720;
    card.height = 480;
    const c = card.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(canvas, 538, 119, 1260, 840, 0, 0, 720, 480);
    engine.dispose();
    return card.toDataURL('image/webp', 0.94).split(',')[1];
  });
  await writeFile(new URL('../src/cover.webp', import.meta.url), Buffer.from(bytes, 'base64'));
} finally {
  await browser.close();
}
