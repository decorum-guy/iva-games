// Run after npm run build. A supplied path can point at an immutable release candidate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium, expect} from '@playwright/test';
import {early, late, finale} from './qa-routes.mjs';
import {ledgerPages} from './ledger.js';

const root = dirname(fileURLToPath(import.meta.url));
const supplied = process.argv[2] || join(root, '.qa/portable/A Bell for Two.html');
const hosted = /^https?:\/\//.test(supplied);
const catalogue = process.argv[3];
const html = hosted ? await (async () => {
  const response = await fetch(supplied);
  assert.equal(response.status, 200);
  return Buffer.from(await response.arrayBuffer());
})() : await readFile(resolve(supplied));
const sha256 = createHash('sha256').update(html).digest('hex');
const artifacts = join(root, '.qa/validation', sha256.slice(0, 16));
await mkdir(artifacts, {recursive:true});
// The Cloud browser policy blocks file: navigation. Serve only the downloadable
// document; a sibling asset request is an error. Reconnect solely for reloading it.
const copy = join(artifacts, 'A Bell for Two.html');
await writeFile(copy, html);
const server = hosted ? undefined : createServer((req,res) => {
  if(req.url!=='/'){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
});
if (server) { server.listen(0,'127.0.0.1'); await once(server,'listening'); }
const url = hosted ? supplied : `http://127.0.0.1:${server.address().port}/`;
const executablePath = process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({executablePath, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const summary = [];

async function campaign(lang, ledger, ally, ending, viewport) {
  const context = await browser.newContext({locale:lang, viewport, deviceScaleFactor:1});
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    const request = req.url();
    if (/^(data:|blob:)/.test(request)) return;
    if (hosted ? new URL(request).origin !== new URL(url).origin : request !== url) external.push(request.slice(0,180));
  });
  const button = id => page.locator(`button[data-act="${id}"]`).last();
  const cell = square => page.locator(`[data-cell="${square}"]`);
  const ledgerText = new Set(['record','use','return'].flatMap(stage =>
    ledgerPages(stage,ledger).map(passage=>passage[lang])));
  let turns = 0, passages = 0;
  async function checkLayout(contextName) {
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(widths[0] <= widths[1]+1, `${lang} ${contextName}: horizontal overflow ${widths}`);
  }
  async function click(id) {
    const target=button(id);
    await expect(target).toBeEnabled();
    // Test actual reachability including overlays and clipping, then perform a normal click.
    await target.click({trial:true});
    await target.click();
  }
  async function advance() {
    while (await button('next').isVisible()) {
      assert.ok(++passages < 300, 'Story must advance');
      ledgerText.delete(await page.locator('#passage').textContent());
      await checkLayout('chronicle');
      await click('next');
    }
  }
  async function move(step) {
    const kind = {m:'move', p:'pass', r:'ring', w:'wait', s:'strike'}[step[0]];
    const square = step.slice(1);
    const before = Number((await page.locator('#turn').innerText()).match(/\d+/)[0]);
    if (kind !== 'move') await click(`mode-${kind}`);
    if (kind !== 'wait') {
      await expect(cell(square)).toHaveAttribute('data-legal','true');
      await cell(square).click();
    }
    await expect(page.locator('#turn')).toHaveText(new RegExp(`${before+1}$`));
    if(kind==='move'||kind==='pass') await expect(cell(square)).toHaveAttribute('data-hero','true');
    turns++;
    // Orders are blocked briefly during the visible move transition, just as on hardware.
    await page.waitForTimeout(260);
  }
  async function walk(line) { for(const step of line.split(' ')) await move(step); }
  async function noForecast() {
    await expect(page.locator('.forecast,.bb-ray,.bb-origin,.bb-clock,.bb-danger')).toHaveCount(0);
    await expect(page.locator('[data-legal="true"]')).toHaveCount(0);
  }
  async function reloadAndKeepSave() {
    if (!hosted) await context.setOffline(false);
    await page.reload();
    if (!hosted) await context.setOffline(true);
    await expect(button('continue')).toBeVisible();
    await click('new'); await expect(button('overwrite-yes')).toBeVisible();
    await click('close');
  }
  async function chooseLedger(entry) {
    const choices=page.locator('button[data-act^="ledger-"]');
    await expect(choices).toHaveCount(2);
    await checkLayout('ledger');
    const before=await choices.allTextContents();
    await reloadAndKeepSave(); await click('continue');
    await expect(choices).toHaveText(before);
    await page.screenshot({path:join(artifacts,`${lang}-ledger.png`)});
    await click(`ledger-${entry}`);
    await expect(choices).toHaveCount(0);
  }
  async function settingsAndResume() {
    await click('pause');
    await expect(page.locator('#app')).toHaveAttribute('inert','');
    await click('settings');
    const music=page.locator('[data-vol="music"]'), effects=page.locator('[data-vol="fx"]');
    await music.focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight');
    await effects.focus(); await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft');
    await expect(music).toHaveValue('1'); await expect(effects).toHaveValue('99');
    await click('pause'); await click('close');
    await reloadAndKeepSave(); await click('settings');
    await expect(music).toHaveValue('1'); await expect(effects).toHaveValue('99');
    await click('close'); await click('continue');
    await expect(cell('b4')).toHaveAttribute('data-hero','true');
    await expect(page.locator('#turn')).toHaveText(/2$/);
  }
  async function inspectEcho(from) {
    await click('inspect-boss-3-2');
    const label=page.locator('.forecast strong');
    await expect(label).toHaveText(new RegExp(`D4.*${lang==='en'?'echo from':'эхо из'} ${from}`));
    const x=from.charCodeAt(0)-65,y=6-Number(from[1]);
    await expect(page.locator(`.bb-origin[cx="${x*100+50}"][cy="${y*100+50}"]`)).toHaveCount(1);
    await expect(cell('d4')).toHaveAttribute('aria-label',lang==='en'?/Ringer/:/звонарь/);
    await page.screenshot({path:join(artifacts,`${lang}-echo.png`)});
  }
  try {
    if (catalogue) {
      await page.goto(catalogue);
      const title = lang === 'ru' ? /Колокол на двоих|A Bell for Two/ : /A Bell for Two|Колокол на двоих/;
      const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: title }) });
      await expect(card).toBeVisible();
      await card.scrollIntoViewIfNeeded();
      await expect.poll(() => card.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
      await card.getByRole('link', { name: /Играть|Play/ }).click();
      await expect(page).toHaveURL(url);
    } else await page.goto(url);
    await expect(button('new')).toBeVisible();
    if (!hosted) {
      await context.setOffline(true);
      assert.equal(await page.evaluate(()=>navigator.onLine),false);
    }
    assert.equal(await button('continue').count(),0,'Fresh profile');
    await click(`lang-${lang}`); await expect(page.locator('html')).toHaveAttribute('lang',lang);
    await checkLayout('menu'); await click('new');
    for (let chapter=0;chapter<8;chapter++) {
      await advance();
      if(chapter===3) { await chooseLedger(ledger); await advance(); }
      if(chapter===4) { await checkLayout('choice'); await click(`route-${ally}`); await advance(); }
      await expect(page.locator('[role=gridcell]')).toHaveCount(36);
      await expect(page.locator('#turn')).toHaveText(/1$/); await checkLayout(`board ${chapter+1}`);
      if(chapter===0) {
        await page.locator('.bb-real').first().waitFor({state:'attached'});
        await page.screenshot({path:join(artifacts,`${lang}-opening.png`)});
        const line=early[0].split(' '); await move(line.shift()); await settingsAndResume();
        await walk(line.join(' '));
      } else if(chapter<4) await walk(early[chapter]);
      else if(chapter<7) {
        await expect(page.locator('.bb-companion')).toContainText(lang==='en'?'Ilya':'Дора');
        await walk(late[ally][chapter-4]);
      } else if(ally==='cloth') {
        await walk('pb2 md2 pf4 mf5'); await inspectEcho('F4');
        await walk('wf5 wf5'); await expect(button('retry')).toBeVisible();
        await noForecast(); await checkLayout('defeat'); await click('retry');
        await expect(cell('a1')).toHaveAttribute('data-hero','true');
        await expect(page.locator('#turn')).toHaveText(/1$/);
        await walk('pb2 md2 pf4 mf5 pd3 ma3 ma6 mb6');
        await expect(cell('b6')).toHaveAttribute('aria-label',/Погасший фонарь/);
        await expect(page.locator('.reaction')).toContainText('Переправой');
        await walk('pc5 wc5 pb6');
        await expect(cell('b6')).toHaveAttribute('aria-label',/Зажжённый фонарь/);
        await walk('ma6 ma3 mf3 mf6');
      } else {
        const [first,second] = finale[ally][ending].split('mf5 ');
        await walk(`${first}mf5`); await inspectEcho('F3'); await walk(second);
      }
      await noForecast(); await checkLayout('victory'); await click('finish-board');
    }
    await advance(); await expect(page.locator('.credit-sheet')).toBeVisible(); await checkLayout('credits');
    await expect(page.locator('.credit-sheet')).toContainText(lang==='en'?'Ilya':'Дора');
    await page.screenshot({path:join(artifacts,`${lang}-credits.png`)});
    const original = await page.evaluate(() => localStorage.getItem('iva.aBellForTwo.campaign.v1'));
    const other = ally === 'cloth' ? 'pole' : 'cloth';
    await click('replay-' + other);
    await expect(cell('d4')).toBeVisible();
    await walk(finale[other].strike);
    await click('finish-board');
    await expect(button('next')).toBeVisible();
    assert.equal(await page.evaluate(() => localStorage.getItem('iva.aBellForTwo.campaign.v1')), original);
    await click('pause');
    await click('home'); await expect(button('archive')).toBeVisible();
    // Read the normal saved result only after the actual epilogue and return to menu.
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('iva.aBellForTwo.campaign.v1')));
    assert.equal(saved.finished,true); assert.equal(saved.ending,ending); assert.equal(saved.route,ally);
    assert.equal(saved.ledger,ledger);
    assert.equal(ledgerText.size,0,'The selected entry, its practical use and its return must appear in the story');
    assert.ok(passages>=49 && passages<=51, `Expected 49–51 story pages, saw ${passages}`);
    assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    return {lang, ledger, ally, ending, viewport, turns, passages, offline:!hosted, externalRequests:external, pageErrors:errors};
  } catch(error) {
    await page.screenshot({path:join(artifacts,`${lang}-failure.png`)});
    throw new Error(`${lang} after ${turns} orders / ${passages} passages: ${error.message}`,{cause:error});
  } finally { await context.close(); }
}
async function checkHostedMusic() {
  const rootUrl = new URL(url);
  const bare = new URL(rootUrl);
  bare.pathname = bare.pathname.replace(/\/$/, '');
  bare.search = '?lang=en';
  const redirect = await fetch(bare, {redirect:'manual'});
  assert.equal(redirect.status, 308);
  assert.equal(new URL(redirect.headers.get('location'), bare).href, rootUrl.href + '?lang=en');
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(new URL('music.html', rootUrl).href);
    await expect(page.getByRole('heading', {name:'Колокол на двоих'})).toBeVisible();
    await page.getByRole('button', {name:'English'}).click();
    const players = page.locator('audio');
    await expect(players).toHaveCount(4);
    for (const player of await players.all()) {
      await player.evaluate(async audio => {
        audio.muted = true;
        await audio.play();
      });
      await expect.poll(() => player.evaluate(audio => audio.currentTime)).toBeGreaterThan(0);
      await player.evaluate(audio => audio.pause());
    }
    await page.getByRole('link', {name:'Back to the game'}).click();
    await expect(page.locator('button[data-act="new"]')).toBeVisible();
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

try {
  if (hosted) await checkHostedMusic();
  for(const plan of [['ru','count','cloth','relay',{width:1280,height:800}],['en','depth','pole','strike',{width:390,height:664}]]) {
    const result=await campaign(...plan); summary.push(result); console.log(JSON.stringify(result));
  }
  await writeFile(join(artifacts,'report.json'),JSON.stringify({sha256,results:summary},null,2)+'\n');
  console.log(`${hosted ? 'Hosted' : 'Portable'} browser regression passed. SHA-256 ${sha256}`);
} finally { await browser.close(); server?.close(); }
