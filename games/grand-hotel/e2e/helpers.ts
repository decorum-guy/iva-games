import { expect, request as playwrightRequest } from '@playwright/test';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../src/catalog';
import type { GameId, HotelView } from '../src/types';

const observedErrors = new WeakMap<Page,string[]>();
function conciseError(message:string):string {
  return message.replace(/data:font\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g,'data:font/[base64 omitted]').slice(0,1500);
}
export function auditPage(page: Page) {
  const errors: string[] = [];
  observedErrors.set(page,errors);
  page.on('pageerror', error => errors.push(conciseError(error.message)));
  page.on('console', message => {
    if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) errors.push(conciseError(message.text()));
  });
  page.on('response', response => { if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`); });
  return { assertClean: () => expect(errors, 'No application, renderer or server errors').toEqual([]) };
}

/** Failure evidence is limited to public DOM state and observed errors. No
 * storage, hidden engine state, credentials, recordings or screenshots. */
export async function hotelDiagnostics(page:Page):Promise<unknown> {
  const errors=observedErrors.get(page) ?? [];
  if(page.isClosed()) return {timer:null,phase:'page-closed',controlCount:0,errors};
  try {
    const dom=await page.evaluate(()=>({
      visibility:document.visibilityState,
      timer:document.querySelector('.hotel-clock')?.textContent?.trim() ?? null,
      phase:document.querySelector('.hotel-results .hotel-eyebrow')?.textContent?.trim()
        ?? document.querySelector('.hotel-briefing .hotel-eyebrow')?.textContent?.trim()
        ?? (document.querySelector('.hotel-game-controls') ? 'playing' : 'menu-or-dialog'),
      controlCount:document.querySelectorAll('.hotel-game-controls button').length,
    }));
    return {...dom,errors};
  } catch(error) {
    return {timer:null,phase:'unavailable',controlCount:0,errors:[...errors,conciseError(String(error))]};
  }
}

/** Reads the actual rendered WebGL framebuffer. It does not create a renderer,
 * change scene state, choose alternate graphics flags or accept a 2D fallback.
 * Pixel diversity detects missing/blank rendering; it is not artistic approval.
 */
export async function expectRenderedScene(page: Page): Promise<void> {
  await expect(page.locator('.hotel-webgl-error'), 'The game must not show its WebGL failure screen').toBeHidden();
  const canvas = page.locator('.hotel-canvas canvas');
  await expect(canvas, 'An actual Three.js canvas is required').toBeVisible();
  const pixels = await canvas.evaluate(async element => {
    const canvas = element as HTMLCanvasElement;
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!context) return { lost: true, colors: 0, range: 0, width: 0, height: 0 };
    const gl = context as WebGLRenderingContext;
    return await new Promise<{lost:boolean;colors:number;range:number;width:number;height:number}>(resolve => requestAnimationFrame(() => {
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      if (gl.isContextLost() || !width || !height) { resolve({lost:true,colors:0,range:0,width,height}); return; }
      const values = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, values);
      const colors = new Set<number>(); let darkest = 765, brightest = 0;
      for (let y = Math.floor(height * .15); y < height * .9; y += 7) {
        for (let x = Math.floor(width * .12); x < width * .9; x += 7) {
          const i = (y * width + x) * 4, sum = values[i] + values[i + 1] + values[i + 2];
          darkest = Math.min(darkest, sum); brightest = Math.max(brightest, sum);
          colors.add((values[i] >> 4) << 8 | (values[i + 1] >> 4) << 4 | values[i + 2] >> 4);
        }
      }
      resolve({lost:gl.isContextLost(),colors:colors.size,range:brightest-darkest,width,height});
    }));
  });
  expect(pixels.lost, 'WebGL context must remain live').toBe(false);
  expect(pixels.width).toBeGreaterThan(300);
  expect(pixels.height).toBeGreaterThan(200);
  expect(pixels.colors, 'The scene needs rendered material/color variation').toBeGreaterThan(16);
  expect(pixels.range, 'The canvas cannot be a blank clear color').toBeGreaterThan(55);
}

export async function beginTrial(page: Page, gameId: GameId): Promise<void> {
  const game = GAMES.find(game => game.id === gameId)!;
  await page.goto('/grand-hotel');
  await expect(page.getByTestId('grand-hotel')).toBeVisible();
  await page.getByRole('navigation', {name:'Двенадцать испытаний'}).getByRole('button', {name:new RegExp(game.name.ru)}).click();
  await expectRenderedScene(page);
  await page.getByRole('button', {name:'Попробовать испытание',exact:true}).click();
  await expect(page.locator('.hotel-match-heading h1')).toHaveText(game.name.ru);
  await expect(page.locator('.hotel-match-heading')).toContainText('Раунд 1/1');
  await page.getByRole('button', {name:'Я готов. Открывайте!',exact:true}).click();
  await expect(page.locator(`.controls-${gameId}`)).toBeVisible();
}

export async function pointOnScene(page: Page, x: number, y: number): Promise<void> {
  const box = await page.locator('.hotel-canvas canvas').boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width * x, box!.y + box!.height * y);
}
export async function pressFor(page: Page, key: string, milliseconds: number): Promise<void> {
  await page.keyboard.down(key);
  try { await page.waitForTimeout(milliseconds); } finally { await page.keyboard.up(key); }
}
async function clickIfEnabled(button: Locator): Promise<boolean> {
  if (!await button.count() || !await button.isVisible() || !await button.isEnabled()) return false;
  try {
    // Use the suite's ordinary actionability timeout. A custom 1-second limit
    // was shorter than real Chromium's visible/enabled/stable checks in CI.
    await button.click(); return true;
  } catch(error) {
    // Troupes can die, grapples leave range, and private cues change while the
    // driver is about to click. A no-longer-available choice is not a click
    // failure. A still-visible enabled button that cannot be clicked does fail.
    if(error instanceof Error && error.name==='TimeoutError' &&
      (!await button.count() || !await button.isVisible() || !await button.isEnabled())) return false;
    throw error;
  }
}

/** A deliberately modest player using only DOM-visible instructions and real
 * keyboard/pointer controls. Losing is a valid result. No engine imports, clock
 * injection, storage mutation or network gameplay commands are used here.
 */
export async function playTrial(page: Page, gameId: GameId): Promise<void> {
  const controls = page.locator(`.controls-${gameId}`);
  const game = GAMES.find(game => game.id === gameId)!;
  const deadline = Date.now() + (game.seconds + 8) * 1000;
  let turns = 0, marked = 0, lastBeat = 0, lastRelay = 0, madeFilm = false, guessed = false, placed = false;
  while (Date.now() < deadline && await controls.isVisible()) {
    try {
    if (gameId === 'second-take') {
      const available = controls.locator('.hotel-object-buttons button:not(:disabled)');
      if (await available.count() && marked < 3) { await available.first().click(); marked++; }
    } else if (gameId === 'ricochet') {
      if (turns % 4 === 0) {
        await pressFor(page, turns % 8 === 0 ? 'd' : 'a', 220);
        await pointOnScene(page, turns % 8 === 0 ? .56 : .44, .48);
      }
    } else if (gameId === 'full-house') {
      const troupe = controls.getByRole('button', {name:/^Труппа /});
      if (turns % 8 === 0 && await troupe.count()) {
        if(await clickIfEnabled(troupe.nth(Math.floor(turns / 8) % await troupe.count())))
          await pointOnScene(page, [.43,.5,.57][Math.floor(turns / 8) % 3], .49);
      }
    } else if (gameId === 'chandeliers') {
      const anchors = controls.getByRole('button', {name:/^Люстра /}).and(controls.locator('button:enabled'));
      if (turns % 5 === 0 && await anchors.count()) await clickIfEnabled(anchors.first());
      if (turns % 3 === 0) await pressFor(page, 'ArrowUp', 180);
    } else if (gameId === 'lift') {
      if (turns % 20 === 0) await clickIfEnabled(controls.getByRole('button', {name:`Этаж ${turns % 40 === 0 ? 4 : 0}`,exact:true}));
    } else if (gameId === 'prompter') {
      if (Date.now() - lastRelay > 800 && await clickIfEnabled(controls.locator('.hotel-cue-card'))) lastRelay = Date.now();
      const message = await controls.locator('.hotel-relay-message').allTextContents();
      if (message.some(text => text.includes('Это вам!'))) {
        for (const button of await controls.locator('.hotel-action-row button:not(:disabled)').all()) {
          const label = (await button.innerText()).trim().toLowerCase();
          if (message.some(text => text.toLowerCase().includes(label)) && !label.includes('стоп')) { await clickIfEnabled(button); break; }
        }
      }
    } else if (gameId === 'waltz') {
      const lane = await controls.evaluate(element => {
        const line = element.querySelector('.hotel-hit-line')?.getBoundingClientRect();
        if (!line) return '';
        const notes = [...element.querySelectorAll('.hotel-note')].map(note => ({key:note.textContent?.trim() ?? '',distance:Math.abs(note.getBoundingClientRect().bottom-line.top)}));
        const nearest = notes.sort((a,b)=>a.distance-b.distance)[0];
        return nearest && nearest.distance < 12 ? nearest.key : '';
      });
      if ((lane === 'A' || lane === 'D') && Date.now() - lastBeat > 180) { await page.keyboard.press(lane.toLowerCase()); lastBeat = Date.now(); }
    } else if (gameId === 'shadows') {
      if (!(await controls.innerText()).includes('Силуэт укрыт') && turns % 3 === 0) await pressFor(page, turns % 12 < 6 ? 'ArrowRight' : 'ArrowLeft', 130);
      if (turns < 5) await pressFor(page, 'ArrowDown', 140);
    } else if (gameId === 'billiards') {
      if (turns % 4 === 0) await pressFor(page, turns % 8 === 0 ? 'ArrowLeft' : 'ArrowRight', 160);
      if (turns % 12 === 0) await pressFor(page, 'Space', 250);
    } else if (gameId === 'ballet') {
      const sequence = ['Шаг','Прыгать','Налево','Пауза'];
      if ((await controls.innerText()).includes('Составьте программу')) {
        const slots = await controls.locator('.hotel-program-slots span').allTextContents();
        const next = slots.findIndex(value => value.trim() === '·');
        if (next >= 0) await clickIfEnabled(controls.getByRole('button', {name:sequence[next],exact:true}));
      }
    } else if (gameId === 'banquet') {
      if (turns % 5 === 0) {
        const dish = controls.getByRole('button', {name:placed ? /^Чашка / : /^Тарелка /});
        if (await clickIfEnabled(dish)) {
          const before = await dish.innerText();
          await pointOnScene(page, .5, [.54,.57,.6,.63][Math.floor(turns / 5) % 4]);
          await page.waitForTimeout(80);
          if (await dish.innerText() !== before) placed = true;
        }
      }
    } else if (gameId === 'silent-cinema') {
      if (await controls.locator('.hotel-cinema-prompt').isVisible() && !madeFilm) {
        // A short authored attempt; it need not solve the randomly assigned prompt.
        await controls.getByRole('button', {name:'Зонт',exact:true}).click();
        await controls.getByRole('button', {name:'Рыба',exact:true}).click();
        for (const gesture of ['Прыгать','Танцевать','Ловить рыбу','Поклон']) await controls.getByRole('button', {name:gesture,exact:true}).click();
        await expect(controls.locator('.hotel-film-timeline span')).toHaveText(['Прыгать','Танцевать','Ловить рыбу','Поклон']);
        madeFilm = true;
      }
      if (!guessed && await controls.getByRole('textbox', {name:'Ответ к фильму'}).isVisible()) {
        await controls.getByRole('textbox', {name:'Ответ к фильму'}).fill('Ловит рыбу зонтом');
        await controls.getByRole('button', {name:'Ответить',exact:true}).click(); guessed = true;
        await expect(controls).toContainText(/Попыток осталось: 3|Угадано!/);
      }
    }
    } catch (error) {
      // An input can cross the natural end of a round. Only that observed
      // transition is harmless; missing controls or errors during play fail.
      if (!await page.locator('.hotel-results').isVisible()) throw error;
    }
    turns++;
    await page.waitForTimeout(gameId === 'waltz' ? 45 : 150);
  }
  await expect(page.locator('.hotel-results'), 'A real round must reach its results without forcing an outcome').toBeVisible();
  if (gameId === 'second-take') expect(marked, 'The test attempted visible answers').toBeGreaterThan(0);
  if (gameId === 'banquet') expect(placed, 'A real scene click must consume one item from the visible inventory').toBe(true);
  if (gameId === 'silent-cinema') { expect(madeFilm).toBe(true); expect(guessed).toBe(true); }
}

export async function finishEvening(page: Page): Promise<void> {
  for (let transition = 0; transition < 3; transition++) {
    const panel = page.locator('.hotel-results');
    await expect(panel).toBeVisible();
    if ((await panel.locator('.hotel-eyebrow').innerText()).includes('НАСТУПИЛО УТРО')) return;
    await panel.getByRole('button', {name:'Продолжить',exact:true}).click();
  }
  await expect(page.locator('.hotel-results .hotel-eyebrow')).toHaveText('НАСТУПИЛО УТРО');
}

export function observeViews(page: Page) {
  const views: HotelView[] = [];
  page.on('websocket', socket => {
    if (!socket.url().includes('/live')) return;
    socket.on('framereceived', event => {
      const text = typeof event.payload === 'string' ? event.payload : event.payload.toString();
      try {
        const frame = JSON.parse(text) as {type?:string;view?:HotelView};
        if (frame.type === 'snapshot' && frame.view) { views.push(frame.view); if (views.length > 300) views.shift(); }
      } catch { /* Text-frame validation remains the application's responsibility. */ }
    });
  });
  return { views, latest: () => views.at(-1) };
}

export interface AccountFixture { email:string;password:string;displayName:string;playerId:string;http:APIRequestContext }
export async function accountFixture(origin:string,prefix:string):Promise<AccountFixture> {
  const port = new URL(origin).port;
  const repository = fileURLToPath(new URL('../../../', import.meta.url));
  const metadata = JSON.parse(await readFile(join(repository, `.qa/grand-hotel/e2e-runtime-${port}.json`), 'utf8')) as {origin:string;mailbox:string};
  expect(metadata.origin).toBe(origin);
  const http = await playwrightRequest.newContext({baseURL:origin});
  const handle = `hotel_${prefix}_${randomUUID().slice(0,7)}`;
  const email = `${handle}@example.test`, password = 'Grand Hotel isolated browser test 2026!', displayName = `QA ${prefix}`;
  const registered = await post(http,origin,'/auth/register',{email,password,handle,displayName});
  let token = '';
  await expect.poll(async () => {
    for (const filename of await readdir(metadata.mailbox)) {
      const content = await readFile(join(metadata.mailbox,filename),'utf8');
      if (!content.startsWith(`To: ${email}\n`)) continue;
      const link = content.match(/https?:\/\/[^\s]+\/verify\?token=[^\s]+/)?.[0];
      if (link) token = new URL(link).searchParams.get('token') ?? '';
    }
    return !!token;
  }).toBe(true);
  await post(http,origin,'/auth/verify',{token});
  const user = registered.user as {playerId:string};
  return {email,password,displayName,playerId:user.playerId,http};
}
export async function post(http:APIRequestContext,origin:string,path:string,body:unknown):Promise<Record<string,unknown>> {
  const session = await http.get('/api/platform/v1/session');expect(session.ok()).toBe(true);
  const {csrfToken} = await session.json() as {csrfToken:string};
  const response = await http.post(`/api/platform/v1${path}`,{data:body,headers:{Origin:origin,'X-CSRF-Token':csrfToken,'Idempotency-Key':randomUUID()}});
  const result = await response.json() as Record<string,unknown>;
  expect(response.ok(), `${path}: ${response.status()} ${JSON.stringify(result)}`).toBe(true);
  return result;
}
export async function login(page:Page,account:AccountFixture):Promise<void> {
  await page.goto('/rooms');
  await page.getByLabel('Почта',{exact:true}).fill(account.email);
  await page.getByLabel('Пароль',{exact:true}).fill(account.password);
  await page.getByRole('button',{name:'Войти',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Мои комнаты',exact:true})).toBeVisible();
}

export async function selectOnlyGame(dialog:Locator,gameId:GameId,rounds=1):Promise<void> {
  await dialog.getByRole('button',{name:'Своя программа',exact:true}).click();
  for (const game of GAMES) {
    const row = dialog.locator('.hotel-programme-row').filter({hasText:game.name.ru});
    await row.getByRole('checkbox').setChecked(game.id===gameId);
  }
  await dialog.getByRole('spinbutton',{name:`Раунды: ${GAMES.find(g=>g.id===gameId)!.name.ru}`,exact:true}).fill(String(rounds));
}
