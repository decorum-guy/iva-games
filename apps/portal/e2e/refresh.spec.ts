import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const player = { playerId: 'self', handle: 'player', displayName: 'Player', emailVerified: true };
const room = (roomId: string, title: string) => ({
  roomId, title, gameId: 'platform-lab', state: 'lobby', capacity: 4,
  hostPlayerId: 'self', members: [], reservedSeats: 0, settings: {}, revision: 1,
  rulesVersion: '1', contentVersion: '1', matchId: null, outcome: null, createdAt: 0,
});

// Controlled API replies exercise the real portal and its polling timers.
// No real accounts, messages or game state are created by these fixtures.
async function controlledPortal(page: Page) {
  let blockRooms = false;
  let failRooms = false;
  let title = 'Initial room';
  let sessionRequests = 0;
  const held: Array<{ release: () => void; finished: Promise<void> }> = [];
  await page.route('**/api/platform/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/platform/v1', '');
    if (path === '/session') sessionRequests++;
    const replies: Record<string, unknown> = {
      '/session': { user: player, csrfToken: 'refresh-fixture' }, '/games': { games: [] },
      '/friends': { friends: [], incoming: [], outgoing: [], blocked: [] },
      '/rooms': { rooms: [room('current', title), room('next', 'Next room')] },
      '/rooms/next': { room: room('next', 'Next room') },
      '/invitations': { invitations: [] }, '/telegram': { available: false, linked: false },
    };
    let finish = () => {};
    if (path === '/rooms' && blockRooms) {
      let release = () => {};
      const waiting = new Promise<void>(resolve => { release = resolve; });
      const finished = new Promise<void>(resolve => { finish = resolve; });
      held.push({ release, finished });
      await waiting;
    }
    try {
      await route.fulfill(path === '/rooms' && failRooms
        ? { status: 503, json: { error: { code: 'INTERNAL_ERROR' } } }
        : { json: replies[path] ?? {} });
    } finally { finish(); }
  });
  return {
    held,
    sessionRequests: () => sessionRequests,
    setTitle: (value: string) => { title = value; },
    block: (value: boolean) => { blockRooms = value; },
    fail: (value: boolean) => { failRooms = value; },
    releaseAll: () => { blockRooms = false; for (const pending of held) pending.release(); },
  };
}

async function openRooms(page: Page) {
  await page.clock.install({ time: new Date('2026-11-30T00:00:00Z') });
  await page.goto('/rooms');
  await expect(page.getByText('Initial room', { exact: true })).toBeVisible();
}

test('a slow refresh survives repeated polling and a later failed refresh can recover', async ({ page }) => {
  const fixture = await controlledPortal(page);
  try {
    await openRooms(page);
    fixture.setTitle('Slow reply accepted');
    fixture.block(true);
    const before = fixture.sessionRequests();
    await page.clock.pauseAt(new Date('2026-11-30T01:00:00Z'));
    await expect.poll(() => fixture.held.length).toBe(1);
    await page.clock.fastForward(4001);
    await page.clock.fastForward(4001);
    fixture.held[0].release();
    await fixture.held[0].finished;
    // Only the first held reply is released. An overlapping poll would make
    // it stale and leave the new title unavailable, rather than passing early.
    await expect(page.getByText('Slow reply accepted', { exact: true })).toBeVisible();
    expect(fixture.held).toHaveLength(1);
    expect(fixture.sessionRequests()).toBe(before + 1);

    fixture.block(false);
    fixture.fail(true);
    await page.clock.fastForward(4001);
    await expect(page.getByText('Нет связи. Попробуйте ещё раз.', { exact: true })).toBeVisible();
    fixture.fail(false);
    fixture.setTitle('Recovered room');
    await page.clock.fastForward(4001);
    await expect(page.getByText('Recovered room', { exact: true })).toBeVisible();
    await expect(page.getByText('Нет связи. Попробуйте ещё раз.', { exact: true })).toHaveCount(0);
  } finally { fixture.releaseAll(); }
});

test('entering a room supersedes a pending poll and ignores its late old route result', async ({ page }) => {
  const fixture = await controlledPortal(page);
  try {
    await openRooms(page);
    fixture.block(true);
    await page.clock.pauseAt(new Date('2026-11-30T01:00:00Z'));
    await expect.poll(() => fixture.held.length).toBe(1);
    fixture.block(false);
    // The old poll remains pending. This route change must request the room
    // immediately instead of waiting for that poll or another timer tick.
    await page.getByText('Next room', { exact: true }).click();
    await expect(page).toHaveURL(/\/rooms\/next$/);
    await expect(page.locator('.room-heading h2')).toHaveText('Next room');
    const oldResponse = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/platform/v1/rooms');
    fixture.held[0].release();
    await fixture.held[0].finished;
    await (await oldResponse).finished();
    await page.clock.runFor(50);
    // The old /rooms refresh would clear selectedRoom if allowed to commit.
    await expect(page.locator('.room-heading h2')).toHaveText('Next room');
    await expect(page.getByText('Открываем комнату…', { exact: true })).toHaveCount(0);
  } finally { fixture.releaseAll(); }
});
