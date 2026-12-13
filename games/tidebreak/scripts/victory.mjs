import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';
const {module:{courses,hulls,LENGTH}}=await runnerImport(fileURLToPath(new URL('../src/race.ts',import.meta.url)));
const [base, dir = '.qa/tidebreak/victory', track = '0', hull = '0'] = process.argv.slice(2);
const { charges, jumps } = courses[Number(track)];
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
await fs.mkdir(dir, { recursive: true });
try {
  const [w, h] = [1920, 1080];
  const p = await browser.newPage({ viewport: { width: w, height: h }, locale: 'ru-RU', deviceScaleFactor: 1 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (
      m.type() === 'error' &&
      !(m.location().url === new URL('/favicon.ico', base).href && m.text().includes('404'))
    )
      errors.push(m.text().slice(0, 160));
  });
  const frame = async (n) => p.screenshot({ path: dir + '/' + n + '.jpg', quality: 98, scale: 'device' });
  await p.goto(new URL('/games', base).href);
  await p.locator('.game-tidebreak a[href="/tidebreak"]').click();
  await p.waitForSelector('.tb-poster');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  for (let i = 0; i < Number(track); i++) await p.locator('.tb-route button:last-child').click();
  for (let i = 0; i < Number(hull); i++) await p.locator('.tb-model button:last-child').click();
  assert.ok((await p.locator('.tb-model').innerText()).includes(hulls[Number(hull)].name));
  await p.waitForTimeout(600);
  await frame('poster');
  await p.locator('.tb-go').click();
  await p.locator('.tb-count').waitFor();
  const x0 = w / 2,
    y = h * 0.48;
  await p.mouse.move(x0, y);
  await p.mouse.down();
  await p.keyboard.down('Shift');
  // Only the public course layout and the visible progress bar are read.
  // Drag the pointer to the next line, without changing simulation state.
  const line = [...charges, ...jumps].sort((a, b) => a.s - b.s);
  const shots = [
    67, 124, 187, 312, 434, 502, 686, 835, 1118, 1168, 1319, 1462, 1512, 1610, 1718, 1739, 1760, 1794, 1850, 1883,
    1905, 1928, 1945, 2186, 2457, 2730, 2781, 2858, 3040, 3083, 3155, 3232, 4100, 4420, 4560, 7200, 8750, 8910,
  ];
  await p.evaluate(() => {
    let n = 0,
      start = 0,
      last = 0,
      worst = 0,
      long = 0;
    const watch = (t) => {
      if (!start) start = t;
      if (last) {
        worst = Math.max(worst, t - last);
        if (t - last > 50) long++;
      }
      n++;
      last = t;
      window.timing = { n, worst, long, fps: (n * 1000) / (t - start) };
      if (!document.querySelector('.tb-results')) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  let lastTarget = null;
  let pad = 0,
    manual = 0,
    closing = false;
  await p.locator('.tb-reminder').waitFor();
  assert.match(await p.locator('.tb-reminder').innerText(), /Shift/i);
  const begin = performance.now();
  while (performance.now() - begin < 225000) {
    const [percent, readout, supercharging, boost, final] = await p.evaluate(() => [
      parseFloat(document.querySelector('.tb-track span')?.style.width),
      Number(document.querySelector('.tb-speed strong')?.innerText),
      !!document.querySelector('.tb-surge'),
      !!document.querySelector('.tb-fast'),
      !!document.querySelector('.tb-final-run'),
    ]);
    if (supercharging) pad = Math.max(pad, readout);
    else if (boost && percent < 3) manual = Math.max(manual, readout);
    if (final) closing = true;
    if (!Number.isFinite(percent)) break;
    const s = percent * LENGTH * 0.01;
    const next = line.find((g) => g.s + 1 > s)?.x || 0;
    if (next !== lastTarget) {
      await p.mouse.move(x0 + (w * next) / 49, y, { steps: 2 });
      lastTarget = next;
      console.log('steer', Math.round(s), next);
    }
    if (s >= shots[0]) {
      const n = shots.shift();
      await frame('s' + n);
    }
    await p.waitForTimeout(37);
  }
  console.log('km/h', { earlyBoost: manual, pad });
  assert.ok(closing && pad > 0);
  await p.mouse.up();
  await p.keyboard.up('Shift');
  await p.waitForSelector('.tb-pass', { timeout: 1500 });
  await p.waitForTimeout(510);
  await frame('flag');
  await p.waitForSelector('.tb-results', { timeout: 5000 });
  await frame('finish');
  console.log('finish', await p.locator('.tb-results').innerText());
  console.log('timing', await p.evaluate(() => window.timing));
  assert.deepEqual(errors, []);
  assert.match(await p.locator('.tb-results').innerText(), /ПОБЕДА|VICTORY/iu);
  assert.deepEqual(await p.locator('.tb-stats b').allTextContents(), ['28 / 28', '14 / 14', '×42']);
} finally {
  await browser.close();
}
