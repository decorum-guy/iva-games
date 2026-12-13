import { expect, test, type Route } from '@playwright/test';

function acknowledgePresence(route: Route) {
  const request = route.request();
  expect(request.method()).toBe('POST');
  expect(request.headers()['x-csrf-token']).toBe('fixture');
  expect(request.postDataJSON()).toEqual({
    connection: expect.stringMatching(/^[a-f0-9-]{36}$/i),
    sequence: expect.any(Number),
    departed: expect.any(Boolean),
  });
  return route.fulfill({ json: { ok: true } });
}

test('copies a guest link in the lobby and opens it without an account on mobile', async ({ browser, baseURL }, testInfo) => {
  const roomId = 'lobby-test-id';
  const token = 'a'.repeat(43);
  const link = `${baseURL}/join#${token}`;
  const host = { playerId: 'host-id', displayName: 'Ведущий', handle: 'host', emailVerified: true };
  const guest = { playerId: 'guest-id', displayName: 'Второй игрок', handle: '', guestRoomId: roomId };
  const hostSeat = { ...host, participantId: 'host-seat', seatIndex: 0, ready: false, controller: { kind: 'human' } };
  const guestSeat = { ...guest, participantId: 'guest-seat', guest: true, seatIndex: 1, ready: false, controller: { kind: 'human' } };
  const room = {
    roomId, hostPlayerId: host.playerId, gameId: 'fictional-game', title: 'Вечерняя игра',
    state: 'lobby', capacity: 4, reservedSeats: 0, revision: 1, settings: {}, members: [hostSeat],
  };
  const desktop = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] });
  const mobile = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    let joined = false;
    for (const context of [desktop, mobile]) {
      await context.route('**/api/platform/v1/**', async route => {
        const path = new URL(route.request().url()).pathname.split('/api/platform/v1')[1];
        if (path === '/rooms/' + roomId + '/presence') return acknowledgePresence(route);
        if (path === '/room-guest/join') {
          expect(context).toBe(mobile);
          expect(joined).toBe(false);
          expect(route.request().postDataJSON()).toEqual({ token, displayName: guest.displayName });
          joined = true;
        }
        const replies: Record<string, unknown> = {
          '/session': { user: context === desktop ? host : joined ? guest : null, csrfToken: 'fixture' },
          '/games': { games: [{ gameId: room.gameId, title: 'Игра', minPlayers: 2, status: 'available' }] },
          '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] },
          '/rooms': { rooms: [room] },
          '/invitations': { invitations: [] },
          '/telegram': { available: false },
          [`/rooms/${roomId}`]: { room: { ...room, members: joined ? [hostSeat, guestSeat] : [hostSeat] } },
          [`/rooms/${roomId}/guest-link`]: { url: link },
          '/room-guest/join': { roomId },
        };
        expect(replies[path]).toBeDefined();
        await route.fulfill({ json: replies[path] });
      });
    }

    const hostPage = await desktop.newPage();
    await hostPage.goto(`/rooms/${roomId}`);
    const opener = hostPage.getByRole('button', { name: 'Ссылка для гостей' });
    await opener.click();
    await expect(hostPage.getByRole('textbox', { name: 'Ссылка для гостей' })).toHaveValue(link);
    await hostPage.getByRole('button', { name: 'Скопировать ссылку' }).click();
    await expect(hostPage.getByText('Ссылка скопирована', { exact: true })).toBeVisible();
    const copied = await hostPage.evaluate(() => navigator.clipboard.readText());
    if (process.env.IVA_GUEST_SCREENSHOTS) await hostPage.screenshot({ path: testInfo.outputPath('share-dialog.png') });
    await hostPage.keyboard.press('Escape');
    await expect(opener).toBeFocused();

    const guestPage = await mobile.newPage();
    await guestPage.goto(copied);
    await expect(guestPage.getByRole('heading', { name: 'Вход в комнату' })).toBeVisible();
    if (process.env.IVA_GUEST_SCREENSHOTS) await guestPage.screenshot({ path: testInfo.outputPath('guest-entry-mobile.png') });
    await guestPage.getByLabel('Ваше имя').fill(guest.displayName);
    await guestPage.getByRole('button', { name: 'Войти гостем' }).tap();
    await expect(guestPage).toHaveURL(`/rooms/${roomId}`);
    await expect(guestPage.getByRole('heading', { name: room.title })).toBeVisible();
    await expect(guestPage.getByText('Гость', { exact: true })).toBeVisible();
    await expect(guestPage.getByRole('button', { name: 'Я готов' })).toBeVisible();
    await expect(guestPage.getByRole('navigation', { name: 'Основное меню' })).toHaveCount(0);
    expect(await guestPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.IVA_GUEST_SCREENSHOTS) await guestPage.screenshot({ path: testInfo.outputPath('guest-lobby-mobile.png'), fullPage: true });

    await guestPage.goto(copied);
    const returnToRoom = guestPage.getByRole('link', { name: 'Вернуться в комнату', exact: true });
    await expect(returnToRoom).toHaveAttribute('href', `/rooms/${roomId}`);
    await expect(guestPage.getByRole('button', { name: 'Присоединиться', exact: true })).toHaveCount(0);
    await returnToRoom.tap();
    await expect(guestPage).toHaveURL(`/rooms/${roomId}`);
    await expect(guestPage.locator('.seat-row').filter({ hasText: guest.displayName })).toBeVisible();
  } finally {
    await Promise.all([desktop.close(), mobile.close()]);
  }
});

test('Knock First lets an ordinary lobby host share a guest link in the language selected in the game', async ({ page, baseURL }) => {
  const roomId = 'knock-lobby';
  const user = { playerId: 'host', handle: 'host', displayName: 'Host', emailVerified: true };
  const room = {
    roomId, hostPlayerId: user.playerId, gameId: 'knock-first', title: 'Вместе в лифт',
    capacity: 2, state: 'lobby', revision: 1, matchId: null, reservedSeats: 0,
    settings: { route: 'pump', difficulty: 'calm' },
    members: [{ ...user, participantId: 'host-seat', seatIndex: 0, ready: false, controller: { kind: 'human' } }],
  };
  const link = baseURL + '/join#' + 'b'.repeat(43);
  const responses: Record<string, unknown> = {
    '/session': { user, csrfToken: 'fixture' }, '/games': { games: [] },
    '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] }, '/rooms': { rooms: [room] },
    '/invitations': { invitations: [] }, '/telegram': { available: false },
    ['/rooms/' + roomId]: { room }, ['/rooms/' + roomId + '/guest-link']: { url: link },
  };
  await page.route('**/api/platform/v1/**', route => {
    const path = new URL(route.request().url()).pathname.split('/api/platform/v1')[1];
    if (path === '/rooms/' + roomId + '/presence') return acknowledgePresence(route);
    if (!(path in responses)) throw new Error('Unexpected request ' + path);
    return route.fulfill({ json: responses[path] });
  });
  await page.goto('/rooms/' + roomId);
  const lobby = page.locator('.kf-lobby');
  await lobby.getByRole('button', { name: 'EN', exact: true }).click();
  await lobby.getByRole('button', { name: 'Invite a friend' }).click();
  const opener = lobby.getByRole('button', { name: 'Guest link' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Guest link' });
  await expect(dialog.getByRole('textbox')).toHaveValue(link);
  await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(opener).toBeFocused();
});
