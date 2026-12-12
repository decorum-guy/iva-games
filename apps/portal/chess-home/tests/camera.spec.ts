import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce', deviceScaleFactor: 1 });

test('chess remembers both camera controls across new games, reloads and variants', async ({ page, isMobile }) => {
  test.slow();
  if (!isMobile) await page.setViewportSize({ width: 960, height: 540 });
  const angle = page.getByRole('combobox', { name: 'Ракурс доски' });
  const height = page.getByRole('combobox', { name: 'Высота камеры' });
  const view = async (side: string, level: string) => {
    await expect(angle).toHaveValue(side);
    await expect(height).toHaveValue(level);
  };

  await page.goto('/echo/');
  await view('right', 'medium');
  await angle.selectOption('far-right');
  await height.selectOption('low');
  await page.getByRole('button', { name: 'С другом' }).click();
  await page.getByRole('button', { name: 'На одном устройстве' }).click();
  await view('far-right', 'low');
  await page.reload();
  await view('far-right', 'low');

  await page.goto('/diplomat/');
  await view('far-right', 'low');
  await height.selectOption('high');
  await page.getByRole('button', { name: 'С другом' }).click();
  await page.getByRole('button', { name: 'На одном устройстве' }).click();
  await view('far-right', 'high');
  await angle.selectOption('front');
  await page.goto('/echo/');
  await view('front', 'high');
});
