import { expect, request as playwrightRequest, test } from '@playwright/test';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../src/catalog';
import type { GameId, HotelView } from '../src/types';
import { decodeScenePng,measureScenePixels,scenePixelFailures } from './scene-pixels';
import { balletCommandAcknowledged, balletCycle } from './ballet-ack';
import type { BalletSnapshot } from './ballet-ack';

const observedErrors = new WeakMap<Page,string[]>();
interface FrameSample { frames:number;medianIntervalMs:number|null;maxIntervalMs:number|null }
const observedFrames = new WeakMap<Page,FrameSample>();

/** Measure ordinary callbacks without touching the game clock, preferences or
 * state. It runs alongside controls and adds no wait to the action sequence. */
export async function sampleHotelFrames(page:Page,label:string):Promise<void> {
  try {
    const sample=await page.evaluate(()=>new Promise<FrameSample>(resolve=>{
      const started=performance.now(),intervals:number[]=[];
      let frames=0,last:number|null=null,handle=0,done=false;
      const finish=()=>{
        if(done)return;done=true;cancelAnimationFrame(handle);clearTimeout(limit);
        const sorted=[...intervals].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
        const median=sorted.length ? sorted.length%2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2 : null;
        resolve({frames,medianIntervalMs:median===null?null:Math.round(median*10)/10,
          maxIntervalMs:sorted.length?Math.round(sorted[sorted.length-1]*10)/10:null});
      };
      const frame=(now:number)=>{
        frames++;if(last!==null)intervals.push(now-last);last=now;
        if(now-started>=1500)finish();else handle=requestAnimationFrame(frame);
      };
      const limit=setTimeout(finish,2000);
      handle=requestAnimationFrame(frame);
    }));
    observedFrames.set(page,sample);
    console.log(`Grand Hotel rAF ${label}:`,JSON.stringify(sample));
  } catch {
    // Tab close/reload may interrupt this read-only measurement. Never invent
    // a replacement sample or use its absence to pass a gameplay assertion.
  }
}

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
  page.on('response', response => {
    if(response.status()<400)return;
    const path=new URL(response.url()).pathname;
    if(path==='/favicon.ico')return;
    const index=errors.push(`${response.status()} ${response.request().method()} ${path}`)-1;
    if(path.startsWith('/api/platform/')) void response.json().then((body:unknown)=>{
      const code=(body as {error?:{code?:unknown}}|null)?.error?.code;
      if(typeof code==='string') errors[index]+=` (${code})`;
    }).catch(()=>{});
  });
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
      stage:document.querySelector('.hotel-control-title')?.textContent?.trim() ?? null,
      phase:document.querySelector('.hotel-results .hotel-eyebrow')?.textContent?.trim()
        ?? document.querySelector('.hotel-briefing .hotel-eyebrow')?.textContent?.trim()
        ?? (document.querySelector('.hotel-game-controls') ? 'playing' : 'menu-or-dialog'),
      controlCount:document.querySelectorAll('.hotel-game-controls button').length,
    }));
    return {...dom,frames:observedFrames.get(page)??null,errors};
  } catch(error) {
    return {timer:null,phase:'unavailable',controlCount:0,errors:[...errors,conciseError(String(error))]};
  }
}

/** Reads the displayed composited canvas in memory. The default WebGL buffer
 * may legally be cleared after presenting a render-on-demand frame. No forced
 * render, scene access, preserveDrawingBuffer, graphics flags or 2D fallback.
 * This is a technical nonblank-scene gate, not artistic approval.
 */
export async function expectRenderedScene(page: Page): Promise<void> {
  await expect(page.locator('.hotel-webgl-error'), 'The game must not show its WebGL failure screen').toBeHidden();
  const canvas = page.locator('.hotel-canvas canvas');
  await expect(canvas, 'An actual Three.js canvas is required').toBeVisible();
  const inspect = () => canvas.evaluate(element => {
    const canvas = element as HTMLCanvasElement;
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const bounds=canvas.getBoundingClientRect();
    const layout={x:bounds.left,y:bounds.top,cssWidth:bounds.width,cssHeight:bounds.height,
      viewportWidth:window.innerWidth,viewportHeight:window.innerHeight};
    const excluded:{left:number;top:number;right:number;bottom:number}[]=[];
    for(const node of canvas.closest('.hotel-app')?.querySelectorAll('*')??[]) {
      if(node===canvas||node.contains(canvas)||node.matches('.hotel-vignette,.hotel-grain'))continue;
      const style=getComputedStyle(node);
      if(style.display==='none'||style.visibility==='hidden'||style.opacity==='0')continue;
      for(const rect of node.getClientRects()) {
        if(!rect.width||!rect.height)continue;
        // Padding excludes focus outlines, panel borders and short text shadows.
        excluded.push({left:rect.left-bounds.left-10,top:rect.top-bounds.top-10,
          right:rect.right-bounds.left+10,bottom:rect.bottom-bounds.top+10});
      }
    }
    if (!context) return { lost:true,width:0,height:0,...layout,excluded };
    const gl = context as WebGLRenderingContext;
    return {lost:gl.isContextLost(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
      ...layout,excluded};
  });
  const geometry=await inspect();
  expect(geometry.lost, 'WebGL context must remain live').toBe(false);
  expect(geometry.width).toBeGreaterThan(300);
  expect(geometry.height).toBeGreaterThan(200);
  expect(geometry.x,'The canvas must fit the visible viewport').toBeGreaterThanOrEqual(0);
  expect(geometry.y).toBeGreaterThanOrEqual(0);
  expect(geometry.x+geometry.cssWidth).toBeLessThanOrEqual(geometry.viewportWidth+1);
  expect(geometry.y+geometry.cssHeight).toBeLessThanOrEqual(geometry.viewportHeight+1);
  // Capture the actual visible compositor region. Element screenshots add a
  // scrolling/stability wait that consumed the short live round in slow CI.
  // No styles, animations, state, graphics quality or test timeouts are changed.
  const buffer=await page.screenshot({type:'png',scale:'css',clip:{
    x:geometry.x,y:geometry.y,width:geometry.cssWidth,height:geometry.cssHeight,
  }}); // No path or attachment: memory only.
  const after=await inspect();
  expect(after.lost,'WebGL must remain live after compositor capture').toBe(false);
  expect(after.x).toBe(geometry.x);expect(after.y).toBe(geometry.y);
  expect(after.viewportWidth).toBe(geometry.viewportWidth);expect(after.viewportHeight).toBe(geometry.viewportHeight);
  expect(after.cssWidth).toBe(geometry.cssWidth);expect(after.cssHeight).toBe(geometry.cssHeight);
  const image=decodeScenePng(buffer),scaleX=image.width/geometry.cssWidth,scaleY=image.height/geometry.cssHeight;
  // Result panels can change while Chromium captures a frame. Exclude both
  // observed HUD extents so their text cannot contribute to a passing image.
  const excluded=[...geometry.excluded,...after.excluded].map(r=>({left:r.left*scaleX,top:r.top*scaleY,right:r.right*scaleX,bottom:r.bottom*scaleY}));
  const metrics=measureScenePixels(image,excluded);
  expect(scenePixelFailures(metrics),`Unobstructed composited 3D canvas: ${JSON.stringify(metrics)}`).toEqual([]);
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
  await page.getByRole('button', {name:'Я готов. Открывайте!',exact:true}).click({noWaitAfter:true});
  await expect(page.locator(`.controls-${gameId}`)).toBeVisible();
  void sampleHotelFrames(page,gameId);
}

export async function pointOnScene(page: Page, x: number, y: number, audit=false): Promise<void> {
  const canvas=page.locator('.hotel-canvas canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const point={x:box!.x + box!.width * x,y:box!.y + box!.height * y};
  if(audit) {
    const receiver=await canvas.evaluate((canvas,point)=>{
      const hit=document.elementFromPoint(point.x,point.y);
      return {canvas:hit===canvas,tag:hit?.tagName??null,className:hit?.getAttribute('class')??null,
        timer:document.querySelector('.hotel-clock')?.textContent?.trim()??null,
        stage:document.querySelector('.hotel-control-title')?.textContent?.trim()??null};
    },point);
    console.log('Grand Hotel scene click:',JSON.stringify({x,y,...receiver}));
  }
  await page.mouse.click(point.x,point.y);
}
type HotelPointerWindow = Window & {
  __hotelPointerObservations?: Map<string, { events: unknown[]; dispose: () => void }>;
};

export async function clickVisibleGameButton(page: Page, button: Locator): Promise<void> {
  const timeout = test.info().project.use.actionTimeout ?? 10_000;
  const deadline = performance.now() + timeout;
  const id = randomUUID();
  let active = true, prepared = false;
  let expected: unknown = null, delivered: unknown[] | null = null;
  const collect = async () => {
    const events = await page.evaluate(id => {
      const observations = (window as HotelPointerWindow).__hotelPointerObservations;
      const observation = observations?.get(id);
      if (!observation) return null;
      observation.dispose();
      observations!.delete(id);
      return observation.events;
    }, id);
    if (events) delivered = events;
    return events;
  };
  try {
    await test.step('Click a visible Hotel control with a real pointer', async () => {
      try {
        // Inspect one current layout and arm the observer in the same DOM turn.
        // Separate geometry/hit reads race HUD reflow; repeated renderer-frame
        // stabilization can consume a short live input window on software WebGL.
        const pointer = await button.evaluate((element, id) => {
          element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
          const inspect = (x: number, y: number) => {
            const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
            return {
              bounds: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
              visible: element.isConnected && rect.width > 0 && rect.height > 0 && style.visibility === 'visible',
              enabled: element.matches(':enabled') && !element.closest('[inert]'),
              inBounds: x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom,
              hitTarget: element.contains(document.elementFromPoint(x, y)),
            };
          };
          const rect = element.getBoundingClientRect();
          const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          const initial = inspect(point.x, point.y), started = performance.now();
          const events: unknown[] = [];
          const listener = (event: MouseEvent) => events.push({
            ...inspect(event.clientX, event.clientY),
            type: event.type, trusted: event.isTrusted, primary: event.button === 0,
            intendedTarget: event.target instanceof Node && element.contains(event.target),
            targetTag: event.target instanceof Element ? event.target.tagName : null,
            point: { x: event.clientX, y: event.clientY },
            elapsedMs: Math.round(performance.now() - started),
          });
          document.addEventListener('pointerdown', listener, true);
          document.addEventListener('click', listener, true);
          const target = window as HotelPointerWindow;
          target.__hotelPointerObservations ??= new Map();
          target.__hotelPointerObservations.set(id, { events, dispose: () => {
            document.removeEventListener('pointerdown', listener, true);
            document.removeEventListener('click', listener, true);
          } });
          return { ...initial, point, tag: element.tagName };
        }, id, { timeout });
        prepared = true;
        expected = pointer;
        expect(pointer, 'The control is currently visible, enabled and receives the pointer').toMatchObject({
          visible: true, enabled: true, inBounds: true, hitTarget: true,
        });
        // test.step bounds all RPCs but does not cancel its body. A late DOM read
        // must never start new native input after the same action budget expired.
        if (!active || performance.now() >= deadline) throw new Error('Hotel pointer deadline expired before dispatch');
        await page.mouse.click(pointer.point.x, pointer.point.y);
        const events = await collect();
        prepared = false;
        expect(events, 'The intended actionable control receives a trusted primary pointer click').toMatchObject([
          { type: 'pointerdown', intendedTarget: true, trusted: true, primary: true, visible: true, enabled: true, inBounds: true, hitTarget: true },
          { type: 'click', intendedTarget: true, trusted: true, primary: true, visible: true, enabled: true, inBounds: true, hitTarget: true },
        ]);
        expect(performance.now(), 'Input and its evidence stay within the original action budget').toBeLessThan(deadline);
      } finally {
        if (prepared) await collect().catch(() => null);
      }
    }, { timeout });
  } catch (error) {
    active = false;
    // A renderer RPC after a step timeout must not extend the action deadline.
    // Cleanup is best-effort; report only evidence already received in budget.
    if (prepared) void collect().catch(() => null);
    console.log('Grand Hotel pointer failure:', JSON.stringify({ expected, delivered }));
    throw error;
  } finally {
    active = false;
  }
}
/** Observe the actual DOM event target, not just the pre-click hit test.
 * This test-owned handle never reads or changes engine/private state. */
async function fullHouseSceneClick(page: Page, x: number, y: number): Promise<boolean> {
  const observation = await page.locator('.hotel-canvas canvas').evaluateHandle(canvas => {
    const observed = { canvasWhilePlaying: false };
    const listener = (event: MouseEvent) => {
      observed.canvasWhilePlaying = event.target === canvas &&
        !!document.querySelector('.controls-full-house')?.getClientRects().length;
    };
    document.addEventListener('click', listener, { capture: true, once: true });
    return { observed, dispose: () => document.removeEventListener('click', listener, true) };
  });
  try {
    await pointOnScene(page, x, y, true);
    return await observation.evaluate(value => value.observed.canvasWhilePlaying);
  } finally {
    try { await observation.evaluate(value => value.dispose()); }
    finally { await observation.dispose(); }
  }
}

export async function pressFor(page: Page, key: string, milliseconds: number): Promise<void> {
  await page.keyboard.down(key);
  try { await page.waitForTimeout(milliseconds); } finally { await page.keyboard.up(key); }
}
async function clickIfEnabled(button: Locator): Promise<boolean> {
  // Native game buttons may disappear at a phase boundary. Snapshot the
  // enabled state without waiting for a replacement button in the next phase.
  const enabledNow = () => button.evaluateAll(elements => elements.length === 1 && elements[0].matches(':enabled'));
  if (!await button.isVisible() || !await enabledNow()) return false;
  try {
    // Use the suite's ordinary actionability timeout. A custom 1-second limit
    // was shorter than real Chromium's visible/enabled/stable checks in CI.
    await button.click({noWaitAfter:true}); return true;
  } catch(error) {
    // Troupes can die, grapples leave range, and private cues change while the
    // driver is about to click. A no-longer-available choice is not a click
    // failure. A still-visible enabled button that cannot be clicked does fail.
    if(error instanceof Error && error.name==='TimeoutError' &&
      (!await button.isVisible() || !await enabledNow())) return false;
    throw error;
  }
}

async function readBalletSnapshot(page: Page): Promise<BalletSnapshot | null> {
  // One DOM read keeps the programme, countdown and round identity together.
  // Reading them separately can straddle the ordinary 15-second cycle reset.
  return page.evaluate<BalletSnapshot | null>(() => {
    const controls = document.querySelector('.controls-ballet');
    const clock = document.querySelector('.hotel-clock');
    if (!controls?.getClientRects().length || !clock?.getClientRects().length) return null;
    const stageText = controls.querySelector('.hotel-control-title')?.textContent?.trim() ?? '';
    const stage = /^(Выберите до 4 команд|Queue up to 4 moves)/.test(stageText) ? 'plan'
      : /^(Механизм запущен|The machine is running)/.test(stageText) ? 'execute' : null;
    const seconds = clock.textContent?.trim().match(/^(\d+)\s*(?:сек|sec)$/);
    if (!stage || !seconds) return null;
    const heading = document.querySelector('.hotel-match-heading');
    return {
      slots: [...controls.querySelectorAll('.hotel-program-slots span')].map(slot => slot.textContent?.trim() ?? ''),
      remainingSeconds: Number(seconds[1]), stage,
      gameName: heading?.querySelector('h1')?.textContent?.trim() ?? '',
      roundLabel: heading?.querySelector('p:not(.hotel-eyebrow)')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    };
  });
}

/** A deliberately modest player using only DOM-visible instructions and real
 * keyboard/pointer controls. Losing is a valid result. No engine imports, clock
 * injection, storage mutation or network gameplay commands are used here.
 */
export async function playTrial(page: Page, gameId: GameId): Promise<void> {
  const controls = page.locator(`.controls-${gameId}`);
  const game = GAMES.find(game => game.id === gameId)!;
  const deadline = Date.now() + (game.seconds + 8) * 1000;
  let turns = 0, marked = 0, lastBeat = 0, lastRelay = 0, madeFilm = false, filmSceneChecked = false, guessed = false, placed = false;
  let balletCommandsAccepted = 0;
  let fullHouseSelection: Locator | null = null;
  let fullHouseSelected = false, fullHouseCanvasClicks = 0;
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
      // A modest player stops issuing orders near the end. Keep the normal
      // 10-second click limit plus a 2-second margin; the round still runs its
      // full duration and must expose its actual result. No clock is changed.
      const remainingSeconds = () => controls.evaluateAll(elements => {
        const clock = elements[0]?.closest('.hotel-app')?.querySelector('.hotel-clock');
        const text = clock?.getClientRects().length ? clock.textContent?.trim() : '';
        const value = text?.match(/^(\d+)\s*(?:сек|sec)$/)?.[1];
        const seconds = value === undefined ? NaN : Number(value);
        return Number.isInteger(seconds) && seconds > 0 ? seconds : null;
      });
      // React may show the selected class on the next loop. This immediate
      // observation adds no acknowledgement wait near a phase boundary.
      if (fullHouseSelection && await fullHouseSelection.evaluateAll(elements =>
        elements.length === 1 && elements[0].matches('.selected'))) fullHouseSelected = true;
      const troupe = controls.getByRole('button', {name:/^Группа /});
      const troupeCount = await troupe.count();
      if (turns % 8 === 0 && troupeCount && (await remainingSeconds() ?? 0) > 12) {
        const unselectedIndex = await troupe.evaluateAll(elements => elements.findIndex(element => !element.matches('.selected')));
        const button = troupe.nth(!fullHouseSelected && unselectedIndex >= 0
          ? unselectedIndex : Math.floor(turns / 8) % troupeCount);
        if (await clickIfEnabled(button)) {
          fullHouseSelection = button;
          if (await button.evaluateAll(elements => elements.length === 1 && elements[0].matches('.selected'))) fullHouseSelected = true;
          // Selection itself can consume the remaining input window. Recheck
          // the visible clock before starting the separate canvas action.
          if ((await remainingSeconds() ?? 0) > 12 &&
              await fullHouseSceneClick(page, [.43,.5,.57][Math.floor(turns / 8) % 3], .49)) fullHouseCanvasClicks++;
        }
      }
    } else if (gameId === 'chandeliers') {
      const anchors = controls.getByRole('button', {name:/^Люстра /}).and(controls.locator('button:enabled'));
      if (turns % 5 === 0 && await anchors.count()) await clickIfEnabled(anchors.first());
      if (turns % 3 === 0) await pressFor(page, 'ArrowUp', 180);
    } else if (gameId === 'lift') {
      if (turns % 20 === 0) await clickIfEnabled(controls.getByRole('button', {name:`Этаж ${turns % 40 === 0 ? 4 : 0}`,exact:true}));
    } else if (gameId === 'prompter') {
      const cueCard = controls.locator('.hotel-cue-card');
      const cueText = (await cueCard.allTextContents())[0];
      // Relay the cue actually read. The generic card locator can otherwise
      // chase a new actor's cue after its original short window has ended.
      if (cueText && Date.now() - lastRelay > 800 &&
        await clickIfEnabled(cueCard.filter({hasText:cueText}))) lastRelay = Date.now();
      const message = await controls.locator('.hotel-relay-message').allTextContents();
      if (message.some(text => text.includes('Это вам!'))) {
        for (const button of await controls.locator('.hotel-action-row button:not(:disabled)').all()) {
          const label = (await button.allTextContents()).join(' ').trim().toLowerCase();
          if (label && message.some(text => text.toLowerCase().includes(label)) && !label.includes('стоп')) { await clickIfEnabled(button); break; }
        }
      }
    } else if (gameId === 'waltz') {
      const lane = await controls.evaluateAll(elements => {
        const element = elements[0];
        if (!element) return '';
        const line = element.querySelector('.hotel-hit-line')?.getBoundingClientRect();
        if (!line) return '';
        const notes = [...element.querySelectorAll('.hotel-note')].map(note => ({key:note.textContent?.trim() ?? '',distance:Math.abs(note.getBoundingClientRect().bottom-line.top)}));
        const nearest = notes.sort((a,b)=>a.distance-b.distance)[0];
        return nearest && nearest.distance < 12 ? nearest.key : '';
      });
      if ((lane === 'A' || lane === 'D') && Date.now() - lastBeat > 180) { await page.keyboard.press(lane.toLowerCase()); lastBeat = Date.now(); }
    } else if (gameId === 'shadows') {
      // A round may finish after the loop's visibility check. Reading an
      // already removed panel with innerText waits the whole action timeout
      // and misses the real result's ten-second window in a full programme.
      const instruction = (await controls.allTextContents()).join(' ');
      if (!instruction) break;
      if (!instruction.includes('Силуэт укрыт') && turns % 3 === 0) await pressFor(page, turns % 12 < 6 ? 'ArrowRight' : 'ArrowLeft', 130);
      if (turns < 5) await pressFor(page, 'ArrowDown', 140);
    } else if (gameId === 'billiards') {
      if (turns % 4 === 0) await pressFor(page, turns % 8 === 0 ? 'ArrowLeft' : 'ArrowRight', 160);
      if (turns % 12 === 0) await pressFor(page, 'Space', 250);
    } else if (gameId === 'ballet') {
      const sequence = [
        {button:/Шаг$/, slot:'Шаг'},
        {button:'Прыжок', slot:'Прыгать'},
        {button:/Влево$/, slot:'Повернуть налево'},
        {button:'Пауза', slot:'Пауза'},
      ];
      const before = await readBalletSnapshot(page);
      if (balletCommandsAccepted === 0 && before?.stage === 'plan' && balletCycle(before, game.seconds) !== null) {
        const next = before.slots.findIndex(value => value === '·');
        if (next >= 0) {
          const {button: buttonName, slot: chosen} = sequence[next];
          const button = controls.getByRole('button', {name:buttonName,exact:true});
          if (await button.isVisible() && await button.evaluateAll(elements => elements.length === 1 && elements[0].matches(':enabled'))) {
            let acknowledgedAfterTimeout = false;
            try {
              await button.click();
            } catch (error) {
              if (!(error instanceof Error && error.name === 'TimeoutError')) throw error;
              // A click can be delivered before Chromium acknowledges it. Read
              // the visible result once; never retry the command or wait longer.
              const after = await readBalletSnapshot(page);
              if (!balletCommandAcknowledged(before, after, chosen, game.seconds)) throw error;
              acknowledgedAfterTimeout = true;
              console.log('Grand Hotel ballet command acknowledged after click timeout:', JSON.stringify({before,after,chosen}));
            }
            if (!acknowledgedAfterTimeout) {
              // An ordinary successful click can precede React's next render.
              await expect.poll(async () => balletCommandAcknowledged(before, await readBalletSnapshot(page), chosen, game.seconds), {
                message: 'The visible programme and cycle must acknowledge exactly one chosen command',
              }).toBe(true);
            }
            balletCommandsAccepted++;
          }
        }
      }
    } else if (gameId === 'banquet') {
      // Leave the final five-second placement lock plus the normal ten-second
      // click limit and a two-second margin. The round still runs for 40 seconds.
      const placementWindow = () => controls.evaluateAll(elements => {
        const panel = elements[0];
        const clock = panel?.closest('.hotel-app')?.querySelector('.hotel-clock');
        if (!panel?.getClientRects().length || !clock?.getClientRects().length) return false;
        const value = clock.textContent?.trim().match(/^(\d+)\s*(?:сек|sec)$/)?.[1];
        const seconds = value === undefined ? NaN : Number(value);
        return Number.isInteger(seconds) && seconds > 17 && seconds <= 40;
      });
      if (turns % 5 === 0 && await placementWindow()) {
        const dish = controls.getByRole('button', {name:placed ? /^Чашка / : /^Тарелка /});
        if (await clickIfEnabled(dish)) {
          const count=dish.locator('strong');
          const inventory=await count.allTextContents();
          if (!inventory.length && await page.locator('.hotel-results').isVisible()) break;
          expect(inventory, 'A live selected dish must expose its inventory').toHaveLength(1);
          const before=Number(inventory[0]);
          // Selection can consume the input window; recheck before placing.
          if (await placementWindow()) {
            // .60 is inside player 0's sector. The previous initial .54 click
            // projected inside the forbidden central radius, so it was invalid.
            await pointOnScene(page, .5, [.60,.57,.63][Math.floor(turns / 5) % 3],true);
            await expect(count,'A valid scene placement consumes exactly one item from the visible inventory').toHaveText(String(before-1));
            placed=true;
          }
        }
      }
    } else if (gameId === 'silent-cinema') {
      if (await controls.locator('.hotel-cinema-prompt').isVisible() && !madeFilm) {
        // A short authored attempt; it need not solve the randomly assigned prompt.
        await clickVisibleGameButton(page,controls.getByRole('button', {name:'Зонт',exact:true}));
        await clickVisibleGameButton(page,controls.getByRole('button', {name:'Рыба',exact:true}));
        for (const gesture of ['Прыгать','Ловить рыбу'])
          await clickVisibleGameButton(page,controls.getByRole('button', {name:gesture,exact:true}));
        await expect(controls.locator('.hotel-film-timeline span')).toHaveText(['Прыгать','Ловить рыбу','·','·']);
        madeFilm = true;
      }
      if (!guessed && await controls.getByRole('textbox', {name:'Ответ к фильму'}).isVisible()) {
        await clickVisibleGameButton(page,controls.getByRole('textbox', {name:'Ответ к фильму'}));
        await page.keyboard.insertText('Ловит рыбу зонтом');
        await page.keyboard.press('Enter');
        await expect(controls).toContainText(/Попыток осталось: 3|Угадано!/);
        guessed = true;
      }
    }
    } catch (error) {
      // An input can cross the natural end of a round. Only that observed
      // transition is harmless; missing controls or errors during play fail.
      if (!await page.locator('.hotel-results').isVisible()) throw error;
    }
    // This graphical gate must remain outside the natural-transition catch:
    // a screenshot failure is never accepted just because results appeared.
    if (gameId === 'silent-cinema' && madeFilm && !filmSceneChecked) {
      await expect(controls, 'The authored film is inspected during the live round').toBeVisible();
      await expectRenderedScene(page);
      filmSceneChecked = true;
    }
    turns++;
    await page.waitForTimeout(gameId === 'waltz' ? 45 : 150);
  }
  await expect(page.locator('.hotel-results'), 'A real round must reach its results without forcing an outcome').toBeVisible();
  if (gameId === 'second-take') expect(marked, 'The test attempted visible answers').toBeGreaterThan(0);
  if (gameId === 'full-house') {
    expect(fullHouseSelected, 'Each Full House round must show a selected troupe after an ordinary selection click').toBe(true);
    expect(fullHouseCanvasClicks, 'Each Full House round must receive a real canvas click while playing; this does not prove order acceptance').toBeGreaterThan(0);
  }
  if (gameId === 'ballet') expect(balletCommandsAccepted, 'Each ballet round must visibly accept at least one command').toBeGreaterThan(0);
  if (gameId === 'banquet') expect(placed, 'A real scene click must consume one item from the visible inventory').toBe(true);
  if (gameId === 'silent-cinema') { expect(madeFilm).toBe(true); expect(filmSceneChecked).toBe(true); expect(guessed).toBe(true); }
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
