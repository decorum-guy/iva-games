import { createGame } from '../../src/core';
import { activate, board, cell, expect, mobileIntent, move, openEnglish, response, test } from './helpers';

test('a warned knight can escape a shadow or be captured on the boss response', async ({ page }) => {
  await openEnglish(page);
  const options = { boss: 'regent', difficulty: 'knight', seed: 10 } as const;
  const run = { state: createGame(options), options, attemptId: 'shadow-knight-escape' };
  for (const escape of [true, false]) {
    await page.evaluate(run => localStorage.setItem('colossus.save.v1', JSON.stringify(run)), run);
    await page.evaluate(() => {
      const key = 'colossus.settings.v1';
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), reduced: false }));
    });
    await page.reload();
    await activate(page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true }));
    await expect(cell(page, 'h2')).toHaveAttribute('data-shadow-pawn', 'true');
    await expect(cell(page, 'g1')).toHaveAttribute('data-shadow-threat', 'true');
    await mobileIntent(page, true);
    await expect(page.getByTestId('shadow-intent')).toContainText('g1');
    await mobileIntent(page, false);
    if (escape) await move(page, 'g1', 'h3');
    await response(page);
    if (escape) {
      const flight = page.locator('[data-shadow-flight="h2-g1"]');
      await expect(flight).toBeVisible();
      await expect(flight.locator('.shadow-icon')).toHaveCSS('animation-name', 'shadow-evaporate');
      await expect(flight).toHaveCount(0);
    }
    await expect(page.locator('.round-counter > b')).toHaveText('2/24');
    await expect(board(page).locator('[data-shadow-pawn]')).toHaveCount(0);
    await expect(cell(page, 'g1')).not.toHaveAccessibleName(/Knight/);
    if (escape) await expect(cell(page, 'h3')).toHaveAccessibleName(/Knight/);
    await expect.poll(() => page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('colossus.save.v1')!);
      return save.state.units.find((unit: { id: string }) => unit.id === 'knight').hp > 0;
    })).toBe(escape);
  }
});
