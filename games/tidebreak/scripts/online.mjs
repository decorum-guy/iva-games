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
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
const child = spawn(process.execPath, ['dist-platform/main.js'], {
  env: {
    ...process.env,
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
    PORTAL_DIST_DIRECTORY: 'apps/portal/dist',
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
  if (capture) await p.screenshot({ path: capture + name + '.jpg', quality: 92, timeout: 12000 });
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
    await a.goto('/games', { waitUntil: 'domcontentloaded' });
    const card = a.locator('.game-' + id);

    await button(card, 'Собрать друзей').click();
    const modal = a.getByRole('dialog');
    await modal.getByLabel('Трасса').selectOption('1');
    await modal.getByLabel('Название комнаты').fill('Суббота');
    await button(modal, 'Создать комнату').click();
    await button(a, 'Ссылка для гостей').waitFor();
    const path = new URL(a.url()).pathname;
    console.log(id, 'room');
    await button(a, 'Ссылка для гостей').click();
    const link = await a.getByRole('textbox', { name: 'Ссылка для гостей' }).inputValue();
    await button(a, 'Скопировать ссылку').click();
    await a.getByText('Ссылка скопирована', { exact: true }).waitFor();
    const copied = await a.evaluate(() => navigator.clipboard.readText());
    if (copied !== link || !link.startsWith(baseURL + '/join#')) throw Error('Incorrect invitation');
    await a.keyboard.press('Escape');
    assert.equal((await mobile.cookies()).length, 0);
    await b.goto(copied, { waitUntil: 'domcontentloaded' });
    await b.getByLabel('Ваше имя').fill('Полина');
    await button(b, 'Войти гостем').tap();
    await b.waitForURL(baseURL + path);
    await a.locator('.seat-row:not(.vacant)').nth(1).waitFor();
    console.log(id, 'invited');

    await img(a, 'lobby');
    await button(a, 'Я готов').click();
    await button(b, 'Я готов').tap();

    const pages = [a, b];
    const latest = [];
    for (const [i, page] of pages.entries()) {
      page.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          const f = JSON.parse(payload.toString());
          if (f.type === 'snapshot') latest[i] = f.view;
          else console.log('socket', f.type, f.code);
        }),
      );
    }
    await button(a, 'Начать игру').click();
    await Promise.all(pages.map((p) => p.locator('.tb-boats').waitFor({ timeout: 30000 })));
    await a.locator('.tb-boats button').nth(2).click();
    await b.locator('.tb-boats button').nth(1).tap();
    await delay(700);
    await img(a, 'grid');
    await img(b, 'mobile-grid');
    await button(a, 'К старту').click();
    await button(b, 'К старту').tap();
    await Promise.all(pages.map((p) => p.waitForSelector('.tb-standing')));
    console.log('grid');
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
    assert.equal(latest[0].race.track, 1);
    assert.equal(latest[0].race.hull, 2);
    assert.equal(latest[1].race.hull, 1);
    assert.equal(latest[1].race.racers[1].model, 2);
    assert(latest[1].race.racers[1].turbo > 0.35);
    const t = latest[1].race.time;
    await b.reload({ waitUntil: 'domcontentloaded' });
    await b.waitForSelector('.tb-standing');
    assert(latest[1].race.time > t);
    assert.equal(latest[1].race.hull, 1);
    await img(b, 'reconnected');
    console.log('resumed', latest[1].race.time);
    await button(a, 'Реванш').waitFor({ timeout: 125000 });
    await delay(2000);
    await img(a, 'result');
    await img(b, 'mobile-result');
    const results = await Promise.all(pages.map((p) => p.locator('.tb-roster').innerText()));
    assert.equal(results[0], results[1]);
    console.log(results[0]);
    assert(latest[0].pilots.every((p) => p.finish > 0));
    await button(a, 'Реванш').click();
    await Promise.all(pages.map((p) => button(p, 'Я готов').waitFor()));
    console.log('rematch lobby');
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
  await run('tidebreak');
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
