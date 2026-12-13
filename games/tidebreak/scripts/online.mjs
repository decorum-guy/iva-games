import { decode } from '../src/wire.ts';
import { chromium } from 'playwright';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
// Run only against our own loopback child. Real accounts and delivery transports stay out of this check.
const socket = createServer();
await new Promise((r) => socket.listen(0, '127.0.0.1', r));
const port = String(socket.address().port);
await new Promise((r) => socket.close(r));
const baseURL = 'http://127.0.0.1:' + port,
  folder = (await mkdtemp(join(tmpdir(), 'iva-tidebreak-'))) + '/';
const capture = '.qa/tidebreak-online/';
const url = '/api/platform/v1';
const probe = process.argv[2] === '--frames' ? await import('./frames.mjs') : null;
const dist = probe ? await probe.buildProbe(folder) : 'apps/portal/dist';
const preview = process.argv[2] === '--preview';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: !preview,
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
const child = spawn(process.execPath, ['dist-platform/main.js'], {
  env: {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    TEMP: folder,
    TMP: folder,
    NODE_ENV: 'development',
    PLATFORM_HOST: '127.0.0.1',
    PLATFORM_PORT: port,
    PORTAL_ORIGIN: baseURL,
    PLATFORM_ALLOWED_HOSTS: '127.0.0.1:' + port,
    PLATFORM_ALLOWED_ORIGINS: baseURL,
    PLATFORM_DATABASE_PATH: folder + 'portal.sqlite',
    PLATFORM_LAB_DATABASE_PATH: folder + 'matches.sqlite',
    MAIL_MODE: 'file',
    MAIL_FILE_DIRECTORY: folder + 'mail',
    PORTAL_DIST_DIRECTORY: dist,
    TELEGRAM_ENABLED: 'false',
    TELEGRAM_AUTH_ENABLED: 'false',
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const stop = () => child.kill('SIGTERM');
process.once('exit', stop);
const host = await browser.newContext({
  baseURL,
  viewport: { width: 1270, height: 773 },
  locale: 'ru-RU',
  permissions: ['clipboard-read', 'clipboard-write'],
});
async function signUp(context) {
  const handle = 'tide' + Date.now().toString(36);
  const email = handle + '@example.test';
  const request = context.request;
  const session = async () => await (await request.get(url + '/session')).json();
  const post = async (path, data) => {
    const csrf = (await session()).csrfToken;
    const r = await request.post(url + path, { data, headers: { 'X-CSRF-Token': csrf, Origin: baseURL } });
    if (!r.ok()) throw Error(path + ' ' + r.status() + ' ' + (await r.json()).error.code);
  };
  await post('/auth/register', { email, displayName: 'Игрок', handle, password: randomUUID() });
  let token;
  for (const file of await readdir(folder + 'mail')) {
    const contents = await readFile(folder + 'mail/' + file, 'utf8');
    if (!contents.startsWith('To: ' + email + '\n')) continue;
    const link = contents.match(/https?:\/\/[^\s]+\/verify\?token=[^\s]+/)?.[0];
    if (link) token = new URL(link).searchParams.get('token');
  }
  assert(token);
  await post('/auth/verify', { token });
  assert((await session()).user.emailVerified);
}
const failures = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
async function visit(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => failures.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico'))
      failures.push(r.status() + ' ' + new URL(r.url()).pathname.split('/').pop());
  });
  return page;
}
const img = async (p, name) => {
  if (capture) await p.screenshot({ path: capture + name + '.jpg', quality: 92, timeout: 12000, mask: [p.locator('input[readonly]')] });
};
async function run(id) {
  const a = await visit(host);
  const mobile = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 720 },
    locale: 'ru-RU',
    deviceScaleFactor: 1.75,
    hasTouch: true,
    isMobile: true,
  });
  const b = await visit(mobile);
  try {
    await a.goto('/tidebreak', { waitUntil: 'domcontentloaded' });
    await a.locator('.tb-poster').waitFor();
    await a.keyboard.press('ArrowUp');
    await a.keyboard.press('ArrowRight');
    await a.locator('.tb-poster').getByText('Орбита', { exact: true }).waitFor();
    const begin = Date.now();
    const clicked = a.waitForRequest(r => r.url().endsWith('/session')).then(() => Date.now());
    await button(a, 'С другом').click();
    const field = a.getByRole('textbox', { name: 'Ссылка для гостей' });
    const link = await field.inputValue();
    const network = await a.evaluate(() => performance.getEntriesByType('resource')
      .filter(e => e.name.includes('/api/platform/v1/')).map(e => Math.round(e.duration)));
    console.log('invite incl. automation (ms)', Date.now() - begin, 'from session request (ms)', Date.now() - await clicked,
      'requests (ms)', network);
    const path = new URL(a.url()).pathname;
    assert(path.startsWith('/rooms/'));
    let copied=link;
    if(!process.argv.includes('--grand-prix')){
      await button(a, 'Скопировать ссылку').click();
      await button(a, 'Ссылка скопирована').waitFor();
      copied=await a.evaluate(() => navigator.clipboard.readText());
    }
    if (copied !== link || !link.startsWith(baseURL + '/join#')) throw Error('Incorrect invitation');
    assert.equal((await mobile.cookies()).length, 0);
    await b.goto(copied, { waitUntil: 'domcontentloaded' });
    await b.getByLabel('Ваше имя').fill('Полина');
    await button(b, 'Войти гостем').tap();
    await b.waitForURL(baseURL + path);
    await a.locator('.tb-roster > div').nth(1).waitFor();
    await b.locator('.tb-boats').waitFor();
    assert.equal(await a.locator('.tb-boats button').nth(1).getAttribute('aria-pressed'), 'true');
    assert.equal(await a.locator('.tb-garage > details').getAttribute('open'), null);
    await a.locator('.tb-garage > details > summary').click();
    await a.getByLabel('Название комнаты').fill('Суббота');
    await a.getByRole('combobox', { name: 'Мест', exact: true }).selectOption('2');
    await button(a, 'Сохранить').click();
    await a.locator('.tb-line').getByText('Суббота').waitFor();
    await b.locator('.tb-line').getByText('Суббота').waitFor();
    if (await a.locator('details[open]').count()) await a.locator('details[open] summary').click();
    const pages = [a, b];
    const latest = [];
    for (const [i, page] of pages.entries()) {
      page.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          const f = JSON.parse(payload.toString());
          if (f.type === 'snapshot') latest[i] = decode(f.view);
          else console.log('socket', f.type, f.code);
        }),
      );
    }
    await a.locator('.tb-boats button').nth(5).click();
    await b.locator('.tb-boats button').nth(4).tap();
    await a.locator('.tb-roster > div').nth(1).getByText('KITE').waitFor();
    await img(a, 'grid');
    await img(b, 'mobile-grid');
    await b.setViewportSize({ width: 812, height: 375 });
    await img(b, 'short-grid');
    await button(a, 'Я готов').click();
    await button(b, 'Я готов').tap();
    await Promise.all(pages.map((p) => p.waitForSelector('.tb-count')));
    console.log('countdown');
    await b.setViewportSize({ width: 375, height: 720 });
    await delay(3500);
    await a.keyboard.down('Shift');
    await a.keyboard.down('KeyD');
    await delay(390);
    await a.keyboard.up('KeyD');
    await b.locator('.tb-steer button').first().tap();
    await delay(520);
    await img(a, 'race');
    await img(b, 'mobile-race');
    await a.keyboard.up('Shift');
    console.log(
      'positions',
      latest.map((v) => [
        v.me,
        v.phase,
        v.race.track,
        v.race.hull,
        v.race.racers.map((p) => [p.x, p.s, p.turbo]),
      ]),
    );
    assert.equal(latest[0].race.track, 5);
    assert.equal(latest[0].race.hull, 5);
    assert.equal(latest[1].race.hull, 4);
    assert.equal(latest[1].race.racers[1].model, 5);
    assert(latest[1].race.racers[1].turbo > 0.35);
    const t = latest[1].race.time;
    await b.reload({ waitUntil: 'domcontentloaded' });
    await b.waitForSelector('.tb-standing');
    assert(latest[1].race.time > t);
    assert.equal(latest[1].race.hull, 4);
    await img(b, 'reconnected');
    const pickup=b.locator('.tb-charged:enabled:not(.tb-rolling)');
    await pickup.waitFor({timeout:40000});
    const item=latest[1].race.racers[0].item;
    assert(item);
    await pickup.tap();
    await delay(350);
    assert.equal(latest[1].race.racers[0].item, '');
    assert.equal(latest[1].race.racers[0].active,item);
    assert.equal(latest[0].race.racers[1].active,item);
    console.log('bonus synchronized',item);
    console.log('resumed', latest[1].race.time);
    await button(a, 'Реванш').waitFor({ timeout: 395000 });
    await delay(2000);
    await img(a, 'result');
    await img(b, 'mobile-result');
    const results = await Promise.all(pages.map((p) => p.locator('.tb-roster').innerText()));
    assert.equal(results[0], results[1]);
    console.log(results[0]);
    assert(latest[0].pilots.every((p) => p.finish > 0));
    await button(a, 'Реванш').dblclick();
    await a.getByText('Ждём подтверждения от другого игрока').waitFor();
    await img(a,'waiting');
    await b.reload();
    await button(b, 'Подтвердить реванш').tap();
    await Promise.all(pages.map((p) => p.waitForSelector('.tb-count')));
    assert.deepEqual(latest.map(v => v.race.hull), [5,4]);
    assert(latest.every(v => v.pilots.length === 2 && v.race.track === 5));
    console.log('rematch countdown');
    if(process.argv.includes('--grand-prix')){
      await a.waitForSelector('.tb-standing .tb-watch');
      assert(latest.every(v=>v.race.splits.length===0));
      return;
    }
    await button(a, 'Реванш').waitFor({ timeout: 395000 });
    await button(b, 'Реванш').waitFor();
    assert(latest[0].pilots.every(p => p.finish > 0));
    assert.equal(await a.locator('.tb-roster').innerText(), await b.locator('.tb-roster').innerText());
    await button(a, 'Добавить игрока').click();
    await field.waitFor();
    await a.locator('.tb-line').getByText('Суббота').waitFor();
    await b.locator('.tb-garage').waitFor();
    assert.equal(await b.locator('.tb-roster > div').count(), 2);
    console.log('two finishes and expanded garage');
    if (process.argv.includes('--three')) {
      const third = await browser.newContext({ baseURL, locale: 'ru-RU', viewport: { width: 880, height: 520 } });
      try {
        const c = await visit(third);
        await button(a, 'Скопировать ссылку').click();
        await button(a, 'Ссылка скопирована').waitFor();
        const fresh = await a.evaluate(() => navigator.clipboard.readText());
        assert(fresh !== copied && fresh.startsWith(baseURL + '/join#'));
        await c.goto(fresh);
        await c.getByLabel('Ваше имя').fill('Стас');
        await button(c, 'Войти гостем').click();
        const all = [a, b, c];
        for (const p of all) await p.locator('.tb-roster > div').nth(2).waitFor();
        await button(a, 'Я готов').click();
        await button(b, 'Я готов').tap();
        await button(c, 'Я готов').click();
        for (const p of all) await p.waitForSelector('.tb-count');
        console.log('three pilots started');
        for (const p of all) await button(p, 'Реванш').waitFor({ timeout: 395000 });
        const boards = await Promise.all(all.map(p => p.locator('.tb-roster').innerText()));
        assert.equal(new Set(boards).size, 1);
        await button(c, 'Реванш').click();
        await c.getByText('Ждём подтверждения от других игроков', { exact: false }).waitFor();
        await img(c, 'waiting-two');
        await button(b, 'Подтвердить реванш').tap();
        await c.getByText('Ждём подтверждения от другого игрока').waitFor();
        await button(a, 'Изменить комнату').click();
        await a.locator('details[open] select[name=track]').selectOption('2');
        await button(a, 'Сохранить').click();
        for (const p of all) {
          await p.locator('.tb-garage h2', { hasText: 'Бореалис' }).waitFor();
          assert.equal(await p.locator('.tb-roster > div').count(), 3);
          await button(p, 'Я готов').waitFor();
        }
        console.log('plural, singular, room edit and consent reset passed');
      } finally { await third.close(); }
    }
  } catch (e) {
    console.log(
      failures,
      await a
        .locator('body')
        .innerText()
        .then((x) => x.slice(-400)),
      await b
        .locator('body')
        .innerText()
        .then((x) => x.slice(-320)),
    );
    console.log('Failure in', id);
    for (const [role, p] of [
      ['host', a],
      ['guest', b],
    ]) {
      await img(p, id + '-error-' + role).catch(() => {});
    }
    throw e;
  } finally {
    await a.close();
    await mobile.close();
  }
}
try {
  const deadline = Date.now() + 24000;
  while (
    !(await host.request
      .get(url + '/session', { timeout: 1200 })
      .then((r) => r.ok())
      .catch(() => false))
  ) {
    if (Date.now() > deadline || child.exitCode !== null) throw Error('Built platform did not start');
    await delay(175);
  }
  await signUp(host);
  if (preview) {
    // The local host account and its cookies expire with this browser context.
    const page = await visit(host);
    const closed = new Promise(resolve => page.once('close', resolve));
    await page.goto('/tidebreak');
    console.log('TIDEBREAK ' + baseURL + '/tidebreak');
    console.log('Use another local browser profile for the guest. Close the pilot tab to stop.');
    if (process.argv.includes('--smoke')) {
      await button(page, 'С другом').click();
      await page.getByRole('textbox', { name: 'Ссылка для гостей' }).waitFor();
      await page.close();
    }
    await closed;
  } else if (probe) await probe.measure({ browser, host, visit, button, baseURL }, process.argv[3]);
  else if(process.argv.includes('--reliability')){
    const {reliability}=await import('./reliability.mjs');
    await reliability({browser,host,baseURL,button,visit})
  }else await run('tidebreak');
  assert.deepEqual(failures, []);
} finally {
  try {
    await host.close();
    await browser.close();
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      stop();
      await Promise.race([stopped, delay(4000, 0, { ref: false })]);
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
    process.off('exit', stop);
    await rm(folder, { recursive: true, force: true });
  }
}
