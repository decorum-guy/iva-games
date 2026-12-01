import { BOSSES, HUNT_BOSSES, bossMaxHealth, builderBudget, builderPressure } from '../../src/core';
import { activate, board, cell, expect, menu, mobileIntent, openEnglish, test } from './helpers';

test('build, reposition, refund and resume a custom army without replacing a hunt', async ({ page }) => {
  await openEnglish(page);
  await activate(page.getByTestId('start-game'));
  await expect(board(page)).toBeVisible();
  await menu(page);
  const original = await page.evaluate(() => localStorage.getItem('colossus.save.v1'));
  await activate(page.getByTestId('mode-builder'));
  await page.locator('#colossus-difficulty').selectOption('abyss');
  const budget = builderBudget('regent', 'abyss');
  await expect(page.locator('.boss-vitals')).toContainText(bossMaxHealth('regent', 'abyss', true) + ' HP');
  await expect(page.locator('.boss-vitals')).toContainText('+' + builderPressure('regent','abyss').extraDamage + ' damage');
  await activate(page.getByTestId('start-game'));
  await expect(page.getByTestId('builder-balance')).toHaveText(budget + ' / ' + budget);
  await activate(page.getByRole('dialog', { name: 'Deployment' }).getByRole('button', { name: 'Close / Закрыть' }));
  for (const id of HUNT_BOSSES) {
    await activate(page.locator('.boss-choices').getByRole('button', { name: BOSSES[id].name.en, exact: true }));
    await expect(page.locator('#colossus-difficulty option')).toHaveCount(id === 'pulsar' ? 2 : 4);
  }
  await activate(page.getByTestId('start-game'));
  const dialog = page.getByRole('dialog', { name: 'Deployment' });
  const tile = (square: string) => dialog.locator('[data-square="' + square + '"]');
  const funds = dialog.getByTestId('builder-balance');
  const initialFunds = await funds.innerText();
  await expect(dialog.getByRole('button', { name: 'Done', exact: true })).toBeEnabled();
  await activate(tile('e1'));
  await expect(tile('a7')).toHaveAttribute('aria-disabled', 'true');
  await tile('a7').click({ force: true });
  await expect(tile('e1')).toHaveAttribute('aria-label', 'e1, King');
  await activate(tile('a3'));
  await expect(tile('a3')).toHaveAttribute('aria-label', 'a3, King');
  await activate(dialog.locator('[data-buy="P"]'));
  await activate(tile('e2'));
  await expect(funds).not.toHaveText(initialFunds);
  await activate(tile('e2'));
  await activate(dialog.getByRole('button', { name: 'Remove and refund' }));
  await expect(funds).toHaveText(initialFunds);
  await activate(dialog.locator('[data-buy="N"]'));
  await activate(tile('b3'));
  await activate(dialog.locator('[data-buy="N"]'));
  await activate(tile('c3'));
  await expect(dialog.locator('[data-buy="N"]')).toBeDisabled();
  await activate(dialog.getByRole('button', { name: 'Done', exact: true }));
  await activate(page.getByTestId('start-game'));
  await expect(board(page)).toBeVisible();
  await expect(page.locator('.mode-caption')).toContainText('Army builder');
  await expect(cell(page, 'b3')).toHaveAttribute('aria-label', /^b3, Knight/);
  await expect(cell(page, 'a3')).toHaveAttribute('aria-label', /^a3, King/);
  await page.reload();
  await activate(page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true }));
  await expect(cell(page, 'c3')).toHaveAttribute('aria-label', /^c3, Knight/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('colossus.builder.v1')!).state.mode)).toBe('builder');
  expect(await page.evaluate(() => localStorage.getItem('colossus.save.v1'))).toBe(original);
  await mobileIntent(page, true);
  page.once('dialog', async confirmation => confirmation.accept());
  await activate(page.getByRole('button', { name: 'Resign', exact: true }));
  await expect(page.locator('.result-category')).toContainText('Army builder');
  await page.reload();
  await activate(page.getByRole('button', { name: 'Settings', exact: true }));
  await activate(page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Records', exact: true }));
  await expect(page.locator('.records-list article').last()).toContainText('Army builder');
});

test('two commanders deploy a purchased piece before opening a builder room', async ({ page }) => {
  await openEnglish(page);
  await activate(page.getByTestId('mode-friend'));
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Online', exact: true }));
  const advanced = page.locator('.setup-more');
  if (await advanced.getAttribute('open') === null) await activate(advanced.locator('summary'));
  await advanced.locator('.coop-choice select').selectOption('builder');
  await activate(page.getByTestId('start-game'));
  const dialog = page.getByRole('dialog', { name: 'Deployment', exact: true });
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled();
  await expect(dialog).toContainText('Buy at least one piece for the second commander');
  await activate(dialog.locator('[data-buy="P"]'));
  const funds = await dialog.getByTestId('builder-balance').innerText();
  await dialog.locator('[data-square="b6"]').click({ force: true });
  await expect(dialog.getByTestId('builder-balance')).toHaveText(funds);
  await activate(dialog.locator('[data-square="c2"]'));
  await activate(dialog.getByRole('button', { name: 'Done' }));
  await activate(page.getByRole('button', { name: 'Create room', exact: true }));
  const invite = page.getByRole('dialog', { name: 'Invitation', exact: true });
  await expect(invite).toBeVisible();
  expect(new URL(await invite.getByRole('textbox').inputValue()).searchParams.has('invite')).toBe(true);
  await activate(invite.getByRole('button', { name: 'Close / Закрыть' }));
  await expect(cell(page, 'c2')).toHaveAttribute('aria-label', /^c2, Pawn/);
  await expect(page.locator('.mode-caption')).toContainText('Army builder · Online');
  expect(await page.evaluate(() => localStorage.getItem('colossus.builder.v1'))).toBeNull();
});

test('deployment keeps the board, purchases, refund and confirmation in the same viewport', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'One real touch flow covers resize and rotation.');
  await openEnglish(page);
  await activate(page.getByTestId('mode-builder'));
  await activate(page.getByTestId('start-game'));
  const dialog = page.getByRole('dialog', { name: 'Deployment', exact: true });
  await activate(dialog.locator('[data-buy="N"]'));
  await activate(dialog.locator('[data-square="f3"]'));
  await activate(dialog.locator('[data-square="f3"]'));
  for (const [width, height] of [[320,568], [390,600], [390,844], [844,390], [1366,768]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => dialog.evaluate(element => {
      const layout = element.querySelector('.builder-layout')!;
      if (layout.scrollHeight > layout.clientHeight + 1 || document.documentElement.scrollHeight > innerHeight + 1) return false;
      return [...element.querySelectorAll('.builder-board, .builder-shop button, .builder-action button, .builder-apply .primary-button')].every(control => {
        const box = control.getBoundingClientRect();
        return box.width > 0 && box.top >= 0 && box.bottom <= innerHeight + 1 && control.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
    }), { message: `Reach all deployment actions at ${width}×${height}` }).toBe(true);
  }
  await activate(dialog.getByRole('button', { name: 'Remove and refund' }));
  await activate(dialog.getByRole('button', { name: 'Done', exact: true }));
  await expect(dialog).toHaveCount(0);
});
