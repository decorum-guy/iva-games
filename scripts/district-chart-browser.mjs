/** Real four-seat games. Run after build:portal. Optional PLAYWRIGHT_CHROMIUM_EXECUTABLE selects an installed browser. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { createFeedbackHarness } from './district-feedback-fixtures.mjs';

const harness = await createFeedbackHarness({ scenarioIds: ['production-flight'] });
const output = join(harness.directory, 'chart');
await mkdir(output);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--mute-audio'] });
try {
  const account = harness.clients[0];
  const context = await browser.newContext({ storageState: harness.manifest.accounts[0].storageState,
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('iva.portal.language', 'en'));
  const page = await context.newPage();
  const problems = [], cases = [];
  page.on('pageerror', error => problems.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const svg = page.locator('.tb-surface');
  const fit = () => button('Fit whole map').click();
  async function bounds() {
    return svg.evaluate(surface => {
      const frame = surface.getBoundingClientRect();
      const bounds = [...surface.querySelectorAll('[data-tile-origin], .tb-harbor')].map(e => e.getBoundingClientRect());
      const xs = bounds.flatMap(r => [r.left, r.right]), ys = bounds.flatMap(r => [r.top, r.bottom]);
      return { x:frame.x, y:frame.y, width:frame.width, height:frame.height, landWidth:Math.max(...xs)-Math.min(...xs),
        landHeight:Math.max(...ys)-Math.min(...ys), clipped:bounds.filter(r => r.left<frame.left-1 || r.right>frame.right+1 || r.top<frame.top-1 || r.bottom>frame.bottom+1).length,
        viewport:[innerWidth,innerHeight], pageSize:[document.documentElement.scrollWidth,document.documentElement.scrollHeight] };
    });
  }
  async function checkHoverLabels() {
    const hint = page.locator('.tb-board-hint');
    for (const selector of ['[data-terrain]', '.has-building', '[data-board-layer="route"]', '[data-board-layer="building"]:not(.has-building)']) {
      const probe = await svg.locator(selector).evaluateAll(targets => {
        for (const target of targets) {
          const shape = target.querySelector('.tb-node-hit, .tb-edge-hit, polygon') ?? target;
          const box = shape.getBoundingClientRect();
          const x = box.x + box.width / 2, y = box.y + box.height / 2;
          if (document.elementFromPoint(x, y)?.closest('[data-board-target]') === target) {
            return { x, y, label:target.getAttribute('aria-label') };
          }
        }
      });
      assert.ok(probe, 'Pointer should reach ' + selector + ' at ' + JSON.stringify(page.viewportSize()));
      await page.mouse.move(probe.x, probe.y);
      await expect(hint).toBeVisible();
      await expect(hint).toHaveText(probe.label);
      const overlaps = await hint.evaluate(el => {
        const area = el.getBoundingClientRect();
        return [...document.querySelectorAll('.ta-bank-open,.ta-trade-open,.ta-cards>summary,.tb-navigation,.tb-minimap,.ta-trade-window:not([hidden])')]
          .map(node => node.getBoundingClientRect()).some(r => r.width && r.height &&
            r.left < area.right && r.right > area.left && r.top < area.bottom && r.bottom > area.top);
      });
      assert.equal(overlaps,false,'Hover label should be clear of cards, trade and camera controls');
    }
  }

  async function completeSetup(path) {
    await expect.poll(async () => {
      const { view } = await account.request(path + '/match');
      if (!view.phase.startsWith('setup')) return view.phase;
      if (view.activeParticipantId === view.you.participantId) {
        const option = view.legal.options[0];
        const action = view.phase === 'setup-home' ? { type:'place',nodeId:option.id } : { type:'route',edgeId:option.id };
        await account.request(path + '/actions',{actionId:randomUUID(),expectedRevision:view.revision,payload:{phaseId:view.phaseId,...action}});
      }
      return 'setup';
    }, {timeout:45_000,intervals:[300,500]}).toBe('roll');
    await expect(page.locator('.ta-trade-entries')).toBeVisible();
  }
  for (const [id, count] of [['longwater',49],['lantern-strait',52],['kite-isles',49]]) {
    let room;
    if (id === 'longwater') {
      await page.goto(harness.origin + '/games?new=district');
      const dialog = page.getByRole('dialog');
      const balanced = dialog.getByRole('checkbox', {name:'Balanced dice'});
      await expect(balanced).toBeChecked();
      await dialog.locator('label.district-map-card:has(input[value="longwater"])').click();
      await balanced.uncheck();
      const create = page.waitForResponse(r => r.url().endsWith('/rooms') && r.request().method()==='POST');
      await dialog.locator('button[type="submit"]').click();
      room = (await (await create).json()).room;
      assert.equal(room.settings.balancedDice,false);
      await expect(page.locator('.district-lobby-facts')).toContainText('Random');
      await button('Room settings').click();
      await expect(balanced).not.toBeChecked();
      await balanced.check();
      const save = page.waitForResponse(r => r.url().endsWith('/settings') && r.request().method()==='POST');
      await dialog.getByRole('button', {name:'Save',exact:true}).click();
      room = (await (await save).json()).room;
      await page.reload();
      await expect(page.locator('.district-lobby-facts')).toContainText('Balanced');
    } else {
      ({room} = await account.request('/rooms', {gameId:'district', title:id, capacity:4,
        settings:{mapId:id, mapVersion:'1', turnSeconds:300, ...(id==='kite-isles' ? {balancedDice:false} : {})}}));
    }
    assert.equal(room.settings.balancedDice,id !== 'kite-isles');
    const path = '/rooms/' + room.roomId;
    while (room.members.length < 4) room = (await account.request(path+'/bots',{difficulty:'normal',expectedRevision:room.revision})).room;
    await account.request(path+'/ready',{ready:true,expectedRevision:room.revision});
    await account.request(path+'/start',{expectedRevision:room.revision});
    await page.setViewportSize({width:1440,height:900});
    await page.goto(harness.origin + path);
    await expect(svg.locator('[data-tile-origin]')).toHaveCount(count);
    assert.equal(await svg.locator('image').count(),0);
    await button('Settings').click();
    await button('Match rules').click();
    await expect(page.locator('.territory-rules-grid')).toContainText(id === 'kite-isles' ? 'Random' : 'Balanced');
    await page.keyboard.press('Escape');
    await page.screenshot({path:join(output,id+'.png')});
    await button('Highlight on the map · Ore').click();
    await expect(svg.locator('[data-terrain="ore"][data-muted]')).toHaveCount(0);
    assert.ok(await svg.locator('[data-terrain][data-muted]').count()>0);
    await button('Clear resource highlight').click();

    const browserSession = await context.newCDPSession(page);
    for (const [width,height] of [[1440,900],[2560,1080],[1024,600],[844,390],[390,844]]) {
      await page.setViewportSize({width,height});
      for (const fullscreen of [false,true]) {
        if (fullscreen) {
          await button('Fullscreen').click();
          await expect.poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains('territory-match'))).toBe(true);
        }
        await fit();
        await expect.poll(async () => (await bounds()).clipped).toBe(0);
        const measured = await bounds();
        assert.deepEqual(measured.pageSize, measured.viewport);
        if (!fullscreen) assert.deepEqual(measured.viewport,[width,height]);
        const [viewWidth,viewHeight] = measured.viewport;
        if (viewWidth > 700) {
          assert.equal(measured.x,0); assert.equal(measured.y,0);
          assert.equal(measured.height,viewHeight); assert.ok(measured.width >= Math.min(viewWidth * .6, viewWidth-350));
        }
        cases.push({id,fullscreen,...measured});
      }
      await button('Exit fullscreen').click();
      await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
      // The Linux window manager restores the native window after the DOM fullscreen event.
      await expect.poll(async () => (await browserSession.send('Browser.getWindowForTarget')).bounds.windowState).toBe('normal');
    }
    await browserSession.detach();
    await button('Map only').tap();
    await expect.poll(async () => (await bounds()).height).toBe(844);
    await button('Zoom in').tap(); await button('Zoom in').tap();
    const mini = page.getByRole('button',{name:/^Minimap\./});
    await expect(mini).toBeVisible();
    const initialBox=await svg.getAttribute('viewBox');
    await mini.focus(); await mini.press('ArrowRight');
    await expect(svg).not.toHaveAttribute('viewBox',initialBox);
    await mini.tap({position:{x:12,y:14}});
    await button('Rotate map').tap();
    await expect(svg.locator('.tb-artwork')).toHaveAttribute('transform',/^rotate\(60 /);
    await fit(); await expect(mini).toHaveCount(0);
    await button('Show table panel').tap();
    await expect(page.locator('.territory-statusbar')).toBeVisible();
    await button('Map only').tap();
    await page.keyboard.press('Escape');
    await expect(button('Map only')).toBeFocused();
    const mobileBuild = id === 'lantern-strait';
    if (mobileBuild) await button('Map only').tap();
    else await page.setViewportSize({width:1440,height:900});
    await fit();
    const sites = svg.locator('[data-board-target^="node:"].is-available');
    const site = mobileBuild ? sites.nth(Math.floor(await sites.count() / 2)) : sites.last();
    const nodeKey = await site.getAttribute('data-board-target');
    if (mobileBuild) {
      await site.locator('.tb-node-hit').tap();
      await expect(page.locator('.territory-statusbar')).toBeVisible();
    } else {
      await site.focus();
      await site.press('Enter');
    }
    const response = page.waitForResponse(r => r.url().endsWith('/actions') && r.request().method()==='POST');
    await page.locator('.ta-purchase > .ta-primary').click();
    const result = await response; assert.equal(result.status(),200);
    const placed = (await result.json()).view;
    assert.equal(placed.buildings[nodeKey.slice(5)].ownerId,placed.you.participantId);
    const road = svg.locator('[data-board-target^="edge:"].is-available').first();
    await road.focus(); await road.press('Enter');
    const route = page.waitForResponse(r => r.url().endsWith('/actions') && r.request().method()==='POST');
    await page.locator('.ta-purchase > .ta-primary').click();
    assert.equal((await route).status(),200);
    if (id === 'lantern-strait') {
      await completeSetup(path);
      for (const [width,height] of [[1440,900],[844,390],[390,844],[390,600]]) {
        await page.setViewportSize({width,height});
        await fit();
        await checkHoverLabels();
      }
      await page.setViewportSize({width:1440,height:900});
      await fit();
      await page.locator('.ta-trade-entries .ta-trade-open').last().click();
      await expect(page.locator('.ta-trade-window:visible')).toBeVisible();
      await checkHoverLabels();
      await page.keyboard.press('Escape');
    }
  }
  assert.deepEqual(problems,[]);
  await writeFile(join(output,'measurements.json'),JSON.stringify({browser:browser.version(),cases},null,2));
  console.log(JSON.stringify({passed:true,browser:browser.version(),maps:3,layouts:cases.length,output}));
} finally { await browser.close(); await harness.dispose(); }
