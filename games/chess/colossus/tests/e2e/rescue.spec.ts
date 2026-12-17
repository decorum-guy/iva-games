import type { Page } from '@playwright/test';
import {
  applyAction, boardForecast, CARD_LIST, createGame, editPractice, legalCardActions, planIntent,
  ROYAL_DECK, squareName, type Action, type CardId, type GameState,
} from '../../src/core';
import { activate, board, cell, expect, mobileIntent, test } from './helpers';
import { projectedSquare } from './projectedSquare';

type Play = Extract<Action, { type: 'card' }>;
const end = { type: 'end' } as const;

async function resume(page: Page, state: GameState, lang: 'ru' | 'en' = 'en', view = '2d') {
  const practice = state.mode === 'practice';
  const slot = practice ? 'colossus.practice.v1' : 'colossus.save.v1';
  await page.addInitScript(({ state, slot, view, lang }) => {
    // Each tab gets its own fixture, even when a test uses a shared browser context.
    // Reloads must read what the game actually saved.
    if (sessionStorage.getItem('rescue-fixture')) return;
    sessionStorage.setItem('rescue-fixture', '1');
    localStorage.setItem('colossus.settings.v1', JSON.stringify({ lang, view, sound: false, reduced: false, theme: 'ivory' }));
    localStorage.setItem(slot, JSON.stringify({
      state, attemptId: 'rescue', options: {
        boss: state.boss.id, mode: state.mode, difficulty: state.difficulty,
        deck: state.selectedDeck, seed: state.secret!.runSeed,
      },
    }));
  }, { state, slot, view, lang });
  await page.goto('/colossus/');
  await activate(page.locator('.start-actions .primary-button:not([data-testid="start-game"])'));
  if (view === '3d') await expect(page.locator('.scene-hp').first()).toBeVisible();
  else await expect(board(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(120);
}

async function observeLayout(page: Page) {
  await page.evaluate(() => {
    const rects = () => ['.arena-surface', '.board-flat, .board-scene canvas', '.board-view-toggle', '.end-button', '.hand-section']
      .map(selector => {
        const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
        return [x, y, width, height];
      });
    const first = rects();
    let frames = 0, drift = 0, id = 0;
    function frame() {
      const current = rects();
      current.forEach((rect, i) => rect.forEach((x, j) => { drift = Math.max(drift, Math.abs(x - first[i][j])); }));
      frames++;
      id = requestAnimationFrame(frame);
    }
    frame();
    Object.assign(window, { measuredLayout: () => { cancelAnimationFrame(id); return { frames, drift, first, last: rects() }; } });
  });
}
async function stable(page: Page, name: string) {
  await page.waitForTimeout(180);
  const values = await page.evaluate(() => (window as unknown as {
    measuredLayout: () => { frames: number; drift: number; first: number[][]; last: number[][] };
  }).measuredLayout());
  await test.info().attach(name, { contentType: 'application/json', body: JSON.stringify(values) });
  expect(values.frames).toBeGreaterThan(1);
  expect(values.drift).toBeLessThan(1);
}

async function checkNumbers(page: Page, g: GameState) {
  const expected = Object.entries(boardForecast(g).cells).map(([k, v]) => [squareName(Number(k)), v!.min, v!.max]).sort();
  await expect.poll(() => page.locator('[data-damage-for]').evaluateAll(items => items.map(el => [
    el.getAttribute('data-damage-for'), Number(el.getAttribute('data-min')), Number(el.getAttribute('data-max')),
  ]).sort())).toEqual(expected);
  await expect.poll(() => page.locator('.health-position .unit-health,.scene-hp,.incoming').evaluateAll(nodes => {
    const boxes = nodes.map(n => n.getBoundingClientRect());
    return boxes.some((r, i) => boxes.slice(i + 1).some(b =>
      r.left < b.right - .1 && r.right > b.left + .1 && r.top < b.bottom - .1 && r.bottom > b.top + .1));
  })).toBe(false);
}

async function playCard(page: Page, g: GameState, action: Play) {
  for (const id of action.targets ?? []) {
    const target = cell(page, squareName(g.units.find(u => u.id === id)!.square!));
    await expect(target).toHaveClass(/legal/);
    await activate(target);
  }
  if (action.to !== undefined) await activate(cell(page, squareName(action.to)));
  if (action.step !== undefined) await page.locator('.card-reading select').selectOption(String(action.step));
  const result = applyAction(g, action);
  await checkNumbers(page, result);
  await activate(page.locator('.card-target-panel .primary-button'));
  await expect(page.locator('.card-target-panel')).toHaveCount(0);
  await checkNumbers(page, result);
  return result;
}

test('every card can be inspected, cancelled and played without moving the board', async ({ context }) => {
  test.setTimeout(300_000);
  for (const card of CARD_LIST) await test.step(card.id, async () => {
    const page = await context.newPage();
    try {
      const g = editPractice(createGame({ mode: 'practice', shadowPawns: false }),
        { units: [{ id: 'king', hp: 17 }, { id: 'queen', hp: 4 }], hand: [card.id], focus: Math.max(4, card.cost) });
      const legal = legalCardActions(g, card.id) as Play[];
      const play = card.id === 'hospital' ? legal.find(a => a.targets?.length === 2 && a.targets.includes('king') && a.targets.includes('queen'))! : legal[0];
      expect(play).toBeDefined();
      await resume(page, g);
      await observeLayout(page);
      const select = page.locator('.hand-cards [data-card="' + card.id + '"]');
      await activate(select);
      await expect(page.locator('.card-reading h3')).toContainText(card.name.en);
      await activate(page.locator('.card-target-panel .icon-button'));
      await activate(select);
      if (card.id === 'bandage') await expect(cell(page, 'e1')).not.toHaveClass(/legal/);
      const after = await playCard(page, g, play);
      await stable(page, card.id);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('colossus.practice.v1')!).state);
      expect(saved.units).toEqual(after.units);
      expect(saved.hand).toEqual([]);
      expect(saved.focus).toBe(after.focus);
    } finally { await page.close(); }
  });
});

test('knight retreat stays in the command bar through cancel and strike', async ({ page }) => {
  const game = editPractice(createGame({ mode: 'practice', shadowPawns: false }), { units: [{ id: 'knight', square: 37 }] });
  await resume(page, game, 'ru');
  await observeLayout(page);
  await activate(cell(page, 'f5'));
  await activate(page.locator('.piece-actions button').nth(1));
  await activate(cell(page, 'd6'));
  await expect(page.locator('.target-instruction')).toBeVisible();
  await activate(page.locator('.target-instruction button'));
  await activate(cell(page, 'd6'));
  await activate(cell(page, 'e4'));
  await expect(cell(page, 'e4')).toHaveAttribute('aria-label', /Конь/);
  await stable(page, 'retreat');
});

function crisis(seed: number, difficulty: 'abyss' | 'veteran', round: number) {
  let g = createGame({ boss: 'pulsar', deck: ROYAL_DECK, seed, difficulty });
  while (g.round < round) {
    g = applyAction(g, end);
    if (g.mustDiscard) g = applyAction(g, { type: 'discard', cardId: g.hand.find(k => !k.startsWith('king-'))! });
  }
  return g;
}

test('the lethal response resolves on a single click with commands left', async ({ page }) => {
  const g = crisis(2, 'veteran', 6);
  expect(g.commands).toBe(3);
  expect(applyAction(g, end).outcome?.reason).toBe('king-dead');
  const dialogs: string[] = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  await resume(page, g, 'ru');
  await checkNumbers(page, g);
  await expect(page.locator('.result-overlay')).toHaveCount(0);
  await activate(page.locator('.end-button'));
  await expect(page.locator('.result-overlay')).toBeVisible();
  expect(dialogs).toEqual([]);
  await expect(page.locator('.end-round-modal')).toHaveCount(0);
  await page.screenshot({path:test.info().outputPath('defeat.png')});
});

test('a survivable early end still asks, and the player can stay', async ({ page }) => {
  const g = createGame({ boss: 'pulsar', deck: ROYAL_DECK, seed: 1 });
  await resume(page, g);
  await activate(page.locator('.end-button'));
  await expect(page.locator('.end-round-modal')).toBeVisible();
  await activate(page.locator('.end-round-modal .secondary-button'));
  await checkNumbers(page, g);
  await expect(page.locator('.round-counter b')).toContainText('1');
});

const rescues: [CardId, number, 'veteran'|'abyss', number, string, number?][] = [
  ['king-flight', 2, 'veteran', 6, 'king', 22],
  ['king-relay', 74, 'abyss', 3, 'knight'],
  ['king-aegis', 1, 'veteran', 6, 'king'],
  ['king-renewal', 1, 'veteran', 6, 'king'],
];
for (const [cardId, seed, difficulty, round, target, to] of rescues) {
  test('Pulsar rescue with ' + cardId, async ({ page }) => {
    const g = crisis(seed, difficulty, round);
    await resume(page, g, cardId === 'king-flight' || cardId === 'king-aegis' ? 'ru' : 'en');
    await checkNumbers(page, g);
    await observeLayout(page);
    const card = page.locator('.hand-cards [data-card="' + cardId + '"]');
    await activate(card);
    await page.screenshot({ path: test.info().outputPath('card.png') });
    const saved = await playCard(page, g, { type: 'card', cardId, targets: [target], to });
    await stable(page, cardId);
    await activate(page.locator('.end-button'));
    if (saved.commands) await activate(page.locator('.end-round-modal .primary-button'));
    await expect(page.locator('.round-counter b')).toContainText(String(round + 1));
    const reply = applyAction(saved, end);
    await expect(page.locator('[data-health-for="king"] b')).toHaveText(String(reply.units.find(u => u.id === 'king')!.hp));
    await expect(page.locator('.result-overlay')).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath('rescued.png') });
  });
}

test('the hand stays usable by arrows, Escape and repeated browsing', async ({ page }) => {
  await resume(page, crisis(74, 'abyss', 3));
  const card = page.locator('.hand-cards [data-card="bandage"]');
  await activate(card);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.card-reading h3')).toContainText('Stone Skin');
  await activate(page.getByRole('button', { name: 'Previous card', exact: true }));
  await expect(page.locator('.card-reading h3')).toContainText('Bandage');
  await page.keyboard.press('Escape');
  await expect(page.locator('.card-target-panel')).toHaveCount(0);
  await expect(card).toBeFocused();
});

test('a swipe turns one page and the very next tap turns it back', async ({ page }, info) => {
  await resume(page, crisis(74, 'abyss', 3));
  const touch = info.project.use.hasTouch;
  const tray = page.locator('.hand-cards');
  const start = () => tray.evaluate(t => t.scrollLeft);
  const cdp = await page.context().newCDPSession(page);
  async function slide(selector: string) {
    const area = (await page.locator(selector).boundingBox())!;
    for (let i = 0; i < 10; i++) await cdp.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [{ x: area.x + area.width * (.8 - i * .05), y: area.y + area.height * .45 }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  if (touch) await slide('.hand-cards');
  else { await tray.hover(); await page.mouse.wheel(0, 100); }
  await expect.poll(start).toBeGreaterThan(0);
  await activate(page.getByRole('button', { name: 'Previous cards', exact: true }));
  await expect.poll(start).toBe(0);
  await activate(page.locator('.hand-cards [data-card="bandage"]'));
  if (touch) await slide('.card-reading');
  else await page.keyboard.press('ArrowRight');
  await expect(page.locator('.card-reading h3')).toContainText('Stone Skin');
  await activate(page.getByRole('button', { name: 'Previous card', exact: true }));
  await expect(page.locator('.card-reading h3')).toContainText('Bandage');
});

async function reopen(page: Page) {
  await page.reload();
  await activate(page.locator('.start-actions .primary-button:not([data-testid="start-game"])'));
  await expect(board(page)).toBeVisible();
}

test('an unfinished Veteran hunt survives Core cooldown on 24 and reloads with an empty deck', async ({ page }) => {
  const g = createGame({ boss: 'pulsar', difficulty: 'veteran', seed: 25 });
  Object.assign(g, { round: 24, roundLimit: 24, discard: [...g.selectedDeck], hand: [], deckRemaining: 0 });
  g.secret!.playerDeck = [];
  Object.assign(g.boss, { hp: 23, armor: 0, combatCount: 3 });
  g.units.find(u => u.id === 'king')!.hp = 4;
  g.intent = planIntent(g);
  expect(g.intent.name.en).toBe('Core cooldown');
  await resume(page, g, 'ru');
  const round = page.locator('.round-counter b');
  await expect(round).toHaveText('24');
  await checkNumbers(page, g);
  await activate(page.locator('.end-button'));
  await activate(page.locator('.end-round-modal .primary-button'));
  await expect(round).toHaveText('25');
  const after = applyAction(g, end);
  await reopen(page);
  await expect(round).toHaveText('25');
  await expect(page.locator('.result-overlay')).toHaveCount(0);
  await checkNumbers(page, after);
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('colossus.save.v1')!).state);
  expect(state).toEqual(JSON.parse(JSON.stringify(after)));
  expect(state).toMatchObject({ outcome: null, roundLimit: null, deckRemaining: 0, hand: [], boss: { hp: 23 } });
  await expect(page.locator('[data-health-for="king"] b')).toHaveText('4');
});

test('the practice deadline is opt-in and reversible across reloads', async ({ page }) => {
  const g = createGame({ mode: 'practice', shadowPawns: false, bossCards: false });
  g.round = 24;
  g.boss.combatCount = 3;
  g.intent = planIntent(g);
  await resume(page, g);
  const box = page.locator('.practice-limit input');
  for (const wasLimited of [false, true]) {
    await activate(page.getByRole('button', { name: 'Position editor', exact: true }));
    await activate(page.locator('.practice-sections button').nth(1));
    await expect(box).toBeChecked({ checked: wasLimited });
    await activate(box);
    await activate(page.locator('.practice-workspace footer .primary-button'));
    await expect(page.locator('.practice-workspace')).toHaveCount(0);
    await reopen(page);
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('colossus.practice.v1')!).state);
    expect(raw.roundLimit).toBe(wasLimited ? null : 24);
  }
  await activate(page.locator('.end-button'));
  await activate(page.locator('.end-round-modal .primary-button'));
  await expect(page.locator('.round-counter b')).toHaveText('25');
});

for (const count of [1, 2, 3]) {
  test('Unbroken Formation protects the king in a group of ' + count, async ({ page }) => {
    const g = editPractice(createGame({ mode: 'practice', shadowPawns: false, bossCards: false }), {
      hand: ['formation'], focus: 4, units: [{ id: 'king', hp: 4 }],
    });
    const label = { ru: 'Удар', en: 'Strike' };
    g.intent.steps = [{ kind: 'area', damage: 2, label, cells: [4, 3, 0] }, { kind: 'area', damage: 3, label, cells: [4] }];
    const targets = ['king', 'queen', 'rook'].slice(0, count);
    for (const piece of g.units) {
      if (!targets.includes(piece.id)) Object.assign(piece, { hp: 0, square: null });
    }
    await resume(page, g, count === 2 ? 'ru' : 'en');
    await checkNumbers(page, g);
    await activate(page.locator('.hand-cards [data-card="formation"]'));
    for (const [i, id] of targets.entries()) {
      const target = cell(page, squareName(g.units.find(u => u.id === id)!.square!));
      await expect(target).toHaveClass(/legal/);
      await activate(target);
      const ready = i + 1 === targets.length;
      const hint = count === 2 ? (ready ? 'Нажмите «Применить»' : 'Добавьте цель или примените')
        : (ready ? 'Press Apply' : 'Add a target or press Apply');
      await expect(page.locator('.selection-hint')).toHaveText(hint);
      await checkNumbers(page, applyAction(g, { type: 'card', cardId: 'formation', targets: targets.slice(0, i + 1) }));
    }
    const shielded = applyAction(g, { type: 'card', cardId: 'formation', targets });
    await activate(page.locator('.card-target-panel .primary-button'));
    await expect(page.locator('.card-target-panel')).toHaveCount(0);
    await reopen(page);
    await checkNumbers(page, shielded);
    await expect(page.locator('[data-damage-for="e1"]')).toHaveAttribute('data-max', '2');
    await activate(page.locator('.end-button'));
    await activate(page.locator('.end-round-modal .primary-button'));
    await expect(page.locator('.round-counter b')).toHaveText('2');
    const actual = await page.evaluate(() => JSON.parse(localStorage.getItem('colossus.practice.v1')!).state);
    expect(actual.units).toEqual(applyAction(shielded, end).units);
    expect(actual.units.every((u: GameState['units'][number]) => !u.shield)).toBe(true);
    await expect(page.locator('[data-health-for="king"] b')).toHaveText('2');
  });
}

for (const view of ['2d', '3d'] as const) {
  test(view + ' shows full incoming damage separately from lethal HP loss', async ({ page }) => {
    const g = editPractice(createGame({ mode: 'practice', boss: 'pulsar', difficulty: 'veteran', shadowPawns: false, bossCards: false }),
      { hand: ['formation'], focus: 4, units: [{ id: 'king', hp: 2 }] });
    const label = { ru: 'Удар', en: 'Strike' };
    g.intent.steps = [1, 2].map(() => ({ kind: 'area', damage: 5, label, cells: [4, 5] }));
    const ru = view === '2d';
    await resume(page, g, ru ? 'ru' : 'en', view);
    const damage = page.locator('[data-damage-for="e1"]');
    const selectKing = async () => {
      const { x, y } = (await projectedSquare(page, view, 'e1')).center;
      if (test.info().project.use.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    await checkNumbers(page, g);
    await expect(damage).toHaveText('10');
    await expect(damage).toHaveAttribute('title', /5 \+ 5 = 10.*−2 HP/);
    await mobileIntent(page, true);
    await expect(page.locator('.forecast-pieces .fatal')).toContainText(ru ? '10 урона · −2 HP' : '10 damage · −2 HP');
    await mobileIntent(page, false);
    await selectKing();
    const destination = page.locator('[data-damage-for="f1"]');
    await expect(destination).toHaveAttribute('data-hp-max', '2');
    await expect(destination).toHaveText('10');
    await activate(page.locator('.hand-cards [data-card="formation"]'));
    await selectKing();
    await expect(damage).toHaveText('7');
    await expect(damage).toHaveAttribute('title', /2 \+ 5 = 7.*−2 HP/);
    await activate(page.locator('.card-target-panel .primary-button'));
    await expect(damage).toHaveText('7');
    await activate(page.locator('.end-button'));
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('colossus.practice.v1')!).state.outcome?.reason)).toBe('king-dead');
  });
}
