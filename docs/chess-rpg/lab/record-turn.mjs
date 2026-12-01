/** Record the actual sixth turn, including the rest before and after the order. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.RPG_LAB_ORIGIN ?? 'http://127.0.0.1:54629';
const directory = resolve(process.env.RPG_QA_OUTPUT ?? '.qa/rpg-pre/upright');
const viewport = { width: 1220, height: 760 };
const webm = resolve(directory, 'turn6.webm');
const mp4 = resolve(directory, 'turn6.mp4');
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true,
  args: ['--use-angle=metal'],
});
try {
  const page = await browser.newPage({ viewport, locale: 'ru-RU' });
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click();
  await page.goto(origin);
  for (const label of [
    'Новая игра',
    'Прислушаться',
    'Подойти к Яне',
    'Открыть калитку',
  ]) {
    await click(label);
  }
  for (const [index, token] of [
    'dog@b4',
    'dog@c2+',
    'rook@d5',
    'rook@a5',
    'dog@e1',
  ].entries()) {
    const [actor, square] = token.replace('+', '').split('@');
    await click(actor === 'rook' ? 'Лика' : 'Собака');
    await page.locator('#sq-' + square).click();
    await page.locator('[data-order="' + token + '"]').click();
    await page.waitForFunction(
      (n) =>
        document
          .querySelector('.eyebrow')
          .textContent.includes('Ход ' + n + ' /'),
      index + 2,
    );
  }
  await page.locator('.overlay[data-visible="1"]').waitFor();
  assert.match(
    await page.locator('#sq-d4').getAttribute('aria-label'),
    /ягнята/,
  );
  await page.screencast.start({
    path: webm,
    size: viewport,
    fps: 50,
    quality: 93,
  });
  await page.waitForTimeout(1600);
  await page.locator('#sq-d3').click();
  await page.waitForTimeout(1000);
  await page.locator('[data-order="dog@d3+"]').click();
  await page.waitForFunction(() =>
    document.querySelector('.eyebrow').textContent.includes('Ход 7 /'),
  );
  assert.match(
    await page.locator('#sq-d5').getAttribute('aria-label'),
    /ягнята/,
  );
  assert.match(
    await page.locator('#sq-d3').getAttribute('aria-label'),
    /Собака/,
  );
  await page.waitForTimeout(2100);
  await page.screencast.stop();
} finally {
  await browser.close();
}
execFileSync('ffmpeg', [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-i',
  webm,
  '-an',
  '-c:v',
  'libx264',
  '-preset',
  'fast',
  '-crf',
  '17',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  mp4,
]);
console.log(mp4);
