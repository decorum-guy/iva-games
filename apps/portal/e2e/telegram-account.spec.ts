import { expect, test } from '@playwright/test';
import { encode } from 'jpeg-js';

test('registers through the Telegram code and opens the profile on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const guest = { auth: { email: false, telegram: true }, csrfToken: 'fixture' };
  const player = { playerId: 'self', email: '', emailVerified: false, telegramVerified: true, handle: 'iva_user', displayName: 'Iva' };
  let signedIn = false;
  await page.route('**/api/platform/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.split('/api/platform/v1')[1];
    const body = route.request().postDataJSON();
    if (path === '/auth/telegram/finish' && body.handle) {
      expect(body).toMatchObject({ attemptId: 'fixture', code: 'ABCDE234', handle: 'iva_user' });
      signedIn = true;
    }
    const replies: Record<string, unknown> = {
      '/session': { ...guest, user: signedIn ? player : null },
      '/games': { games: [] },
      '/rooms': { rooms: [] },
      '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] },
      '/invitations': { invitations: [] },
      '/telegram': { available: false, linked: false },
      '/auth/telegram/start': { attemptId: 'fixture', deepLink: 'https://t.me/iva_fixture_bot?start=fixture', delivery: 'open_bot' },
      '/auth/telegram/finish': signedIn ? { user: player } : { profileRequired: true },
    };
    await route.fulfill({ json: replies[path] ?? {} });
  });
  await page.goto('/login');
  await expect(page.getByLabel('Почта', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Продолжить через Telegram' }).click();
  await expect(page.getByRole('link', { name: 'Открыть бота' })).toHaveAttribute('href', 'https://t.me/iva_fixture_bot?start=fixture');
  await page.getByLabel('Код из Telegram').fill('ABCDE234');
  await page.getByRole('button', { name: 'Подтвердить код' }).click();
  await page.getByLabel('Имя пользователя').fill('iva_user');
  await page.getByLabel('Как вас называть').fill('Iva');
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await page.locator('.library-account-menu summary').click();
  await page.getByRole('link', { name: 'Мой профиль' }).click();
  await expect(page.getByRole('heading', { name: 'Iva', exact: true })).toBeVisible();
  await expect(page.getByText('Подтверждён', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Аватар: Конь' }).click();
  await expect(page.locator('.profile-identity .avatar')).toHaveText('♞');
  expect((await page.locator('.profile-identity .avatar-piece').boundingBox())!.height).toBeGreaterThan(40);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('shows the Telegram link when repeat delivery fails', async ({ page }) => {
  const start = 'https://t.me/iva_fixture_bot?start=fixture';
  let attempts = 0;
  await page.route('**/api/platform/v1/**', async route => {
    const endpoint = new URL(route.request().url()).pathname;
    if (endpoint.endsWith('/session')) {
      await route.fulfill({ json: { user: null, csrfToken: 'fixture', auth: { email: false, telegram: true } } });
    } else if (endpoint.endsWith('/auth/telegram/start')) {
      expect(route.request().postDataJSON().otherAccount).toBe(false);
      await route.fulfill({ json: { attemptId: 'fixture', deepLink: start, delivery: attempts++ ? 'failed' : 'sent' } });
    } else if (endpoint.endsWith('/games')) {
      await route.fulfill({ json: { games: [] } });
    } else await route.fulfill({ json: {} });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Продолжить через Telegram' }).click();
  await expect(page.getByText('Код отправлен в Telegram.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Открыть бота' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Отправить код ещё раз' }).click();
  await expect(page.getByText('Не удалось отправить код.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Открыть бота' })).toHaveAttribute('href', start);
});

test('redeems the Telegram button from a fresh page and clears its proof from the address', async ({ page }) => {
  const token = '99999999-1111-4111-8111-999999999999.' + 'x'.repeat(43);
  const player = { playerId: 'returner', email: '', emailVerified: false, telegramVerified: true, handle: 'returner', displayName: 'Player' };
  let signedIn = false;
  let redemptions = 0;
  await page.route('**/api/platform/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.split('/api/platform/v1')[1];
    if (path === '/auth/telegram/return') {
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toEqual({ token });
      expect(page.url()).not.toContain('#telegram=');
      signedIn = true;
      redemptions++;
    }
    const replies: Record<string, unknown> = {
      '/session': { user: signedIn ? player : null, csrfToken: 'fixture', auth: { email: false, telegram: true } },
      '/games': { games: [] },
      '/rooms': { rooms: [] },
      '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] },
      '/invitations': { invitations: [] },
      '/telegram': { available: false, linked: false },
      '/auth/telegram/return': { user: player },
    };
    await route.fulfill({ json: replies[path] ?? {} });
  });
  await page.goto('/login#telegram=' + token);
  await expect(page).toHaveURL(url => url.pathname === '/' && url.hash === '');
  await expect(page.locator('.library-account-menu summary')).toBeVisible();
  await expect(page.getByLabel('Код из Telegram')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.library-account-menu summary')).toBeVisible();
  expect(redemptions).toBe(1);
});

test('handles a return in the already-open login tab and keeps code sign-in after the link expires', async ({ page }) => {
  await page.route('**/api/platform/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.split('/api/platform/v1')[1];
    if (path === '/auth/telegram/return') {
      await route.fulfill({ status: 400, json: { error: { code: 'TELEGRAM_RETURN_EXPIRED' } } });
      return;
    }
    const replies: Record<string, unknown> = {
      '/session': { user: null, csrfToken: 'fixture', auth: { email: false, telegram: true } },
      '/games': { games: [] },
    };
    await route.fulfill({ json: replies[path] ?? {} });
  });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Продолжить через Telegram' })).toBeVisible();
  await page.evaluate(() => { location.hash = 'telegram=expired'; });
  await expect(page.getByText('Ссылка истекла или уже использована.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Войти по коду' }).click();
  await expect(page.getByRole('button', { name: 'Продолжить через Telegram' })).toBeVisible();
  await expect(page).toHaveURL(url => url.pathname === '/login' && url.hash === '');
});

test('chooses a character and uploads, previews and saves a profile photo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let player: Record<string, unknown> = { playerId: '99999999-1111-4111-8111-999999999999', email: '', emailVerified: false,
    telegramVerified: true, handle: 'iva_user', displayName: 'Iva', avatar: 'queen' };
  let uploaded = '';
  const pixels = Buffer.alloc(96 * 64 * 4);
  for (let i = 0; i < pixels.length; i += 4) { pixels[i] = 200; pixels[i + 1] = 90; pixels[i + 2] = 45; pixels[i + 3] = 255; }
  const image = encode({ data: pixels, width: 96, height: 64 }, 80).data;
  await page.route('**/api/platform/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.split('/api/platform/v1')[1];
    if (path.startsWith('/avatars/')) { await route.fulfill({ status: 200, contentType: 'image/jpeg', body: image }); return; }
    if (path === '/profile') {
      const body = route.request().postDataJSON();
      expect(body.avatar).toBe('photo');
      expect(body.avatarPhoto).toMatch(/^data:image\/jpeg;base64,/);
      uploaded = body.avatarPhoto;
      player = { ...player, avatar: 'photo', avatarVersion: 'new-version' };
    }
    const replies: Record<string, unknown> = {
      '/session': { user: player, auth: { email: false, telegram: true }, csrfToken: 'fixture' },
      '/games': { games: [] }, '/rooms': { rooms: [] },
      '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] },
      '/invitations': { invitations: [] }, '/telegram': { available: false, linked: false },
      '/profile': { user: player },
    };
    await route.fulfill({ json: replies[path] ?? {} });
  });
  await page.goto('/#/profile');
  await page.getByRole('button', { name: 'Аватар: Лис' }).click();
  await expect(page.locator('.profile-identity .avatar-art')).toBeVisible();
  await page.getByLabel('Загрузить фото').setInputFiles({ name: 'profile.jpg', mimeType: 'image/jpeg', buffer: image });
  await expect(page.getByText('Кадрирование', { exact: true })).toBeVisible();
  const crop = page.getByRole('group', { name: /Положение фото/ });
  await page.getByLabel('Масштаб').fill('2');
  const beforeMove = await crop.locator('img').getAttribute('style');
  await crop.focus();
  await page.keyboard.press('ArrowRight');
  expect(await crop.locator('img').getAttribute('style')).not.toBe(beforeMove);
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.locator('.profile-identity img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await expect.poll(() => uploaded.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('.profile-identity img')).toHaveAttribute('src', /\/api\/platform\/v1\/avatars\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
