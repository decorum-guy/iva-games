import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

type Game = 'wildcard' | 'chorus' | 'chimera' | 'signal';
interface Snapshot { roomId: string; revision: number; status: string; side: string; state: Record<string, unknown>; token?: string }
const setup: Record<Game, { create: string; again: string; third: string; pawn: string }> = {
  wildcard: { create: 'Создать стол', again: 'Ещё партия', pawn: 'e4', third: 'f3' },
  chorus: { create: 'Создать комнату', again: 'Новая партия по сети', pawn: 'e3', third: 'e2' },
  chimera: { create: 'Создать комнату', again: 'Ещё партия', pawn: 'e4', third: 'f3' },
  signal: { create: 'Создать комнату', again: 'Ещё партия', pawn: 'e4', third: 'f3' },
};
async function post(page: Page, game: Game, path: string, action: () => Promise<unknown>): Promise<Snapshot> {
  const [response] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === '/api/' + game + '/rooms' + path && r.request().method() === 'POST', { timeout: 15_000 }), action(),
  ]);
  expect(response.status(), '/api/' + game + '/rooms' + path).toBeLessThan(400);
  return response.json() as Promise<Snapshot>;
}
function cell(page: Page, square: string) { return page.locator('button[data-square="' + square + '"]'); }
async function flat(page: Page) {
  const toggle = page.locator('button').filter({ hasText: /^2D$/ });
  if (await toggle.count()) await toggle.click();
}
async function move(page: Page, game: Game, id: string, from: string, to: string): Promise<Snapshot> {
  await cell(page, from).click();
  if (game === 'chorus') {
    await cell(page, to).click();
    return post(page, game, '/' + id + '/commands', () => page.getByRole('button', { name: 'Выполнить приказ', exact: true }).click());
  }
  return post(page, game, '/' + id + '/commands', () => cell(page, to).click());
}
async function revealDraw(page: Page, game: Game) {
  if (game === 'wildcard') await page.getByRole('button', { name: 'Меню', exact: true }).click();
  if (game === 'chorus') {
    const details = page.locator('.play-footer details').filter({ has: page.locator('summary').filter({ hasText: '•••' }) });
    if ((await details.getAttribute('open')) === null) await details.locator('summary').click();
  }
}
async function holdNextPoll(page: Page, game: Game, roomId: string) {
  const pattern = '**/api/' + game + '/rooms/' + roomId;
  let release!: () => void, received!: (revision: number) => void, finished!: () => void, held = false;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const captured = new Promise<number>(resolve => { received = resolve; });
  const complete = new Promise<void>(resolve => { finished = resolve; });
  const handler = async (route: Route) => {
    if (held || route.request().method() !== 'GET') { await route.continue(); return; }
    held = true;
    try {
      const response = await route.fetch(); received((await response.json() as Snapshot).revision);
      await gate; await route.fulfill({ response });
    } finally { finished(); }
  };
  await page.route(pattern, handler);
  return { captured, release: async () => { release(); await complete; await page.unroute(pattern, handler); } };
}

for (const game of Object.keys(setup) as Game[]) test(game + ': independent desktop/mobile seats, recovery, agreement and new room', async ({ browser, baseURL }) => {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ru-RU', permissions:['clipboard-read','clipboard-write'] });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 },deviceScaleFactor:3,isMobile:true,hasTouch:true,locale: 'ru-RU' });
  const white = await desktop.newPage(), black = await mobile.newPage();
  const errors: string[] = [];
  let delayed: Awaited<ReturnType<typeof holdNextPoll>> | undefined;
  for (const page of [white, black]) page.on('pageerror', error => errors.push(error.message));
  try {
    await white.goto(baseURL + '/' + game + '/');
    await white.getByRole('button', { name: /^С другом/ }).click();
    if (game === 'chorus') await white.getByRole('button', { name: 'По сети', exact: true }).click();
    const created = await post(white, game, '', () => white.getByRole('button', { name: setup[game].create, exact: true }).click());
    expect(created.status).toBe('waiting'); expect(created.side).toBe('white');
    await white.getByRole('button',{name:'Скопировать ссылку',exact:true}).click();
    const copied=await white.evaluate(()=>navigator.clipboard.readText());
    expect(copied).toBe(await white.getByLabel('Пригласительная ссылка').inputValue());
    expect(new URL(copied).pathname).toBe('/'+game+'/');
    const joined=await post(black,game,'/'+created.roomId+'/join',()=>black.goto(copied));
    expect(joined.side).toBe('black'); expect(joined.status).toBe('playing'); expect(joined.token).not.toBe(created.token);
    await white.waitForResponse(async response => new URL(response.url()).pathname === '/api/' + game + '/rooms/' + created.roomId
      && response.request().method() === 'GET' && (await response.json() as Snapshot).status === 'playing', { timeout: 12_000 });
    const outsider=await browser.newContext();
    try {
      const blocked=await outsider.newPage();
      await blocked.goto(copied);
      await expect(blocked.getByText(/места в комнате заняты|два игрока|места.*занят/i).first()).toBeVisible();
      const missing=new URL(copied);missing.searchParams.set('room','not-a-room');
      await blocked.goto(missing.href);
      await expect(blocked.getByText(/Комната (закрыта|не найдена)|недействительна/i).first()).toBeVisible();
    } finally { await outsider.close(); }
    await flat(white); await flat(black);
    const first = await move(white, game, created.roomId, 'e2', setup[game].pawn);
    await expect(cell(black, setup[game].pawn)).toHaveAttribute('aria-label', /Пеш|white/i);
    const blackTarget = game === 'chorus' ? 'e6' : 'e5';
    const second = await move(black, game, created.roomId, 'e7', blackTarget);
    expect(second.revision).toBe(first.revision + 1);
    await white.reload(); await flat(white); await expect(cell(white, blackTarget)).toHaveAttribute('aria-label', /Пеш|black/i);
    delayed = await holdNextPoll(white, game, created.roomId);
    expect(await delayed.captured).toBe(second.revision);
    await mobile.setOffline(true);
    const third = await move(white, game, created.roomId, 'g1', setup[game].third);
    await expect(cell(white, setup[game].third)).toHaveAttribute('aria-label', /Кон|white/i);
    // A delayed response contains the position before the accepted move. Watch the
    // displayed square through delivery, rather than letting polling hide a rollback.
    const rollback = white.evaluate(({ square }) => new Promise<boolean>(resolve => {
      let regressed = false;
      const inspect = () => { if (!/Кон|white/i.test(document.querySelector('[data-square="' + square + '"]')?.getAttribute('aria-label') ?? '')) regressed = true; };
      const observer = new MutationObserver(inspect); observer.observe(document.body, { subtree: true, childList: true, attributes: true });
      setTimeout(() => { observer.disconnect(); inspect(); resolve(regressed); }, 450);
    }), { square: setup[game].third });
    await delayed.release(); delayed = undefined; expect(await rollback).toBe(false);
    await mobile.setOffline(false);
    await expect(cell(black, setup[game].third)).toHaveAttribute('aria-label', /Кон|white/i);
    await black.goto(copied); await flat(black);
    await expect(cell(black, setup[game].third)).toHaveAttribute('aria-label', /Кон|white/i);
    await revealDraw(white, game);
    const offered = await post(white, game, '/' + created.roomId + '/commands', () => white.getByRole('button', { name: 'Предложить ничью', exact: true }).click());
    expect(offered.revision).toBe(third.revision + 1);
    if (game === 'chorus') await revealDraw(black, game);
    const accepted = await post(black, game, '/' + created.roomId + '/commands', () => black.getByRole('button', { name: 'Принять ничью', exact: true }).click());
    expect(accepted.status).toBe('finished');
    expect(accepted.state.result ?? accepted.state.outcome).toEqual({ winner: null, reason: 'agreement' });
    const fresh = await post(white, game, '', () => white.getByRole('button', { name: setup[game].again, exact: true }).click());
    expect(fresh.status).toBe('waiting'); expect(fresh.roomId).not.toBe(created.roomId);
    expect(errors).toEqual([]);
    for (const page of [white, black]) expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  } finally { if (delayed) await delayed.release().catch(() => {}); await desktop.close(); await mobile.close(); }
});
