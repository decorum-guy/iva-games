import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function catalogue(page: Page) {
  await page.route('**/api/platform/v1/**', route => route.fulfill({ json:
    route.request().url().endsWith('/session') ? { user: null, csrfToken: 'recovery-test' } : { games: [] },
  }));
}

for (const language of ['ru', 'en'] as const) {
  test(`a missing lazy module offers ${language} recovery and reload preserves the route and storage`, async ({ page }) => {
    await page.setViewportSize(language === 'en' ? { width: 320, height: 640 } : { width: 1280, height: 800 });
    await page.addInitScript(lang => {
      localStorage.setItem('iva.portal.language', lang);
    }, language);
    await catalogue(page);
    const module = '**/src/App.tsx';
    await page.route(module, route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
    await page.goto('/games');
    await expect(page.getByRole('heading', { name: language === 'en' ? 'This page could not open' : 'Не удалось открыть страницу' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Seed once: an init script would silently recreate a deleted save on reload.
    await page.evaluate(() => localStorage.setItem('recovery-existing-save', 'keep-this-save'));
    await page.unroute(module);
    await page.getByRole('button', { name: language === 'en' ? 'Refresh page' : 'Обновить страницу' }).click();
    await expect(page.getByRole('heading', { name: language === 'en' ? 'Other games' : 'Другие игры', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/games$/);
    expect(await page.evaluate(() => localStorage.getItem('recovery-existing-save'))).toBe('keep-this-save');
  });
}

test('a render exception gives a usable catalogue link without displaying error details', async ({ page }) => {
  await catalogue(page);
  const module = '**/src/App.tsx';
  await page.route(module, route => route.fulfill({
    contentType: 'text/javascript',
    body: 'export default function BrokenPage() { throw new Error("private-fixture-detail"); }',
  }));
  await page.goto('/rooms/unchanged-room');
  await expect(page.getByRole('heading', { name: 'Не удалось открыть страницу' })).toBeVisible();
  await expect(page.getByText('private-fixture-detail')).toHaveCount(0);
  await page.unroute(module);
  await page.getByRole('link', { name: 'К выбору игр' }).click();
  await expect(page.getByRole('heading', { name: 'Другие игры', exact: true })).toBeVisible();
});

test('a Vite preload failure offers recovery without automatically leaving the current page', async ({ page }) => {
  await catalogue(page);
  await page.goto('/games');
  await expect(page.getByRole('heading', { name: 'Другие игры', exact: true })).toBeVisible();
  const prevented = await page.evaluate(() => {
    const event = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await expect(page.getByRole('heading', { name: 'Не удалось открыть страницу' })).toBeVisible();
  await expect(page).toHaveURL(/\/games$/);
  await page.getByRole('button', { name: 'Обновить страницу' }).click();
  await expect(page.getByRole('heading', { name: 'Другие игры', exact: true })).toBeVisible();
});
