import { stoneOpening } from './helpers';
import { applyAction, createGame } from '../../src/core';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { activate, chooseMode, beginHunt, board, cell, expect, fitsViewport, menu, mobileIntent, openEnglish, test } from './helpers';

const huntSave = 'colossus.save.v1';
const practiceSave = 'colossus.practice.v1';
const storageValue = (page: Page, key: string) => page.evaluate(key => localStorage.getItem(key), key);

test('damaged hunt and practice saves can be downloaded and are archived before replacement', async ({ page }) => {
  await openEnglish(page);
  const damaged = { [huntSave]: '  {partial hunt save\n', [practiceSave]: JSON.stringify({ state: { revision: -20 }, options: {}, attemptId: 'bad-practice' }) };
  await page.evaluate(damaged => {
    for (const [key, raw] of Object.entries(damaged)) localStorage.setItem(key, raw);
  }, damaged);
  await page.reload();
  const notice = page.locator('.save-notice');
  const start = page.getByTestId('start-game');
  const continueGame = page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true });
  await expect(notice.getByRole('alert')).toContainText('This save could not be opened');
  await expect(continueGame).toHaveCount(0);
  const download = page.waitForEvent('download');
  await activate(notice.getByRole('button', { name: 'Download a copy' }));
  const recovered = await download;
  expect(JSON.parse(await readFile(await recovered.path(), 'utf8'))).toEqual({ slot: huntSave, copies: [damaged[huntSave]] });
  expect(await storageValue(page, huntSave)).toBe(damaged[huntSave]);

  for (const [name, key] of [['Practice', practiceSave], ['Hunt', huntSave]] as const) {
    await chooseMode(page, name);
    await expect(notice.getByRole('alert')).toContainText('This save could not be opened');
    await expect(continueGame).toHaveCount(0);
    await activate(start);
    await expect(board(page)).toBeVisible();
    await expect.poll(() => storageValue(page, key + '.recovery')).toBe(JSON.stringify([damaged[key]]));
    expect(JSON.parse((await storageValue(page, key))!).state.mode).toBe(name.toLowerCase());
    if (key === practiceSave) expect(await storageValue(page, huntSave)).toBe(damaged[huntSave]);
    await page.reload();
    await chooseMode(page, name);
    await expect(notice.getByRole('status')).toContainText('A copy of the damaged save');
    await activate(continueGame);
    await expect(board(page)).toBeVisible();
    await menu(page);
  }
});

test('rules show strike values in both languages and a targetless card needs only Apply', async ({ page }) => {
  await stoneOpening(page);
  await openEnglish(page);
  for (const language of ['en', 'ru'] as const) {
    const ru = language === 'ru';
    if (ru) await activate(page.locator('.language-switch'));
    await activate(page.getByRole('button', { name: ru ? 'Правила' : 'Rules', exact: true }));
    const dialog = page.getByRole('dialog');
    const table = dialog.getByRole('table', { name: ru ? 'Удары фигур' : 'Piece strikes' });
    await expect(table.locator('tbody tr')).toHaveCount(6);
    const rook = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: ru ? 'Ладья' : 'Rook' }) });
    const bishop = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: ru ? 'Слон' : 'Bishop' }) });
    await expect(rook).toContainText(ru ? '3 после снятия до 1 брони' : '3 after removing up to 1 armor');
    await expect(rook).toContainText(ru ? 'До края доски' : 'To the edge');
    await expect(bishop).toContainText(ru ? '2 при наличии брони, 3 без неё' : '2 while armored, 3 when exposed');
    await expect(bishop).toContainText(ru ? 'До 4 клеток' : 'Up to 4 squares');
    await expect(dialog).toContainText(ru ? 'если нужно, цель' : 'if needed, a target');
    await activate(dialog.getByRole('button', { name: 'Close / Закрыть', exact: true }));
  }
  await activate(page.locator('.language-switch'));
  await chooseMode(page, 'Practice');
  await beginHunt(page);
  const editPosition = page.getByRole('button', { name: 'Position editor', exact: true });
  await expect(editPosition).toBeInViewport({ ratio: 1 });
  await activate(editPosition);
  const editor = page.getByRole('dialog', { name: 'Position editor', exact: true });
  await activate(editor.getByRole('button', { name: 'Your hand', exact: true }));
  await editor.getByRole('combobox', { name: 'Add a card' }).selectOption('focus');
  await activate(editor.getByRole('button', { name: 'Apply changes', exact: true }));
  await mobileIntent(page, false);
  await activate(page.locator('.hand-cards [data-card="focus"]'));
  await expect(page.locator('.selection-hint')).toHaveText('Press Apply');
  const apply = page.locator('.card-target-panel').getByRole('button', { name: 'Apply', exact: true });
  await expect(apply).toBeEnabled();
  await activate(apply);
  await expect(page.locator('.focus-resource b')).toHaveText('5');
});

async function playOnFullBoard(page: Page) {
  const grid = board(page);
  const width = () => grid.evaluate(element => element.getBoundingClientRect().width);
  const viewport = page.viewportSize()!;
  const minWidth = viewport.width <= 320 ? 248 : viewport.height <= 680 ? 304 : 272;
  await expect.poll(width).toBeGreaterThanOrEqual(minWidth);
  const initial = await width();
  await activate(page.locator('.hand-cards [data-card="stone-skin"]'));
  await expect.poll(async () => Math.abs(await width() - initial)).toBeLessThanOrEqual(1);
  const king = cell(page, 'e1');
  await fitsViewport(page);
  const apply = page.locator('.card-target-panel').getByRole('button', { name: 'Apply', exact: true });
  await expect(apply).toBeInViewport({ ratio: 1 });
  await expect.poll(() => king.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })).toBe(true);
  await activate(king);
  await activate(page.locator('.card-target-panel').getByRole('button', { name: 'Apply', exact: true }));
  await expect(king).toHaveAccessibleName(/shield 2/i);
  await fitsViewport(page);
}

test('the battle keeps a usable board while choosing a card target at 130% text', async ({ page }, info) => {
  await stoneOpening(page);
  await openEnglish(page);
  await page.addStyleTag({ content: 'html { font-size: 130%; }' });
  await beginHunt(page);
  await playOnFullBoard(page);
  if (info.project.name === 'short-mobile-chromium') {
    for (const size of [{ width: 844, height: 390 }, { width: 320, height: 568 }]) {
      await menu(page);
      await page.setViewportSize(size);
      await beginHunt(page);
      await playOnFullBoard(page);
    }
  }
});

test('an announced Depth Breach fits at enlarged text and unused commands can be kept', async ({ page }) => {
  await openEnglish(page);
  const options = { boss: 'leviathan', difficulty: 'knight', bossCards: true, seed: 1 } as const;
  const state = applyAction(applyAction(createGame(options), { type: 'end' }), { type: 'end' });
  expect(state.intent.bossCard).toBe('leviathan_breach');
  await page.evaluate(run => localStorage.setItem('colossus.save.v1', JSON.stringify(run)), {
    state, options, attemptId: 'leviathan-early-round',
  });
  await page.reload();
  await activate(page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true }));
  await activate(page.locator('.language-switch'));
  await page.addStyleTag({ content: 'html { font-size: 130%; }' });
  await mobileIntent(page, true);
  const card = page.locator('.announced-card [data-card="leviathan_breach"]');
  await expect(card).toContainText('Прорыв глубин');
  await card.evaluate(element=>element.scrollIntoView({ block: 'center' }));
  await expect(card).toBeInViewport({ ratio: 1 });
  const wholeCard = await card.evaluate(element => {
    const frame = element.getBoundingClientRect();
    const viewport = element.closest('.intent-content')!.getBoundingClientRect();
    return frame.left >= viewport.left && frame.right <= viewport.right + 1 &&
      ['.card-name', '.card-rarity', '.card-description'].every(selector => {
        const node = element.querySelector(selector)!;
        const ink = document.createRange();
        ink.selectNodeContents(node);
        return [...ink.getClientRects()].every(rect => rect.left >= frame.left && rect.right <= frame.right + 1 &&
          rect.top >= frame.top && rect.bottom <= frame.bottom + 1);
      });
  });
  expect(wholeCard).toBe(true);
  await activate(card);
  await expect(page.getByRole('dialog').locator('.boss-card-catalog [data-card]')).toHaveCount(3);
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Close / Закрыть' }));
  await mobileIntent(page, false);
  await activate(page.locator('.end-button'));
  const early = page.getByRole('dialog', { name: 'Закончить раунд досрочно?' });
  await expect(early).toContainText('Неиспользованные команды · 3');
  await activate(early.getByRole('button', { name: 'Вернуться к фигурам' }));
  await expect(page.locator('.round-counter > b')).toHaveText('3');
  await expect(page.locator('.command-resource .full')).toHaveCount(3);

  await activate(cell(page, 'e1'));
  const guard = page.getByRole('button', { name: 'Оборона', exact: true });
  await expect(guard).toHaveAccessibleDescription(/поглотит 1 урон/);
  await activate(guard);
  await activate(cell(page, 'e1'));
  await expect(page.locator('.selection-hint')).toContainText('Фигура уже действовала');
  await expect(page.locator('.command-resource .full')).toHaveCount(2);
});
