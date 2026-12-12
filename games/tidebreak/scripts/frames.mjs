import assert from 'node:assert/strict';
import { build } from 'vite';
import { join } from 'node:path';

// Instrument only this disposable loopback build. No debug API in the shipped client.
export async function buildProbe(folder) {
  const outDir = join(folder, 'portal');
  await build({
    root: 'apps/portal', logLevel: 'error',
    build: { outDir, copyPublicDir: false },
    plugins: [{
      name: 'tidebreak-observer', enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/tidebreak/src/driver.ts')) return;
        const marker = 'engine.frame(race,';
        assert(code.includes(marker));
        return code.replace(marker, 'window.sampleFrame?.(now,race,net?.current,live);' + marker);
      },
    }],
  });
  return outDir;
}

function observe({ index, stall }) {
  const rows = window.framesQA = [];
  let previous;
  let delayed = false;
  window.sampleFrame = (now, race, snapshot, camera) => {
    if (camera !== 'race') return;
    const boat = race.racers[index];
    const server = snapshot?.race.racers[index];
    rows.push({
      ms: now - (previous ?? now), s: boat.s, x: boat.x, y: boat.height,
      own: race.racers[0].s, hit: race.broken.length,
      tick: snapshot && Math.round(snapshot.race.time * 90),
      serverS: server?.s, serverY: server?.height,
    });
    previous = now;
    if (stall && !delayed && boat.s >= 462) {
      // Skip one second of presentation only. Network and server continue normally.
      delayed = true;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) => {
        window.requestAnimationFrame = raf;
        return setTimeout(() => raf(fn), 1000);
      };
    }
  };
}

function report(name, rows) {
  const metrics = (sample) => {
    if (!sample.length) return null;
    const ms = sample.map(r => r.ms).sort((a,b) => a-b);
    const quantile = q => Number(ms[Math.floor(q * (ms.length - 1))]?.toFixed(2));
    return { frames: ms.length, p99: quantile(.99), max: quantile(1), over33: ms.filter(n => n > 33.33).length };
  };
  const windowAt = s => metrics(rows.filter(r => Math.abs(r.own - s) < 16));
  const ramp = rows.filter(r => r.s >= 446 && r.s < 465 && Math.abs(r.x + 3) <= 5.32);
  const below = Math.max(0, ...ramp.map(r => 2.72 * (r.s - 446) / 19 - r.y));
  const reversals = rows.filter((r,i) => i && r.s < rows[i-1].s - .001).length;
  const peak = Math.max(...rows.map(r => r.y));
  console.log(name, metrics(rows), {
    barrier281: windowAt(281), barrier418: windowAt(418), barrier680: windowAt(680),
    outliers: rows.filter(r => r.ms > 25).map(r => [Math.round(r.s), Math.round(r.ms), r.tick]),
    rampFrames: ramp.length, below, peak, reversals,
    breaks: rows.filter((r,i) => i && r.hit > rows[i-1].hit).map(r => Math.round(r.own)),
  });
  assert(ramp.length && below < .001 && !reversals && peak > 5);
}

const until = (p, s) => p.waitForFunction(d => window.framesQA.at(-1)?.s > d, s, { timeout: 35000 });
export async function measure({ browser, host, visit, button, baseURL }, mode) {
  const solo = mode === 'solo';
  const stall = mode === 'stall';
  assert(solo || stall || mode === 'duo');
  const a = await visit(host);
  await a.addInitScript(observe, { index: 0, stall });
  await a.goto('/tidebreak');
  await a.locator('.tb-poster').waitFor();
  if (solo) {
    await a.keyboard.press('Enter');
    await until(a, 1);
    await a.mouse.move(600,340);
    await a.mouse.down();
    await a.mouse.move(780,340);
    await until(a, 287);
    await a.mouse.move(530,340);
    await until(a, 710);
    const rows = await a.evaluate(() => window.framesQA);
    report('solo', rows);
    assert.equal(rows.at(-1).hit, 2);
    return;
  }
  const guest = await browser.newContext({
    baseURL, locale: 'ru-RU', viewport: { width: 375, height: 720 }, hasTouch: true, isMobile: true,
  });
  try {
    const b = await visit(guest);
    await b.addInitScript(observe, { index: 1, stall: false });
    await button(a, 'С другом').click();
    await button(a, 'Скопировать ссылку').click();
    await button(a, 'Ссылка скопирована').waitFor();
    const link = await a.evaluate(() => navigator.clipboard.readText());
    assert(link.startsWith(baseURL + '/join#'));
    await b.goto(link);
    await b.getByLabel('Ваше имя').fill('Пилот');
    await button(b, 'Войти гостем').tap();
    await a.locator('.tb-roster > div').nth(1).waitFor();
    await a.locator('.tb-boats button').nth(2).click();
    await b.locator('.tb-boats button').nth(1).tap();
    await button(a, 'Я готов').click();
    await button(b, 'Я готов').tap();
    await until(a, 1);
    await a.mouse.move(650,380);
    await a.mouse.down();
    await a.mouse.move(646,380);
    await until(a, 730);
    await b.waitForFunction(() => window.framesQA.at(-1)?.own > 697);
    const [left, right] = await Promise.all([a,b].map(p => p.evaluate(() => window.framesQA)));
    report('host', left);
    report('guest', right);
    const at = rows => new Map(rows.filter(r => r.serverS >= 420 && r.serverS <= 620).map(r => [r.tick,r]));
    const shared = at(left), other = at(right);
    let common = 0;
    for (const [tick, a] of shared) {
      const b = other.get(tick);
      if (!b) continue;
      assert.equal(a.serverS, b.serverS);
      assert.equal(a.serverY, b.serverY);
      common++;
    }
    const server = [...other.values()];
    const slope = server.filter(r => r.serverS >= 446 && r.serverS < 465);
    assert(common && slope.length);
    assert(slope.every(r => r.serverY >= (r.serverS - 446) * 2.72 / 19 - .001));
    console.log('identical server ticks', common, 'server peak', Math.max(...server.map(r => r.serverY)));
    if (stall) {
      const i = left.findIndex(r => r.ms >= 950);
      assert(i > 0 && left[i].s >= 465 && left[i].y > 0);
      console.log('held frame / recovery', left[i-1], left[i]);
    }
  } finally { await guest.close(); }
}
