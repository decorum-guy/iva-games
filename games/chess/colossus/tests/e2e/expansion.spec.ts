import { BOSSES } from '../../src/core';
import { activate, beginHunt, board, cell, commands, expect, fitsViewport, heardCue, installAudioProbe, menu, openEnglish, response, test } from './helpers';

const additions = ['leviathan', 'oracle', 'furnace'] as const;

test('all new hunts fit the entry, retain their saves and use distinct native audio signatures', async ({ page }) => {
  test.setTimeout(90_000);
  await installAudioProbe(page);
  await openEnglish(page);
  for (const id of additions) {
    const choice = page.locator('.boss-choices').getByRole('button', { name: BOSSES[id].name.en, exact: true });
    await choice.scrollIntoViewIfNeeded();
    const bounds = await choice.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(bounds!.width).toBeGreaterThan(70);
    await activate(choice);
    await beginHunt(page);
    await expect(board(page).locator(`[data-boss="${id}"].flat-boss-footprint`)).toBeVisible();
    await fitsViewport(page);
    await response(page);
    await expect(page.locator('.round-counter > b')).toHaveText('2/24');
    await heardCue(page, `${id}-signature`);
    await page.reload();
    await activate(page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true }));
    await expect(page.locator('.boss-heading h1')).toHaveText(BOSSES[id].name.en);
    await expect(page.locator('.round-counter > b')).toHaveText('2/24');
    await expect(commands(page)).toHaveCount(3);
    await menu(page);
  }
});

for (const id of additions) test(`${id} completes an unedited practice through the public worker and keeps its result`, async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Full worker-assisted runs complement the three-viewport entry/recovery test.');
  test.setTimeout(180_000);
  await openEnglish(page);
  await activate(page.locator('.boss-choices').getByRole('button', { name: BOSSES[id].name.en, exact: true }));
  await activate(page.locator('.setup-more summary'));
  await activate(page.locator('.mode-tabs').getByRole('button', { name: 'Practice', exact: true }));
  await beginHunt(page);
  let decisions = 0;
  for (; decisions < 120 && !await page.locator('.result-overlay').isVisible(); decisions++) {
    const discard = page.getByRole('dialog', { name: 'Discard', exact: true });
    if (await discard.isVisible()) { await activate(discard.locator('.relic-card').first()); continue; }
    const promotion = page.getByRole('dialog', { name: 'Pawn promotion', exact: true });
    if (await promotion.isVisible()) { await activate(promotion.getByRole('button', { name: 'Queen', exact: true })); continue; }
    const panel = page.locator('.hint-panel');
    await activate(panel.getByRole('button', { name: 'Hint', exact: true }));
    const apply = panel.getByRole('button', { name: 'Apply', exact: true });
    await expect(apply).toBeVisible({ timeout: 20_000 });
    await activate(apply);
  }
  expect(decisions).toBeLessThan(120);
  const result = page.locator('.result-overlay');
  await expect(result).toContainText('The boss has fallen');
  await expect(result).toContainText('Training');
  await expect(page.locator('.toast')).toHaveCount(0);
  const numbers = await result.locator('.result-numbers').innerText();
  await page.reload();
  // Reload opens setup in the saved mode; finished runs use the public history action.
  await expect(page.locator('.setup-screen')).toBeVisible();
  await activate(page.locator('.setup-screen').getByRole('button', { name: 'Last result', exact: true }));
  await expect(page.locator('.result-overlay')).toContainText('The boss has fallen');
  await expect(page.locator('.result-overlay .result-numbers')).toHaveText(numbers, { useInnerText: true });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('colossus.practice.v1') ?? 'null'));
  expect(stored.state).toMatchObject({ boss: { id }, phase: 'finished', outcome: { winner: 'army' } });
  expect(numbers).toContain('Round:');
});

test('Crimson Pulsar offers just two difficulties and declares a playable opening', async ({ page }) => {
  await openEnglish(page);
  await activate(page.locator('.boss-choices').getByRole('button', { name: 'Crimson Pulsar' }));
  const levels = page.locator('#colossus-difficulty');
  await expect(levels.locator('option')).toHaveText(['Veteran', 'Abyss']);
  await expect(levels).toHaveValue('veteran');
  await levels.selectOption('abyss');
  await beginHunt(page);
  await expect(board(page).locator('[data-boss="pulsar"].flat-boss-footprint')).toBeVisible();
  await expect(page.locator('.pulsar-phase')).toHaveText('Phase 1/4 · Sealed core');
  await response(page);
  await expect(page.locator('.round-counter b')).toContainText('2');
  await fitsViewport(page);
});

test('drafting twin knights changes the actual hunt, its preview and the resumed local save', async ({ page }) => {
  await openEnglish(page);
  await activate(page.locator('.boss-choices').getByRole('button', { name: 'Crimson Pulsar' }));
  await page.locator('#colossus-difficulty').selectOption('abyss');
  const draft = page.locator('.hunt-formation');
  if (await draft.getAttribute('open') === null) await activate(draft.locator('summary'));
  const deploy = draft.getByRole('group', { name: 'Starting squares' });
  await activate(deploy.getByRole('button', { name: 'Rook a1' }));
  await activate(deploy.getByRole('button', { name: 'Knight b1' }));
  await expect(draft.getByRole('status')).toContainText('L-shaped strikes');
  await activate(deploy.getByRole('button', { name: 'Pawn c2' }));
  await expect(page.getByTestId('start-game')).toBeDisabled();
  await activate(deploy.getByRole('button', { name: 'Pawn c2' }));
  await beginHunt(page);
  await expect(cell(page, 'b1')).toHaveAttribute('aria-label', /^b1, Knight/);
  await expect(cell(page, 'g1')).toHaveAttribute('aria-label', /^g1, Knight/);
  await response(page);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('colossus.save.v1')!).state);
  const current = await saved();
  expect(current.intent.name.en).toBe('Knightfall');
  expect(current.formation.sort()).toEqual(['king', 'knight', 'knight-b', 'pawn-e', 'queen']);
  await page.reload();
  await activate(page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true }));
  await expect(board(page)).toBeVisible();
  expect((await saved()).intent).toEqual(current.intent);
});
