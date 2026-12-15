import { expect, test } from '@playwright/test';
import { chessGames } from '@iva-games/game-registry';
import type { Page } from '@playwright/test';

const player = { playerId: 'self', handle: 'player', displayName: 'Player', email: 'player@example.test', emailVerified: true };
const games = [
  { gameId: 'remorse', collectionId: 'chess', title: 'Remorse', minPlayers: 2, maxPlayers: 2, supportsBots: false, rulesVersion: 'pending', contentVersion: 'pending', status: 'unavailable' },
  { gameId: 'overdrive', collectionId: 'chess', title: 'Форсаж', minPlayers: 2, maxPlayers: 2, supportsBots: false, rulesVersion: 'pending', contentVersion: 'pending', status: 'unavailable' },
  { gameId: 'colossus', collectionId: 'chess', title: 'Колосс', minPlayers: 1, maxPlayers: 2, supportsBots: false, rulesVersion: 'pending', contentVersion: 'pending', status: 'unavailable' },
  { gameId: 'district', collectionId: 'other', title: 'Район', minPlayers: 2, maxPlayers: 4, supportsBots: true, rulesVersion: 'district@0.4', contentVersion: 'district-territorial@1', status: 'available' },
  { gameId: 'harbor', collectionId: 'other', title: 'Гавань', minPlayers: 3, maxPlayers: 6, supportsBots: false, rulesVersion: 'pending', contentVersion: 'pending', status: 'planned' },
];

// Only the transport is controlled. Exercise real rendering, routing and forms;
// these fixtures send no email and do not create real user accounts.
async function mockPortal(page: Page, initialUser: typeof player | null = null, catalogue = games) {
  let user = initialUser;
  const requests: { path: string; body: unknown }[] = [];
  await page.route('**/api/platform/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/platform/v1', '');
    const body = route.request().postDataJSON() as unknown;
    requests.push({ path, body });
    if (path === '/auth/login') user = player;
    if (path === '/auth/reset-password') user = null;
    const responses: Record<string, unknown> = {
      '/session': { user, csrfToken: 'test' }, '/games': { games: catalogue },
      '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] },
      '/rooms': { rooms: [] }, '/invitations': { invitations: [] },
      '/telegram': { available: false, linked: false, reason: 'not_configured' },
      '/invitations/test-invite': { invitation: {
        invitationId: 'test-invite', roomId: 'private-room', roomTitle: 'Our table', gameId: 'platform-lab',
        inviter: { playerId: 'friend', handle: 'friend', displayName: 'Friend' }, invitee: player,
        status: 'pending', displayStatus: 'pending', expiresAt: Date.now() + 60_000,
        reservationExpiresAt: null, reason: null, url: '/invite/test-invite',
      } },
    };
    await route.fulfill({ json: responses[path] ?? {} });
  });
  return requests;
}

test('Other games opens on six picks while full shelves preserve listings and hidden games stay out', async ({ page }) => {
  const picks = ['district','tidebreak','walking-crowns','monster-view','bubble-loot','valet'];
  const hidden = ['grand-hotel','hungry-house','fine-print','on-air'];
  const extra = ['carry-on','shift','tyaga','forpost','test-bench'];
  const entries = [...picks.slice(1), ...extra, ...hidden].map(gameId => ({ ...games[3], gameId, title: gameId }));
  await mockPortal(page, null, [...games, ...entries]);
  await page.setViewportSize({ width: 360, height: 686 });
  await page.goto('/games');
  const menu = page.locator('.library-shelves');
  const cards = page.locator('article.library-game');
  await expect(menu.getByRole('button', { name: 'Выбор Iva' })).toHaveAttribute('aria-pressed', 'true');
  await expect(cards).toHaveCount(picks.length);
  await expect(cards.locator('.tag')).toHaveCount(0);
  for (const [i, id] of picks.entries()) await expect(cards.nth(i)).toHaveClass(new RegExp('game-' + id + '( |$)'));
  await menu.getByRole('button', { name: 'Все', exact: true }).press('Enter');
  await expect(cards).toHaveCount(picks.length + extra.length + 1);
  await expect(page.locator('.game-harbor')).toBeVisible();
  await expect(page.locator('.game-harbor .tag')).toHaveText('Скоро здесь');
  for (const id of hidden) await expect(page.locator('.game-' + id)).toHaveCount(0);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(menu.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed','true');
  await menu.getByRole('button', { name: 'Team play' }).click();
  await expect(page.locator('.game-forpost')).toBeVisible();
  await menu.getByRole('button', { name: 'Iva picks' }).click();
  await expect(cards).toHaveCount(picks.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('TIDEBREAK offers solo play and a separate online room', async ({ page }) => {
  const race = { ...games[0], gameId: 'tidebreak', collectionId: 'other', title: 'TIDEBREAK', minPlayers: 2, maxPlayers: 6, status: 'available' as const };
  await mockPortal(page, null, [...games, race]);
  await page.goto('/games');
  const card = page.locator('.library-game.game-tidebreak');
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('link', { name: 'Играть' })).toHaveAttribute('href', '/tidebreak');
  await expect(card.getByRole('button', { name: 'Собрать друзей' })).toBeVisible();
  const photo = card.locator('.library-game-cover img');
  await photo.scrollIntoViewIfNeeded();
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThanOrEqual(480);
});

test('Bubble Salvage has a team card and separate practice and invitation paths', async ({page}) => {
  const game = { ...games[3], gameId: 'bubble-loot', title: 'Всплывёт — продадим!',
    rulesVersion: 'bubble-loot@1', contentVersion: 'bubble-loot-content@1' };
  const requests = await mockPortal(page, null, [...games, game]);
  await page.goto('/games');
  await page.getByRole('button', {name:'Все',exact:true}).click();
  const card = page.locator('article.game-bubble-loot');
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('link', {name:'Играть'})).toHaveAttribute('href','/games/bubble-loot');
  await expect(card.getByRole('button', {name:'Собрать друзей'})).toBeVisible();
  await expect(card.getByText('Боты')).toBeVisible();
  const cover = card.locator('img');
  await cover.scrollIntoViewIfNeeded();
  await expect.poll(() => cover.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(1200);
  expect(requests.some(r => r.path === '/rooms' && r.body)).toBe(false);
});

test('Proof guest launch retains a campaign while the player practises and reloads', async ({ page }) => {
  const proof = { gameId: 'proof', collectionId: 'other', title: 'Пробный оттиск', minPlayers: 1, maxPlayers: 1, supportsBots: false, rulesVersion: 'pending', contentVersion: 'pending', status: 'unavailable' };
  const requests = await mockPortal(page, null, [...games, proof]);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('/games');
  await page.locator('article').filter({ hasText: proof.title }).getByRole('link', { name: 'Играть' }).click();
  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByRole('button', { name: 'Посмотреть листок' }).click();
  await page.getByRole('button', { name: 'Вставить оттиск в раму' }).click();
  await page.getByRole('button', { name: /^A4 · Отпечаток Ады/ }).click();
  await expect(page.getByRole('button', { name: /^A4 · Рута/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Обучение' }).click();
  await expect(page.getByRole('button', { name: /^A1 · Рута/ })).toBeVisible();
  await page.getByRole('button', { name: 'Меню' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByRole('button', { name: /^A4 · Рута/ })).toBeVisible();
  await page.getByRole('button', { name: /^C4 · Клякса/ }).click();
  await expect(page.getByRole('button', { name: /^C4 · Рута/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Меню' })).toBeEnabled();
  await page.getByRole('button', { name: /^E4 · Пресс/ }).click();
  await expect(page.getByRole('heading', { name: 'Ада здесь' })).toBeVisible();
  await page.getByRole('button', { name: 'Следующая форма' }).click();
  await page.getByRole('button', { name: 'Развернуть карту' }).click();
  await page.getByRole('button', { name: /^Мостик/ }).click();
  await page.getByRole('button', { name: /^E1 · можно пойти/ }).click();
  // Select the next operator while the rook is still resolving its move.
  await page.getByRole('button', { name: 'Лев', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Лев', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^C2 · можно пойти/ }).click();
  await expect(page.getByRole('button', { name: /^C2 · Лев/ })).toBeVisible();
  expect(requests.some(r => r.path === '/auth/login' || r.path.startsWith('/rooms/'))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('guests can browse two distinct collections with direct links, reload and history', async ({ page }) => {
  const requests = await mockPortal(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Во что сыграем?' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Разделы игр' }).getByRole('link', { name: 'Шахматы', exact: true }).click();
  await expect(page).toHaveURL(/\/chess$/);
  await expect(page.getByRole('article')).toHaveCount(chessGames.length);
  await expect(page.getByRole('heading', { name: 'Форсаж', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Район', exact: true })).toHaveCount(0);
  await expect(page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Remorse', exact: true }) }).getByRole('link', { name: 'Играть', exact: true }))
    .toHaveAttribute('href', 'http://127.0.0.1:4173/remorse/');
  await expect(page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Колосс', exact: true }) }).getByRole('link', { name: 'Играть', exact: true }))
    .toHaveAttribute('href', 'http://127.0.0.1:5195/');
  await page.getByRole('navigation', { name: 'Разделы игр' }).getByRole('link', { name: 'Другие игры', exact: true }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Форсаж', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Колосс', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Об игре', exact: true })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Пробный стол', exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Шахматы', exact: true })).toBeVisible();
  await page.goForward();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Другие игры', exact: true })).toBeVisible();
  expect(requests.some(request => ['/friends', '/rooms', '/invitations'].includes(request.path))).toBe(false);
});

test('the other games collection links to both realtime clients', async ({ page }) => {
  const realtime = ['forpost', 'tyaga'].map(gameId => ({
    ...games[3], gameId, title: gameId, maxPlayers: 6,
  }));
  await mockPortal(page, null, [...games, ...realtime]);
  await page.goto('/games');
  for (const [gameId, title] of [['forpost', 'Форпост'], ['tyaga', 'Тяга']]) {
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await expect(card.getByRole('link', { name: 'Играть', exact: true })).toHaveAttribute('href', '/play/' + gameId + '/');
  }
  await page.goto('/chess');
  await expect(page.getByRole('article')).toHaveCount(chessGames.length);
});

test('collections remain readable on a narrow screen in Russian and English', async ({ page }) => {
  await mockPortal(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/#/chess');
  await expect(page.getByRole('heading', { name: 'Шахматы', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Chess', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Colossus', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Other games', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'District', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Practice table', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Iva Games', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'What shall we play?' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a guest sees sign-in only when entering account rooms, then resumes there', async ({ page }) => {
  await mockPortal(page);
  await page.goto('/games');
  await page.getByRole('button', { name: 'Войти и играть', exact: true }).click();
  await expect(page).toHaveURL(/\/rooms$/);
  await expect(page.getByRole('heading', { name: 'Войти в Iva Games' })).toBeVisible();
  await page.getByLabel('Почта', { exact: true }).fill('player@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('a long testing password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Мои комнаты', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Создать комнату', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('public chess stays available before email verification and old invitations survive login', async ({ page }) => {
  await mockPortal(page, { ...player, emailVerified: false });
  await page.goto('/chess');
  await expect(page.getByRole('heading', { name: 'Форсаж', exact: true })).toBeVisible();
  await expect(page.getByText('Продолжим после подтверждения')).toHaveCount(0);
  await expect(page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Колосс', exact: true }) }).getByRole('link', { name: 'Играть', exact: true }))
    .toHaveAttribute('href', 'http://127.0.0.1:5195/');
  await page.unroute('**/api/platform/v1/**');
  await mockPortal(page);
  await page.goto('/#/invite/test-invite');
  await page.getByLabel('Почта', { exact: true }).fill('player@example.test');
  await page.getByLabel('Пароль', { exact: true }).fill('a long testing password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/#\/invite\/test-invite$/);
  await expect(page.getByRole('heading', { name: 'Приглашения', exact: true })).toBeVisible();
  await expect(page.getByText('Our table', { exact: true })).toBeVisible();
});

test('verification and recovery links still reach their forms outside the public catalogue', async ({ page }) => {
  const requests = await mockPortal(page);
  await page.goto('/verify?token=discarded-fixture');
  await expect(page.getByRole('heading', { name: 'Подтвердите почту', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Iva Games', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Во что сыграем?' })).toBeVisible();
  expect(requests.some(request => request.path === '/auth/verify')).toBe(false);
  await page.goto('/verify?token=verification-fixture');
  await expect(page).toHaveURL(/\/verify$/);
  await page.getByRole('button', { name: 'Подтвердить почту', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Войти в Iva Games' })).toBeVisible();
  expect(requests.find(request => request.path === '/auth/verify')?.body).toEqual({ token: 'verification-fixture' });
  await page.goto('/reset?token=recovery-fixture');
  await expect(page.getByRole('heading', { name: 'Новый пароль', exact: true })).toBeVisible();
  await page.getByLabel('Пароль', { exact: true }).fill('a long replacement password');
  await page.getByRole('button', { name: 'Сохранить пароль', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Войти в Iva Games' })).toBeVisible();
  expect(requests.find(request => request.path === '/auth/reset-password')?.body).toEqual({ token: 'recovery-fixture', password: 'a long replacement password' });
});

test('keyboard collection navigation focuses the new heading and keeps the selected link', async ({ page }) => {
  await mockPortal(page);
  await page.goto('/');
  const cover = page.getByRole('link', { name: 'Другие игры Стратегии и игры для компании' });
  await cover.focus();
  await page.keyboard.press('Enter');
  const heading = page.getByRole('heading', { name: 'Другие игры', exact: true });
  await expect(heading).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'Разделы игр' }).getByRole('link', { name: 'Другие игры' }))
    .toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Во что сыграем?' })).toBeFocused();
});

test('catalogue reports loading and a failed connection, then recovers in place', async ({ page }) => {
  await mockPortal(page);
  let failSession!: () => void;
  const failureSignal = new Promise<void>(resolve => { failSession = resolve; });
  await page.route('**/api/platform/v1/session', async route => {
    await failureSignal;
    await route.abort();
  }, { times: 1 });
  await page.goto('/games');
  await expect(page.getByRole('status')).toContainText('Загружаем игры');
  await expect(page.getByRole('article')).toHaveCount(0);
  failSession();
  await expect(page.getByRole('status')).toContainText('Нет связи');
  await expect(page.getByText('Игры скоро появятся')).toHaveCount(0);
  await page.getByRole('button', { name: 'Обновить', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByText('Нет связи', { exact: false })).toHaveCount(0);
});

test('reduced motion disables cover movement without moving the collection link', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockPortal(page);
  await page.goto('/');
  const cover = page.getByRole('link', { name: 'Шахматы Классика и новые варианты' });
  const image = cover.locator('img');
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const position = await cover.boundingBox();
  await cover.hover();
  await expect(image).toHaveCSS('transform', 'none');
  await expect(image).toHaveCSS('transition-duration', '0s');
  expect(await cover.boundingBox()).toEqual(position);
});

test('a signed-in player can reach account actions on the chess tab at 320px', async ({ page }) => {
  await mockPortal(page, { ...player, displayName: 'Player with a deliberately long profile name' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/chess');
  const account = page.locator('.library-account-menu summary');
  await account.focus();
  await account.press('Enter');
  const profile = page.getByRole('link', { name: 'Мой профиль', exact: true });
  await expect(profile).toBeInViewport();
  await expect(page.getByRole('link', { name: 'Мои комнаты', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await profile.focus();
  await page.keyboard.press('Escape');
  await expect(profile).toBeHidden();
  await expect(account).toBeFocused();
  await account.click();
  await page.getByRole('button', { name: 'RU', exact: true }).click();
  await expect(profile).toBeHidden();
  await account.click();
  await profile.click();
  await expect(page).toHaveURL(/\/profile$/);
});

test('unlisted games stay out of both shelves and room creation even with an older catalogue response', async ({ page }) => {
  const hidden = ['hungry-house', 'fine-print', 'on-air', 'grand-hotel'];
  const stale = hidden.map(gameId => ({ ...games[3], gameId }));
  await mockPortal(page, player, [...games, ...stale]);
  await page.goto('/games');
  await expect(page.locator('.game-district')).toBeVisible();
  for (const id of hidden) await expect(page.locator('.game-' + id)).toHaveCount(0);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.locator('article.library-game')).toHaveCount(2);
  await page.goto('/rooms');
  await page.getByRole('button', { name: 'Create room', exact: true }).first().click();
  const options = page.getByRole('dialog').locator('select').first().locator('option');
  await expect(options).toHaveCount(1);
  await expect(options).toHaveAttribute('value', 'district');
});

test('an explicit old party link can configure that room without publishing the other games or creating one on visit', async ({ page }) => {
  const requests = await mockPortal(page, player);
  await page.goto('/rooms?game=fine-print');
  const dialog = page.getByRole('dialog', { name: 'Новая комната', exact: true });
  await expect(dialog.getByRole('combobox', { name: 'Игра', exact: true })).toHaveValue('fine-print');
  await expect(dialog.getByLabel(/^Мест за столом/).locator('option')).toHaveCount(5);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Создать комнату', exact: true }).first().click();
  await expect(dialog.getByRole('combobox', { name: 'Игра', exact: true }).locator('option')).toHaveCount(1);
  await expect(dialog.getByRole('combobox', { name: 'Игра', exact: true })).toHaveValue('district');
  expect(requests.some(r => r.path === '/rooms' && r.body)).toBe(false);
});
