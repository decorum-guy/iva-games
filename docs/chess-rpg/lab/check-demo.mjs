import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { rounds, readDemo } from './demo.mjs';
import { choices, describe, label, predatorIntents, terminal, transition } from './board.mjs';
import { exitWitness } from './tactics.mjs';

const output = resolve(process.env.RPG_QA_OUTPUT || '.qa/grass-demo/verified');
const online = process.env.RPG_LAB_ORIGIN || 'http://127.0.0.1:54630/';
const file = pathToFileURL(resolve('.qa/grass-demo/playable/Высота травы — демо.html')).href;
const lossStage2 = ['dog@b4', 'dog@c2', 'dog@a3+', 'dog@c2+', 'dog@b4+', 'dog@d3+'];
const lossBoss = ['dog@c1', 'rook@a4', 'rook@a5', 'rook@b5'];
const stages = {
  routes: [['e3', 'c5'], ['b5'], ['e3']],
  next: [['К волчьей тропе', 'On to the trail'], ['К перевалу', 'On to the pass'], ['Завершить демо', 'Finish demo']],
  enter: [[], ['Выйти на тропу', 'Take the trail'], ['Подняться на перевал', 'Climb the pass']],
};
await mkdir(output, { recursive: true });

async function play(context, profile, language, fallback) {
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  page.setDefaultTimeout(7000);
  const word = (ru, en) => language === 0 ? ru : en;
  const button = name => page.getByRole('button', { name, exact: true });
  const act = locator => fallback ? locator.tap() : locator.click();
  const click = (ru, en) => act(button(word(ru, en)));
  const box = n => page.locator('#sq-' + label(n));
  const snap = suffix => page.screenshot({ path: resolve(output, profile + '-' + suffix + '.png') });
  const saved = () => page.evaluate(() => localStorage.getItem('iva.grass.demo.1'));
  const verifyWidth = async () => assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const restore = async (finished = false) => {
    const before = await saved();
    await page.reload();
    await (finished ? click('Итог демо', 'Demo result') : click('Продолжить', 'Continue'));
    assert.equal(await saved(), before);
    await verifyWidth();
  };
  const observe = async (board, state) => {
    for (const [index, cell] of state.pieces.slice(0, 2).entries()) {
      assert.ok((await box(cell).getAttribute('aria-label')).includes(
        index ? word('Собака', 'Dog') : word('Лика', 'Lika'),
      ));
    }
    if (!state.caught && state.flock >= 0)
      assert.ok((await box(state.flock).getAttribute('aria-label')).includes(word('ягнята', 'lambs')));
    if (terminal(board, state) === 'playing') {
      const targets = new Set(predatorIntents(board, state).flatMap(({ path }) => path));
      assert.equal(await page.locator('.cell.pursuit').count(), targets.size);
    }
    for (const [index, { cell }] of state.predators.entries())
      assert.ok((await box(cell).getAttribute('aria-label')).includes(
        board.predators[index].hunter ? word('Седой', 'Grey') : word('Волк', 'Wolf'),
      ));
    await verifyWidth();
  };
  const walk = async (index, route, replay = true) => {
    const { board } = rounds[index];
    let state = board.initial;
    for (const [turn, token] of route.entries()) {
      const a = [...choices(board, state)].find(move => describe(move) === token);
      assert.ok(a, token);
      await (a.actor ? click('Собака', 'Dog') : click('Лика', 'Lika'));
      if (!fallback && !turn && index === 1) {
        const canEnterFromBelow = a.to >= 5;
        await box(a.to + (canEnterFromBelow ? -5 : 5)).focus();
        await page.keyboard.press(canEnterFromBelow ? 'ArrowUp' : 'ArrowDown');
        assert.equal(await page.locator(':focus').getAttribute('id'), 'sq-' + label(a.to));
        await page.keyboard.press('Enter');
      } else await act(box(a.to));
      const order = page.locator('[data-order="' + token + '"]');
      const after = transition(board, state, a);
      if (after.caught || after.flock < 0)
        assert.match(await order.getAttribute('class'), /risk-order/);
      await act(order);
      await page.waitForFunction(() => document.querySelector('.cell:disabled') === null);
      state = after;
      await observe(board, state);
      if (index === 2 && state.phase === 1 && turn > 0 && replay && !fallback) {
        if (!(await page.locator('.objective').count())) continue;
        assert.match(await page.locator('.objective').innerText(), /Седой преследует/);
        if (turn === 3) await snap('hunt');
      }
      if (turn === 0 && replay && index > 0) {
        await restore();
        await observe(board, state);
      }
    }
    return terminal(board, state);
  };

  await page.goto(fallback ? file : online);
  if (language === 1) await act(button('English'));
  await snap('menu');
  await click('Новая игра', 'New game');
  await click('Прислушаться', 'Listen');
  await click('Подойти к Яне', 'Go to Yana');
  await click('Открыть калитку', 'Open the gate');
  const record = [];
  for (const [index, round] of rounds.entries()) {
    if (index) {
      await restore();
      await click(...stages.enter[index]);
    }
    if (fallback) {
      await page.locator('.paper-counter.lika').waitFor();
      assert.equal(await page.locator('.paper-counter.wolf').count(), round.board.predators.length);
    } else {
      await page.locator('.overlay[data-visible="1"]').waitFor();
      const modelCount = await page.locator('.overlay').evaluate(o =>
        [o.dataset.wolf1, o.dataset.wolf2].filter(Boolean).length);
      assert.equal(modelCount, round.board.predators.length);
    }
    await snap('stage-' + (index + 1));
    if (index && !fallback) {
      assert.equal(await walk(index, index === 1 ? lossStage2 : lossBoss, false), 'caught');
      await click('Повторить этап', 'Retry stage');
      assert.equal(readDemo(await saved()).game.rounds.at(-1).retries, 1);
      assert.equal(readDemo(await saved()).state.turn, 0);
    }
    const exit = stages.routes[index][index === 0 && fallback ? 1 : 0];
    const route = exitWitness(round.id, exit);
    assert.equal(await walk(index, route), 'home');
    await click(...stages.next[index]);
    record.push({ level: round.id, exit, moves: route.length, testedLoss: index > 0 && !fallback });
  }
  await page.getByRole('heading', { name: word('Все тринадцать', 'All Thirteen') }).waitFor();
  await restore(true);
  assert.equal(await page.locator('.journey-result li').count(), 3);
  assert.match(await page.locator('.body').innerText(), fallback ? /hayloft key/ : /восемь дворов/);
  await snap('ending');
  assert.deepEqual(errors, []);
  assert.ok(!fallback || requests.every(url => !/^https?:/.test(url)), 'Offline file made a network request');
  console.log(profile, record);
  return { profile, record, errors, networkRequests: requests.filter(url => /^https?:/.test(url)).length };
}

const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--mute-audio'] });
try {
  const desktop = await browser.newContext({ viewport: { width: 1220, height: 800 } });
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
    isMobile: true, hasTouch: true, offline: true,
  });
  await phone.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.includes('webgl') ? null : native.call(this, kind, ...args);
    };
  });
  const reports = await Promise.all([
    play(desktop, 'desktop-ru', 0, false),
    play(phone, 'offline-en-touch', 1, true),
  ]);
  await writeFile(resolve(output, 'summary.json'), JSON.stringify(reports, null, 2) + '\n');
} finally {
  await browser.close();
}
