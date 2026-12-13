/**
 * Built catalogue integration gate: four independent guest browser contexts.
 * Automated/emulated devices only; this does not play a match or visit production.
 * Private fixture mail, cookies, SQLite and screenshots remain in ignored .qa.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { startShiftDemo } from './demo.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const port = 4438;
const qaRoot = join(ROOT, '.qa', 'shift-catalogue');
await mkdir(qaRoot, { recursive: true, mode: 0o700 });
const directory = await mkdtemp(join(qaRoot, 'run-'));
const build = join(directory, 'build');
const report = {
  classification: 'Automated built-platform guest catalogue check; mobile is emulated; no human play or hearing',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
  sourceHasWorkingChanges: execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim().length > 0,
  port, cases: [], failures: [], buildHashes: {}, cleanup: {},
  fixtureAccounts: 2, browserAccounts: 0, fixtureRooms: 0, matchesStarted: 0,
};
let demo, browserServer, browser;
async function bounded(operation, label, timeout = 10000) {
  let timer;
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out: ' + label)), timeout);
    })]);
  } finally { clearTimeout(timer); }
}
const safeUrl = value => {
  try { const url = new URL(value); return url.origin + url.pathname; }
  catch { return String(value).slice(0, 120); }
};
const check = value => process.stdout.write(JSON.stringify({ catalogue: true, ...value }) + '\n');

try {
  await cp(join(ROOT, 'dist-platform'), join(build, 'platform'), { recursive: true });
  await cp(join(ROOT, 'apps/portal/dist'), join(build, 'portal'), { recursive: true, dereference: true });
  for (const [name, path] of [['platform', 'platform/main.js'], ['portal', 'portal/index.html']]) {
    report.buildHashes[name] = createHash('sha256').update(await readFile(join(build, path))).digest('hex');
  }
  // The shared fixture creates two synthetic verified accounts in its private file
  // mailbox, but no rooms. None of their cookies are supplied to these guest contexts.
  demo = await startShiftDemo({
    port, rooms: false, start: false,
    platformEntrypoint: join(build, 'platform/main.js'),
    portalDirectory: join(build, 'portal'),
  });
  assert.equal(demo.rooms.length, 0);
  assert.equal(demo.accounts.length, 2);
  report.fixtureAccounts = demo.accounts.length;
  const channel = process.env.SHIFT_BROWSER_CHANNEL || 'chromium';
  assert.equal(process.env.SHIFT_BROWSER_EXECUTABLE, undefined,
    'This catalogue gate uses an explicit Playwright channel, not an executable override');
  browserServer = await chromium.launchServer({
    headless: true, channel, timeout: 20000,
    args: ['--mute-audio'],
  });
  browser = await chromium.connect(browserServer.wsEndpoint(), { timeout: 10000 });
  report.browser = { channel, version: browser.version(), executable: browserServer.process()?.spawnfile };
  check({ browser: report.browser, sourceSha: report.sourceSha, sourceHasWorkingChanges: report.sourceHasWorkingChanges,
    buildHashes: report.buildHashes, fixtureAccounts: 2, browserAccounts: 0, fixtureRooms: 0 });

  for (const device of ['desktop', 'mobile']) for (const language of ['ru', 'en']) {
    const name = device + '-' + language;
    const errors = [], badResponses = [], externalRequests = [], mutations = [], sockets = [];
    const context = await browser.newContext({
      viewport: device === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: device === 'mobile', hasTouch: device === 'mobile',
      locale: language === 'ru' ? 'ru-RU' : 'en-US',
      ...(device === 'mobile' ? { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36' } : {}),
      serviceWorkers: 'block',
      storageState: { cookies: [], origins: [{
        origin: demo.origin,
        localStorage: [
          { name: 'iva.portal.language', value: language },
          { name: 'iva-shift.preferences.v1', value: JSON.stringify({ lang: language, effects: false, volume: 0, ambience: 0 }) },
        ],
      }] },
    });
    context.setDefaultTimeout(8000);
    context.setDefaultNavigationTimeout(12000);
    try {
      await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
        if (url.origin !== demo.origin) {
          externalRequests.push(safeUrl(request.url()));
          return route.abort('blockedbyclient');
        }
        if (!['GET', 'HEAD'].includes(request.method())) {
          mutations.push({ method: request.method(), path: url.pathname });
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      const sessionResponse = await context.request.get(demo.origin + '/api/platform/v1/session', { timeout: 8000 });
      assert.equal(sessionResponse.status(), 200);
      assert.equal((await sessionResponse.json()).user, null, name + ': guest session');
      const catalogueResponse = await context.request.get(demo.origin + '/api/platform/v1/games', { timeout: 8000 });
      assert.equal(catalogueResponse.status(), 200);
      const game = (await catalogueResponse.json()).games.find(value => value.gameId === 'shift');
      assert.ok(game, name + ': API catalogue contains Shift');
      assert.equal(game.status, 'available');
      assert.equal(game.minPlayers, 4);
      assert.equal(game.maxPlayers, 6);
      assert.equal(game.supportsBots, true);

      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.on('websocket', socket => sockets.push(safeUrl(socket.url())));
      page.on('response', response => {
        if (response.status() >= 400 && !new URL(response.url()).pathname.endsWith('/favicon.ico')) {
          badResponses.push({ url: safeUrl(response.url()), status: response.status() });
        }
      });
      const navigation = await page.goto(demo.origin + '/games', { waitUntil: 'domcontentloaded' });
      assert.equal(navigation?.status(), 200);
      await page.locator('.library-shelves [data-shelf="all"]').click();
      const card = page.locator('article.game-shift');
      await expect(card).toBeVisible();
      await expect(card.getByRole('heading', { name: language === 'ru' ? 'Сдвиг' : 'Shift', exact: true })).toBeVisible();
      await expect(card.locator('.tag')).toHaveCount(0);
      await expect(card.locator('.game-device-notice')).toHaveCount(0);
      await expect(card.locator('.input-recommendation-sticker')).toHaveCount(0);
      const launch = card.getByRole('link', { name: language === 'ru' ? 'Играть' : 'Play', exact: true });
      await expect(launch).toBeVisible();
      await expect(launch).toHaveAttribute('href', '/shift');
      await launch.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(directory, name + '-catalogue.png'), fullPage: true });

      let input;
      if (device === 'mobile') { input = 'touch tap'; await launch.tap(); }
      else if (language === 'ru') {
        input = 'keyboard Enter'; await launch.focus(); await expect(launch).toBeFocused(); await launch.press('Enter');
      } else { input = 'mouse click'; await launch.click(); }
      await page.waitForURL(demo.origin + '/shift', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.shift-home')).toBeVisible();
      const practice = page.locator('.shift-practice-setup');
      await expect(practice).toBeVisible();
      await expect(practice.getByRole('heading', {
        name: language === 'ru' ? 'Выберите свой подход' : 'Choose your approach', exact: true,
      })).toBeVisible();
      await expect(practice.getByRole('button', {
        name: language === 'ru' ? /^Начать практику/ : /^Start practice/,
      })).toBeEnabled();
      await expect(page.locator('.shift-match')).toHaveCount(0);
      await page.screenshot({ path: join(directory, name + '-shift-home.png'), fullPage: true });
      const afterResponse = await context.request.get(demo.origin + '/api/platform/v1/session', { timeout: 8000 });
      assert.equal(afterResponse.status(), 200);
      assert.equal((await afterResponse.json()).user, null, name + ': still a guest after navigation');
      assert.deepEqual(errors, [], name + ': page errors');
      assert.deepEqual(badResponses, [], name + ': failed HTTP responses');
      assert.deepEqual(externalRequests, [], name + ': unexpected external requests');
      assert.deepEqual(mutations, [], name + ': browser must not create accounts or rooms');
      assert.deepEqual(sockets, [], name + ': catalogue must not start a match connection');
      const row = { name, input, guest: true, apiAvailable: true, href: '/shift',
        desktopOnlyNotice: false, mouseSticker: false, homeVisible: true, practiceReady: true,
        browserMutations: 0, websocketConnections: 0, pageErrors: 0, passed: true };
      report.cases.push(row);
      check(row);
    } finally {
      await bounded(context.close(), name + ': context close', 5000);
    }
  }
  assert.equal(report.cases.length, 4);
} catch (error) {
  report.failures.push(String(error.message || error));
  process.exitCode = 1;
} finally {
  if (browserServer) {
    try {
      await bounded(browserServer.close(), 'browser shutdown', 5000);
      report.cleanup.browser = 'closed';
    } catch (error) {
      report.cleanup.browser = 'forced';
      report.failures.push(String(error.message || error));
      process.exitCode = 1;
      await bounded(browserServer.kill(), 'browser force shutdown', 5000).catch(() => {});
    }
  }
  if (demo) {
    try { await bounded(demo.stop(), 'fixture shutdown', 10000); report.cleanup.fixture = 'closed'; }
    catch (error) { report.cleanup.fixture = 'failed'; report.failures.push(String(error.message || error)); process.exitCode = 1; }
  }
  report.passed = report.cases.length === 4 && report.failures.length === 0;
  await writeFile(join(directory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  check({ summary: report });
}
