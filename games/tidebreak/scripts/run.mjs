import { chromium, webkit } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [base, profile = 'desktop', folder = '.qa/tidebreak'] = process.argv.slice(2);
const ios = profile === 'webkit',
  touch = ['phone', 'short', 'webkit'].includes(profile);
const [width, height, deviceScaleFactor] = {
  desktop: [1440, 900, 1],
  retina: [1440, 900, 2],
  phone: [390, 844, 3],
  short: [812, 375, 2],
  webkit: [390, 844, 2],
  laptop: [1366, 768, 1],
}[profile];
const out = join(folder, profile);
await mkdir(out, { recursive: true });
const browser = await (ios ? webkit : chromium).launch(
  ios
    ? { headless: true }
    : { headless: true, channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
);
try {
  const p = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor,
    hasTouch: touch,
    isMobile: touch,
    locale: 'ru-RU',
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() !== 'error') return;
    // Chromium probes the root favicon even when a page requests none.
    if (m.location().url === new URL('/favicon.ico', base).href && m.text().includes('404')) {
      console.log('Optional portal favicon missing');
      return;
    }
    errors.push(m.text().slice(0, 320));
  });
  p.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
  });
  p.setDefaultTimeout(16000);
  const find = (selector) => p.locator(selector);
  const wait = (ms) => p.waitForTimeout(ms);
  const see = async (name) => {
    await p.screenshot({ path: join(out, name + '.jpg'), quality: 95, scale: 'device' });
  };
  const activate = async (selector) => (touch ? find(selector).tap() : find(selector).click());
  const offline = base.startsWith('file:');
  if (offline) await p.goto(base);
  else {
    await p.goto(new URL('/games', base).href);
    const item = find('.library-game.game-tidebreak');
    await item.scrollIntoViewIfNeeded();
    await item.locator('img').evaluate((img) => img.decode());
    await see('catalogue');
    await activate('.library-game.game-tidebreak a[href="/tidebreak"]');
  }
  await find('.tb-poster').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await wait(800);
  console.log(
    'surface',
    await p.evaluate(() => {
      const c = document.querySelector('.tb canvas'),
        gl = c.getContext('webgl2');
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        css: [c.clientWidth, c.clientHeight],
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        dpr: devicePixelRatio,
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'hidden',
      };
    }),
  );
  await see('start');
  await activate('.tb-tools button:first-child');
  assert.equal(await find('.tb').getAttribute('lang'), 'en');
  const track = ['phone', 'laptop', 'short'].includes(profile) ? 1 : ['retina', 'webkit'].includes(profile) ? 2 : 0;
  const hull = offline ? 2 : track;
  const choose = async (kind, n) => {
    for (let i = 0; i < n; i++) await activate('.tb-' + kind + ' button:last-child');
  };
  await choose('route', track);
  await choose('model', hull);
  assert.ok((await find('.tb-model').innerText()).includes(['HYDRA', 'MANTA', 'TITAN'][hull]));
  await activate('.tb-colors button:nth-child(2)');
  if (!touch) {
    await p.mouse.move(width * 0.77, height * 0.62);
    await p.mouse.down();
    await p.mouse.move(width * 0.4, height * 0.63, { steps: 10 });
    await p.mouse.up();
  }
  await see('paint');
  await activate('.tb-collection-open');
  assert.equal(await find('.tb-samples button').count(), 6);
  for (let i = 0; i < 6; i++) {
    const selector = '.tb-samples button:nth-child(' + (i + 1) + ')';
    await activate(selector);
    assert.equal(await find(selector).getAttribute('aria-pressed'), 'true');
    assert.equal(
      (await find('.tb-exhibit h2').textContent()).trim(),
      await find(selector).getAttribute('aria-label'),
    );
  }
  await wait(400);
  await see('collection');
  await activate('.tb-return');
  assert.ok((await find('.tb-model').innerText()).includes(['HYDRA', 'MANTA', 'TITAN'][hull]));
  await activate('.tb-poster button.tb-minor:not(.tb-friends)');
  await see('help');
  await activate('.tb-sheet .tb-main');
  await activate('.tb-tools button:first-child');
  await activate('.tb-colors button:first-child');
  await activate('.tb-go');
  await find('.tb-count').waitFor({ state: 'detached' });
  if (!touch) await p.keyboard.down('Space');
  await wait(1190);
  await see('start-line');
  if (!touch) {
    await p.keyboard.down('ArrowLeft');
    await wait(284);
    await p.keyboard.up('ArrowLeft');
    await p.keyboard.up('Space');
    await p.keyboard.press('KeyC');
  } else {
    await activate('.tb-tools button:nth-child(2)');
  }
  await wait(350);
  await see('close');
  if (touch) {
    if (profile === 'phone') {
      await p.setViewportSize({ width: 844, height: 390 });
      await wait(260);
    }
    const l = await find('.tb-steer button:last-child').boundingBox();
    const t = await find('.tb-throttle').boundingBox();
    assert.ok(l && t);
    if (!ios) {
      const cdp = await p.context().newCDPSession(p);
      const touchPoints = [l, t].map((b, id) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2, id }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
      await wait(273);
      assert.ok(await find('.tb-steer .tb-pressed').count());
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await p.touchscreen.tap(l.x + l.width / 2, l.y + l.height / 2);
    await see('turn');
  }
  await activate('.tb-tools button:nth-child(2)');
  await wait(440);
  await see('cockpit');
  await activate('.tb-tools button:nth-child(2)');
  await wait(330);
  await see('bow');
  await activate('.tb-tools button:last-child');
  await find('.tb-sheet').waitFor();
  await see('paused');
  const checkpoint = await find('.tb-pause-time').innerText();
  await wait(200);
  assert.equal(await find('.tb-pause-time').innerText(), checkpoint);
  await p.reload();
  await find('.tb-poster').waitFor();
  assert.equal(await find('.tb-poster .tb-main').count(), 1);
  assert.ok((await find('.tb-poster .tb-main').innerText()).toLowerCase().includes('продолжить'));
  const slot = await p.evaluate(() => localStorage.getItem('iva.tidebreak.race.1'));
  const saved = JSON.parse(slot);
  assert.equal(saved.track, track);
  assert.equal(saved.hull, hull);
  assert.ok((await find('.tb-model').innerText()).includes(['HYDRA', 'MANTA', 'TITAN'][hull]));
  await choose('route', 1);
  await choose('model', 1);
  assert.equal(await p.evaluate(() => localStorage.getItem('iva.tidebreak.race.1')), slot);
  await see('alternate');
  await activate('.tb-poster .tb-link');
  await find('.tb-standing').waitFor();
  await wait(480);
  await see('resumed');
  assert.equal(await p.evaluate(() => localStorage.getItem('iva.tidebreak.track')), String(track));
  if (!touch) {
    await p.keyboard.down('KeyS');
    await wait(240);
    assert.equal(await find('.tb-reminder kbd.held').innerText(), 'S');
    await p.keyboard.up('KeyS');
    await p.keyboard.down('KeyW');
    await wait(180);
    assert.equal(await find('.tb-reminder kbd.held').innerText(), 'W');
    await p.keyboard.up('KeyW');
  }
  if (profile === 'desktop' || profile === 'phone' || offline) {
    if (profile === 'phone') await p.setViewportSize({ width, height });
    if (!touch) await p.keyboard.down('Space');
    const beats = [400, 502, 809, 988, 1160, 1460, 1580, 1940, 2290, 2643, 2915, 3090, 3210, 4090, 4475, 4600, 5300, 6030, 6880, 7560, 8240, 8850];
    for (const at of beats) {
      await p.waitForFunction(
        (d) =>
          parseFloat(document.querySelector('.tb-track span')?.style.width) * 89.6 >= d ||
          document.querySelector('.tb-results'),
        at,
        { timeout: 35000 },
      );
      await see('s' + at);
    }
    await find('.tb-results').waitFor();
    if (!touch) await p.keyboard.up('Space');
    await wait(450);
    await see('finish');
    console.log('result', await find('.tb-results').innerText());
    await activate('.tb-results .tb-minor');
    await find('.tb-poster .tb-best').waitFor();
    await activate('.tb-go');
    await find('.tb-count').waitFor();
    await see('replay');
  }
  assert.deepEqual(errors, []);
  console.log('PASS', profile);
} catch (error) {
  const p = browser.contexts()[0]?.pages()[0];
  if (p) {
    console.log((await p.locator('body').innerText()).slice(-800));
    await p.screenshot({ path: join(out, 'failure.jpg') });
  }
  throw error;
} finally {
  await browser.close();
}
