import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`training resource cards remain readable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/district-training');
    await expect(page.getByRole('heading', { name: 'Первый дом' })).toBeVisible();
    const cards = page.locator('.territory-hand .ta-resource-cards > span');
    await expect(cards).toHaveCount(5);
    const boxes = await cards.evaluateAll(elements => elements.map(element => {
      const r = element.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    }));
    for (let i = 0; i < boxes.length; i++) {
      expect(boxes[i].width).toBeGreaterThan(40);
      if (i) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
}

test('a rejected offer can be revised and news cannot intercept Show sector', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/district-training');
  const advance = page.locator('.territory-lesson .primary');
  for (let i = 0; i < 4; i++) {
    if (await advance.isDisabled()) await page.locator('[aria-label*="· Доступно сейчас"]').first().click();
    await advance.click();
  }
  await page.locator('.district-lesson-offers button').last().click();
  await expect(page.getByText(/Мира отказалась/)).toBeVisible();
  await page.getByRole('button', { name: /Предложить Мире 1 руду за 1/ }).click();
  await expect(page.getByText(/Мира согласна/)).toBeVisible();
  await advance.click();
  await page.locator('[aria-label*="· Доступно сейчас"]').first().click();
  await advance.click();
  await expect(advance).toHaveText(/Показать сектор/);
  await expect(page.locator('.territory-practice-news')).toBeVisible();
  expect(await advance.evaluate(button => {
    const r = button.getBoundingClientRect();
    return [.12, .5, .88].every(x => button.contains(document.elementFromPoint(r.x + x*r.width, r.y + .5*r.height)));
  })).toBe(true);
  await advance.click();
  await expect(page.locator('.territory-lesson')).toContainText('8 / 9');
});
