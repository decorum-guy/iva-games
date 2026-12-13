import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// Use a new local account and two isolated guests. No real links or identities in logs.
export async function reliability({ browser, host, baseURL, button, visit }) {
  const second = await browser.newContext({ baseURL, locale: 'ru-RU' });
  const third = await browser.newContext({
    baseURL,
    locale: 'ru-RU',
    isMobile: true,
    hasTouch: true,
    viewport: { width: 375, height: 720 },
  });
  try {
    const a = await visit(host),
      b = await visit(second),
      c = await visit(third);
    const all = [a, b, c];
    await a.goto('/tidebreak');
    await a.locator('.tb-colors button').nth(2).click();
    const mutations = [];
    a.on('request', (req) => {
      const path = new URL(req.url()).pathname;
      if (req.method() === 'POST' && /\/rooms(?:$|\/[\w-]+\/(?:guest-link|tidebreak)$)/.test(path))
        mutations.push(path.split('/').pop());
    });
    await button(a, 'С другом').click();
    const invite = await a.locator('.tb-share input').inputValue();
    await button(a, 'Скопировать ссылку').click();
    await button(a, 'Ссылка скопирована').waitFor();
    const copy = await a.evaluate(() => navigator.clipboard.readText());
    assert.deepEqual(mutations, ['rooms'], 'Paint and guest invitation must travel with room creation');
    assert(copy === invite && copy.startsWith(baseURL + '/join#'));
    for (const [i, page] of [b, c].entries()) {
      await page.goto(copy);
      await page.getByLabel('Ваше имя').fill(['Пилот А', 'Пилот Б'][i]);
      await button(page, 'Войти гостем').click();
      await page.locator('.tb-boats').waitFor();
    }
    for (const page of all) await page.locator('.tb-roster>div').nth(2).waitFor();
    await c.locator('.tb-vpn').waitFor();
    assert.equal(await a.locator('.tb-finishes button').nth(2).getAttribute('aria-pressed'), 'true');
    let posts = 0;
    await c.route('**/rooms/*/tidebreak', async (route) => {
      if (++posts === 1) await delay(850);
      await route.continue();
    });
    await c.locator('.tb-boats button').nth(1).tap();
    await c.locator('.tb-finishes button').nth(5).tap();
    await c.locator('.tb-boats button').nth(4).tap();
    await c.locator('.tb-garage .tb-main').evaluate((button) => {
      for (let i = 0; i < 5; i++) button.click();
    });
    for (const page of all) {
      const row = page.locator('.tb-roster>div').nth(2);
      await row.getByText('Готов', { exact: true }).waitFor();
      assert((await row.innerText()).includes('KITE'));
      assert.equal(await row.locator('i').evaluate((i) => i.style.backgroundColor), 'rgb(0, 232, 172)');
    }
    assert.equal(posts, 2);
    await button(a, 'Я готов').click();
    await button(b, 'Я готов').click();
    await c.waitForFunction(() => document.querySelector('.tb-count')?.textContent === '2');
    // Playwright may keep the target focused even when CDP requests a freeze.
    // Hold actual render callbacks, then resume on the newest socket snapshot.
    await c.evaluate(() => {
      const raf = window.requestAnimationFrame.bind(window);
      const pending = [];
      window.requestAnimationFrame = (cb) => pending.push(cb);
      window.resumeRaceTest = () => {
        window.requestAnimationFrame = raf;
        for (const cb of pending) raf(cb);
        return pending.length;
      };
    });
    await delay(3800);
    await a.locator('.tb-standing .tb-watch').waitFor();
    assert.equal(await c.locator('.tb-count').textContent(), '2');
    assert((await c.evaluate(() => window.resumeRaceTest())) > 0);
    for (const p of all)
      await p.waitForFunction(() => parseFloat(document.querySelector('.tb-track span')?.style.width) > 0.5);
    assert.equal(await c.locator('.tb-count').count(), 0);
    assert.equal(await c.locator('.tb-roster>div').count(), 3);
    console.log('Three ready, colour, paused renderer and automatic return passed.');
  } finally {
    await second.close();
    await third.close();
  }
}
