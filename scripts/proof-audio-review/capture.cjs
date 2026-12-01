const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { attachMixRecorder } = require('./tap.cjs');

async function capture() {
  const out = process.env.REVIEW_DIR;
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage({ locale: 'ru-RU', viewport: { width: 1280, height: 820 } });
    const errors = [], blocked = [], marks = {};
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
      if (/Content Security Policy|Refused to (?:connect|load)/i.test(msg.text())) blocked.push(msg.text());
    });
    await page.addInitScript(attachMixRecorder);
    const wait = ms => page.waitForTimeout(ms);
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first().click({ timeout: 10000 });
    const square = async coord => { await button(new RegExp('^' + coord + ' ·')); await wait(1200); };
    const mark = async key => { marks[key] = await page.evaluate(() => performance.now()); };
    await page.goto('http://127.0.0.1:55321/');
    await page.locator('nav a[href="/games"]').first().click();
    await page.locator('a[href*="/proof"]').last().click();
    await button('Новая игра'); await mark('dialogue'); await wait(5200);
    await button('Посмотреть листок'); await wait(2500);
    await button('Вставить оттиск в раму'); await mark('firstBoard'); await wait(10500);
    for (const coord of ['A4', 'A5', 'E5']) await square(coord);
    await mark('ink'); await square('E4');
    assert.match(await page.locator('body').innerText(), /Удар краски|−1 лист/);
    await wait(2300); await square('C4'); await square('E4');
    await button('Следующая форма'); await wait(2500); await button('Развернуть карту');
    await button(/^Промокашка/); await mark('secondBoard'); await wait(10500);
    await button('Лев');
    for (const coord of ['C2', 'D4', 'B5', 'C3']) await square(coord);
    await button('Рута');
    for (const coord of ['D1', 'D5', 'E5']) await square(coord);
    await button('Следующая форма'); await wait(2500); await button('Открыть кассу');
    await button('Собрать последнюю форму'); await mark('climax'); await wait(12500);
    await button(/^Промокашка/);
    for (const coord of ['C1', 'C2', 'D2', 'D4']) await square(coord);
    await button('Лев'); await square('B2'); await button('Рута');
    for (const coord of ['C4', 'C5', 'E5']) await square(coord);
    await button('Лев'); await mark('press'); await square('D3'); await wait(2400);
    await button('Передать лист на катер'); await mark('ending'); await wait(44000);
    await button('Прочитать свой выпуск'); await mark('archive');
    const recordings = await page.evaluate(() => window.ivaEndMixRecording());
    assert.equal(recordings.length, 1); const {startMs, base64} = recordings[0];
    const seconds = Object.fromEntries(Object.entries(marks).map(([k,v]) => [k, (v-startMs)/1000]));
    const muted = await page.evaluate(() => window.ivaQADeviceGains());
    assert.deepEqual(muted, [0]); assert.deepEqual(errors, []); assert.deepEqual(blocked, []);
    await fs.writeFile(path.join(out, 'game.webm'), Buffer.from(base64,'base64'));
    await fs.writeFile(path.join(out, 'times.json'), JSON.stringify(seconds));
    console.log('Full game graph recorded. Physical sink gain 0; no CSP errors. Scene cue points (s)', seconds);
    console.log('Story dialogue in this game is written on screen; this is the audio beneath it.');
  } finally { await browser.close(); }
}
capture().catch(e => { console.error(e); process.exitCode = 1; });
