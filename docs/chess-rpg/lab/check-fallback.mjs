// Verify the actual guest UI when WebGL cannot start or the active context disappears.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.RPG_LAB_ORIGIN || 'http://127.0.0.1:54628';
const output = resolve(process.env.RPG_QA_OUTPUT || '.qa/rpg-pre/fallback');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true,
  args: ['--use-angle=metal'],
});
try {
  for (const mode of ['unavailable', 'lost']) {
    const ctx = await browser.newContext({
      viewport: { width: 1220, height: 760 },
      reducedMotion: 'reduce',
    });
    if (mode === 'unavailable')
      await ctx.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type.includes('webgl')
            ? null
            : getContext.call(this, type, ...args);
        };
      });
    const page = await ctx.newPage();
    await page.goto(origin);
    const button = (name) => page.getByRole('button', { name, exact: true });
    for (const name of [
      'Новая игра',
      'Прислушаться',
      'Подойти к Яне',
      'Открыть калитку',
    ])
      await button(name).click();
    if (mode === 'lost') {
      await page.locator('.overlay[data-visible="1"]').waitFor();
      await page.locator('.overlay canvas').evaluate((canvas) => {
        window.testLoss = canvas
          .getContext('webgl2')
          .getExtension('WEBGL_lose_context');
        window.testLoss.loseContext();
      });
    }
    await page.locator('.paper-counter.lika').waitFor();
    const types = await page
      .locator('.paper-counter:not(.rock)')
      .evaluateAll((nodes) =>
        nodes.map((node) => [
          node.className,
          getComputedStyle(node).backgroundImage,
        ]),
      );
    assert.equal(types.length, 3);
    for (const [classes, image] of types)
      assert.ok(image.includes(classes.split(' ').at(-1) + '-counter'));
    assert.equal(
      await page
        .locator('.board')
        .innerText()
        .then((t) => /[♜♞♖♘]/.test(t)),
      false,
    );
    const move = async (role, cell, token) => {
      await button(role).click();
      await page.locator('#sq-' + cell).click();
      await page.locator('[data-order="' + token + '"]').click();
    };
    await move('Лика', 'e2', 'rook@e2');
    await page.locator('#sq-e2 .paper-counter.lika').waitFor();
    await page.screenshot({ path: resolve(output, mode + '.png') });
    if (mode === 'lost') {
      await page.evaluate(() => window.testLoss.restoreContext());
      await page.locator('.overlay[data-visible="1"]').waitFor();
      assert.equal(await page.locator('.paper-counter').count(), 0);
    }
    await move('Лика', 'e1', 'rook@e1');
    await move('Собака', 'c3', 'dog@c3+');
    await page.getByRole('heading', { name: 'К ночи' }).waitFor();
    console.log(
      mode,
      'passed: authentic full-size counters, commit of a move, arrival at e3',
    );
    await ctx.close();
  }
} finally {
  await browser.close();
}
