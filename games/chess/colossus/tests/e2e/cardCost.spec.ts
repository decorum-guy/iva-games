import type { Locator } from '@playwright/test';
import { activate, beginHunt, expect, openEnglish, response, test } from './helpers';

async function expectCornerCost(card: Locator) {
  await expect(card.locator('.card-price')).toHaveText(/^\d+$/);
  const geometry = await card.evaluate(button => {
    const frame = button.getBoundingClientRect();
    const seal = button.querySelector('.card-price')!;
    const badge = seal.getBoundingClientRect();
    const x = badge.x + badge.width / 2;
    const y = badge.y + badge.height / 2;
    const digit = document.createRange();
    digit.selectNodeContents(seal);
    const ink = digit.getBoundingClientRect();
    const heading = document.createRange();
    heading.selectNodeContents(button.querySelector('.card-name')!);
    const coversTitle = Array.from(heading.getClientRects()).some(rect =>
      rect.left < badge.right && rect.right > badge.left && rect.top < badge.bottom && rect.bottom > badge.top);
    // Probe just inside the circular rim, including the half outside the button's box.
    const exposed = Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4;
      return seal.contains(document.elementFromPoint(
        x + Math.cos(angle) * (badge.width / 2 - 1), y + Math.sin(angle) * (badge.height / 2 - 1)));
    }).every(Boolean);
    return {
      badgeOffset: Math.max(Math.abs(x - frame.left), Math.abs(y - frame.top)),
      digitOffset: Math.max(Math.abs(ink.x + ink.width / 2 - frame.left), Math.abs(ink.y + ink.height / 2 - frame.top)),
      coversTitle, exposed,
    };
  });
  expect(geometry.badgeOffset).toBeLessThanOrEqual(2);
  expect(geometry.digitOffset).toBeLessThanOrEqual(3);
  expect(geometry.coversTitle).toBe(false);
  expect(geometry.exposed).toBe(true);
}

async function pressOuterHalf(card: Locator) {
  const badge = card.locator('.card-price');
  const size = (await badge.boundingBox())!;
  const position = { x: size.width * .25, y: size.height * .4 };
  if (test.info().project.use.hasTouch) await badge.tap({ position });
  else await badge.click({ position });
}

test('focus costs straddle visible card corners in the deck and at both ends of the hand', async ({ page }) => {
  await openEnglish(page);
  await activate(page.locator('.setup-more > summary'));
  await activate(page.locator('.deck-button'));
  const deck = page.locator('.collection-modal .card-collection .relic-card');
  for (const card of [deck.first(), deck.last()]) {
    await card.scrollIntoViewIfNeeded();
    await expectCornerCost(card);
  }
  const chosen = await deck.last().getAttribute('aria-pressed');
  await pressOuterHalf(deck.last());
  await expect(deck.last()).toHaveAttribute('aria-pressed', String(chosen !== 'true'));
  await pressOuterHalf(deck.last());
  await expect(deck.last()).toHaveAttribute('aria-pressed', chosen!);
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Close / Закрыть' }));

  await beginHunt(page);
  const tray = page.locator('.hand-cards');
  const hand = tray.locator('.relic-card');
  for (const size of [4, 5]) {
    await response(page);
    await expect(hand).toHaveCount(size);
  }
  const overflow = await tray.evaluate(element => element.scrollWidth - element.clientWidth);
  if (test.info().project.use.hasTouch) expect(overflow).toBeGreaterThan(0);
  if (overflow > 0) {
    await activate(page.getByRole('button', { name: 'Next cards' }));
    await expect.poll(() => tray.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    await activate(page.getByRole('button', { name: 'Previous cards' }));
    await expect.poll(() => tray.evaluate(element => element.scrollLeft)).toBeLessThan(2);
  }
  for (const [index, card] of [hand.first(), hand.last()].entries()) {
    await card.scrollIntoViewIfNeeded();
    if (index === 1 && overflow > 0) expect(await tray.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    await expectCornerCost(card);
    const name = await card.locator('.card-name').innerText();
    await pressOuterHalf(card);
    const description = page.locator('.card-target-panel');
    await expect(description.getByRole('heading')).toContainText(name);
    await expect(description.locator('p')).not.toBeEmpty();
    await activate(description.getByRole('button', { name: 'Cancel' }));
  }
});
