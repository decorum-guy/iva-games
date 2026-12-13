import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { GAMES } from '../src/catalog';
import {
  accountFixture, auditPage, beginTrial, clickVisibleGameButton, expectRenderedScene, finishEvening,
  hotelDiagnostics, login, observeViews, playTrial, post, sampleHotelFrames, selectOnlyGame,
} from './helpers';

test.afterEach(async({browser},testInfo)=>{
  if(testInfo.status===testInfo.expectedStatus) return;
  for(const context of browser.contexts()) for(const page of context.pages())
    console.log('Grand Hotel failure DOM:',JSON.stringify(await hotelDiagnostics(page)));
});

/** These tests run the production portal bundle and real platform server. The
 * catalogue import supplies test names/durations, never authoritative state.
 */
for (const game of GAMES) {
  test(`guest: ${game.name.en} — visible controls, real round, results and replay`, async ({ page }) => {
    const audit = auditPage(page);
    await beginTrial(page, game.id);
    // Ballet has an eight-second planning window; Banquet has a placement
    // lock near the end. Probe their rendered scenes after real input.
    if (!['silent-cinema','ballet','banquet'].includes(game.id)) await expectRenderedScene(page);
    await playTrial(page, game.id);
    await expectRenderedScene(page);
    await finishEvening(page);
    await expect(page.locator('.hotel-results')).not.toContainText(/NaN|Infinity|undefined/);
    if (!game.cooperative) {
      const points = await page.locator('.hotel-scoreboard li strong').allTextContents();
      expect(points.length, 'The real human and computer guests have scores').toBeGreaterThanOrEqual(2);
      for (const point of points) expect(Number.isFinite(Number.parseFloat(point))).toBe(true);
    }
    if (game.id === 'second-take') {
      // Ready can enter a non-ticking final phase. Reload must retain that
      // actual completed evening rather than restore its previous result.
      await page.reload();
      await page.getByRole('button', { name:'Продолжить сохранённый вечер', exact:true }).click();
      await expect(page.locator('.hotel-results')).toBeVisible();
      // Do not retry for the automatic ten-second result transition: inspect
      // the phase that was actually restored.
      expect(await page.locator('.hotel-results .hotel-eyebrow').innerText()).toBe('НАСТУПИЛО УТРО');
      await expectRenderedScene(page);
    }
    // No assertion assumes that this modest player wins or that a cooperative
    // round succeeds. Both genuine outcomes must have a functioning next step.
    await page.getByRole('button', { name:'Ещё один вечер', exact:true }).click();
    await expect(page.getByRole('button', { name:'Я готов. Открывайте!', exact:true })).toBeVisible();
    await leavePractice(page);
    audit.assertClean();
  });
}

async function leavePractice(page:Page):Promise<void> {
  await page.getByRole('button', {name:'Выйти в меню', exact:true}).click();
  const confirm = page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Покинуть сцену?',exact:true})});
  await confirm.getByRole('button',{name:'Выйти',exact:true}).click();
  await expect(page.getByRole('button',{name:'Начать вечер',exact:true})).toBeVisible();
}

async function secondsRemaining(page:Page):Promise<number> {
  return Number.parseInt(await page.getByLabel('Осталось секунд',{exact:true}).innerText(),10);
}

test('guest: programme validation, modal keyboard focus, real pause and saved-round reload', async ({page}) => {
  const audit = auditPage(page);
  await page.goto('/grand-hotel');
  await expectRenderedScene(page);
  void sampleHotelFrames(page,'programme-menu');
  await page.getByRole('button',{name:'Начать вечер',exact:true}).click();
  const programme = page.getByRole('dialog',{name:'Программа вечера',exact:true});
  await expect(programme.locator('.hotel-programme-total')).toContainText('12 испытаний · 32 раунда');
  await programme.getByLabel(/^Компьютерные гости/).selectOption('1');
  await selectOnlyGame(programme,'lift');
  const rounds = programme.getByRole('spinbutton',{name:'Раунды: Лифт без страховки',exact:true});
  await rounds.fill('2.5');
  await expect(rounds).toHaveValue('2');
  await rounds.fill('1');
  const chosen = programme.locator('.hotel-programme-row.chosen').getByRole('checkbox');
  await chosen.uncheck();
  await expect(programme.getByRole('alert')).toHaveText('Выберите хотя бы одно испытание.');
  await expect(programme.getByRole('button',{name:'Заселиться',exact:true})).toBeDisabled();
  await programme.locator('.hotel-programme-row').filter({hasText:'Лифт без страховки'}).getByRole('checkbox').check();
  await rounds.fill('1');
  await programme.getByRole('button',{name:'Заселиться',exact:true}).click();
  await page.getByRole('button',{name:'Я готов. Открывайте!',exact:true}).click();
  await page.getByRole('button',{name:'Этаж 4',exact:true}).click({noWaitAfter:true});
  await expect.poll(()=>secondsRemaining(page)).toBeLessThanOrEqual(51);

  const settingsButton = page.getByRole('button',{name:'Настройки',exact:true});
  await settingsButton.click();
  const options = page.getByRole('dialog',{name:'Настройки отеля',exact:true});
  const close = options.getByRole('button',{name:'Закрыть',exact:true});
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(options.getByRole('button',{name:'Готово',exact:true})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await options.getByLabel(/^Детализация/).selectOption('low');
  await options.getByLabel('Меньше движения и вспышек',{exact:true}).check();
  await options.getByLabel('Музыка и звуки',{exact:true}).uncheck();
  await options.getByRole('button',{name:'Готово',exact:true}).click();
  await expect(settingsButton).toBeFocused();
  await expectRenderedScene(page);
  await settingsButton.click();
  await options.getByRole('button',{name:'Поставить тренировку на паузу',exact:true}).click();
  await expect(page.locator('.hotel-pause-overlay')).toBeVisible();
  const paused = await secondsRemaining(page);
  await page.waitForTimeout(1250); // Real time: this verifies pause, not a test clock.
  expect(await secondsRemaining(page)).toBe(paused);
  await page.reload();
  await expect(page.getByRole('button',{name:'Продолжить сохранённый вечер',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Продолжить сохранённый вечер',exact:true}).click();
  await expect(page.locator('.controls-lift')).toBeVisible();
  const resumed = await secondsRemaining(page);
  expect(resumed, 'Resume must not restart a fresh 55-second round').toBeLessThanOrEqual(paused+1);
  expect(resumed, 'Reload must not consume offline time').toBeGreaterThanOrEqual(paused-1);
  await settingsButton.click();
  await expect(options.getByLabel(/^Детализация/)).toHaveValue('low');
  await expect(options.getByLabel('Меньше движения и вспышек',{exact:true})).toBeChecked();
  await expect(options.getByLabel('Музыка и звуки',{exact:true})).not.toBeChecked();
  await options.getByLabel(/^Язык/).selectOption('en');
  await expect(page).toHaveTitle('Grand Hotel: Until Morning · Iva Games');
  await page.getByRole('dialog',{name:'Hotel settings',exact:true}).getByLabel(/^Language/).selectOption('ru');
  await options.getByRole('button',{name:'Готово',exact:true}).click();
  await leavePractice(page);
  audit.assertClean();
});

test.describe('narrow touch viewport',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('menu and programme remain reachable with real WebGL',async({page})=>{
    const audit = auditPage(page);
    await page.goto('/grand-hotel');
    await expectRenderedScene(page);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
    await page.getByRole('button',{name:'Начать вечер',exact:true}).tap();
    const programme=page.getByRole('dialog',{name:'Программа вечера',exact:true});
    await selectOnlyGame(programme,'ballet');
    await programme.getByLabel(/^Компьютерные гости/).selectOption('1');
    await programme.getByRole('button',{name:'Заселиться',exact:true}).tap();
    await page.getByRole('button',{name:'Я готов. Открывайте!',exact:true}).tap();
    const controls=page.locator('.controls-ballet');
    await controls.getByRole('button',{name:/Шаг$/}).tap();
    await expect(controls.locator('.hotel-program-slots span').first()).toHaveText('Шаг');
    await controls.getByRole('button',{name:'Отменить',exact:true}).tap();
    await expect(controls.locator('.hotel-program-slots span').first()).toHaveText('·');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
    await leavePractice(page);
    audit.assertClean();
  });
});

test('online: two independent accounts, invitation, bot, readiness, reconnect and shared final result',async({browser,baseURL})=>{
  test.setTimeout(150_000);
  const origin=new URL(baseURL!).origin;
  const alice=await accountFixture(origin,'alice'),boris=await accountFixture(origin,'boris');
  const friend=await post(alice.http,origin,'/friend-requests',{playerId:boris.playerId});
  await post(boris.http,origin,`/friend-requests/${friend.requestId}/accept`,{});
  const aContext=await browser.newContext({baseURL:origin,viewport:{width:1366,height:900}});
  const bContext=await browser.newContext({baseURL:origin,viewport:{width:1366,height:900}});
  let completed=false;
  try {
    const a=await aContext.newPage();
    let b=await bContext.newPage();
    const auditA=auditPage(a), auditsB=[auditPage(b)];
    const aViews=observeViews(a);
    let bViews=observeViews(b);
    await Promise.all([login(a,alice),login(b,boris)]);
    await a.getByRole('button',{name:'Создать комнату',exact:true}).first().click();
    const create=a.getByRole('dialog',{name:'Новая комната',exact:true});
    await expect(create.getByLabel(/^Игра/).locator('option[value="grand-hotel"]')).toHaveCount(0);
    await a.keyboard.press('Escape');
    // Simulate an existing unlisted room, then use its normal settings and invitation UI.
    const {room}=await post(alice.http,origin,'/rooms',{gameId:'grand-hotel',capacity:4});
    await a.goto('/rooms/'+(room as {roomId:string}).roomId);
    await a.getByRole('button',{name:'Настройки комнаты',exact:true}).click();
    const settings=a.getByRole('dialog',{name:'Настройки комнаты',exact:true});
    await settings.getByLabel('Название',{exact:true}).fill('Grand Hotel isolated browser evening');
    await settings.getByLabel(/^Мест за столом/).selectOption('3');
    await selectOnlyGame(settings,'lift');
    await settings.getByRole('button',{name:'Сохранить',exact:true}).click();
    await expect(settings).toBeHidden();
    await expect(a).toHaveURL(/\/rooms\/[^/]+$/);
    const roomURL=a.url();
    await a.getByRole('button',{name:'Пригласить',exact:true}).click();
    const invite=a.getByRole('dialog',{name:'Пригласить друзей',exact:true});
    await expect(invite).toContainText(boris.displayName);
    await invite.getByRole('button',{name:'Пригласить',exact:true}).click();
    await expect(invite.getByRole('button',{name:'Пригласить',exact:true})).toBeHidden();
    await invite.getByRole('button',{name:'Закрыть',exact:true}).click();
    await a.getByLabel('Сложность бота',{exact:true}).selectOption('normal');
    await a.locator('.add-bot').getByRole('button',{name:'Добавить',exact:true}).click();
    await expect(a.locator('.seat-row').filter({hasText:'Бот /'})).toHaveCount(1);
    await b.goto('/invitations');
    const invitation=b.locator('.invitation-card').filter({hasText:'Grand Hotel isolated browser evening'});
    await invitation.getByRole('button',{name:'Принять',exact:true}).click();
    await invitation.getByRole('button',{name:'Войти в комнату',exact:true}).click();
    await expect(b).toHaveURL(roomURL);
    // The host's room polls independently. B reaching the room does not mean
    // A has received the roster revision created by the join. A person first
    // sees the new guest, then confirms readiness for that roster/settings.
    await expect(a.locator('.seat-row').filter({hasText:boris.displayName})).toBeVisible();
    await expect(a.locator('.room-heading')).toContainText('3/3 участников');
    // Ready flags do not change the roster/settings revision.
    await a.getByRole('button',{name:'Я готов',exact:true}).click();
    await expect(a.getByRole('button',{name:'Пока не готов',exact:true})).toBeVisible();
    await b.getByRole('button',{name:'Я готов',exact:true}).click();
    await expect(a.getByRole('button',{name:'Открыть отель',exact:true})).toBeEnabled();
    await a.getByRole('button',{name:'Открыть отель',exact:true}).click();
    await Promise.all([a,b].map(async page=>{
      await expect(page.locator('.hotel-room-status')).toHaveText('Вместе в отеле');
      await expect(page.locator('.hotel-match-heading h1')).toHaveText('Лифт без страховки');
      await expectRenderedScene(page);
    }));
    // One guest cannot skip the other human's briefing.
    await a.getByRole('button',{name:'Я готов. Открывайте!',exact:true}).click();
    await expect(a.getByRole('button',{name:'Ждём остальных…',exact:true})).toBeDisabled();
    await expect(b.getByRole('button',{name:'Я готов. Открывайте!',exact:true})).toBeEnabled();
    await b.getByRole('button',{name:'Я готов. Открывайте!',exact:true}).click();
    await Promise.all([a,b].map(page=>expect(page.locator('.controls-lift')).toBeVisible()));
    void sampleHotelFrames(a,'online-alice');
    void sampleHotelFrames(b,'online-boris');
    await expect.poll(()=>aViews.latest()?.phase).toBe('playing');
    await expect.poll(()=>bViews.latest()?.phase).toBe('playing');
    const seatA=aViews.latest()!.you,seatB=bViews.latest()!.you;
    const floorA=a.getByRole('button',{name:'Этаж 4',exact:true});
    const floorB=b.getByRole('button',{name:'Этаж 2',exact:true});
    await Promise.all([
      clickVisibleGameButton(a,floorA),
      clickVisibleGameButton(b,floorB),
    ]);
    await expect.poll(()=>aViews.latest()?.arena.players.find(p=>p.id===seatA)?.data.target).toBe(4);
    await expect.poll(()=>bViews.latest()?.arena.players.find(p=>p.id===seatB)?.data.target).toBe(2);
    await expect(a.getByRole('button',{name:'Этаж 4',exact:true})).toHaveClass(/selected/);
    await expect(b.getByRole('button',{name:'Этаж 2',exact:true})).toHaveClass(/selected/);
    expect(seatA).not.toBe(seatB);
    expect(aViews.latest()!.roster).toHaveLength(3);
    expect(aViews.latest()!.roster.filter(p=>p.controller.kind==='bot')).toHaveLength(1);
    expect(aViews.latest()!.arena.seed).toBe(0);
    expect(aViews.latest()!.arena.secrets).toEqual({});

    // Closing the real tab closes its actual socket. A fresh tab uses only the
    // normal persisted login cookie; no session or game state is injected.
    const beforeReconnect=bViews.latest()!;
    await b.close();
    b=await bContext.newPage();
    auditsB.push(auditPage(b));
    bViews=observeViews(b);
    await b.goto(roomURL);
    // The wire snapshot is authoritative and can precede React's visible
    // status update on a slow software renderer. Check both in that order.
    await expect.poll(()=>bViews.latest()?.phase).toBe('playing');
    await expect(b.locator('.hotel-room-status')).toHaveText('Вместе в отеле');
    expect(bViews.latest()!.you).toBe(seatB);
    expect(bViews.latest()!.tick).toBeGreaterThanOrEqual(beforeReconnect.tick);
    expect(bViews.latest()!.arena.elapsed).toBeGreaterThanOrEqual(beforeReconnect.arena.elapsed);
    await expectRenderedScene(b);
    const beforeReload=aViews.latest()!;
    await a.reload();
    await expect(a.locator('.hotel-room-status')).toHaveText('Вместе в отеле');
    await expect.poll(()=>aViews.latest()?.tick ?? 0).toBeGreaterThan(beforeReload.tick);
    expect(aViews.latest()!.you).toBe(seatA);
    expect(aViews.latest()!.arena.elapsed).toBeGreaterThanOrEqual(beforeReload.arena.elapsed);
    await playTrial(a,'lift');
    await expect(b.locator('.hotel-results')).toBeVisible();
    for(let transition=0;transition<3;transition++) {
      if(aViews.latest()?.phase==='finished'&&bViews.latest()?.phase==='finished') break;
      const previousA=aViews.latest()!.phaseId,previousB=bViews.latest()!.phaseId;
      for(const page of [a,b]) {
        const next=page.locator('.hotel-results').getByRole('button',{name:'Продолжить',exact:true});
        if(await next.isVisible()&&await next.isEnabled()) await next.click();
      }
      // Wait for the authoritative phase change rather than queuing another
      // ready click on the previous result panel.
      await expect.poll(()=>aViews.latest()?.phase==='finished'||aViews.latest()?.phaseId!==previousA).toBe(true);
      await expect.poll(()=>bViews.latest()?.phase==='finished'||bViews.latest()?.phaseId!==previousB).toBe(true);
    }
    await Promise.all([a,b].map(page=>expect(page.locator('.hotel-results .hotel-eyebrow')).toHaveText('НАСТУПИЛО УТРО')));
    await expect.poll(()=>aViews.latest()?.phase).toBe('finished');
    await expect.poll(()=>bViews.latest()?.phase).toBe('finished');
    expect(aViews.latest()!.results).toEqual(bViews.latest()!.results);
    expect(aViews.latest()!.scores).toEqual(bViews.latest()!.scores);
    expect(aViews.latest()!.results).toHaveLength(1);
    expect(Object.values(aViews.latest()!.scores).every(Number.isFinite)).toBe(true);
    await Promise.all([a,b].map(async page=>{
      await page.getByRole('button',{name:'К комнатам',exact:true}).click();
      await expect(page.getByRole('heading',{name:'Мои комнаты',exact:true})).toBeVisible();
    }));
    auditA.assertClean();
    for(const audit of auditsB) audit.assertClean();
    completed=true;
  } finally {
    if(!completed) for(const context of [aContext,bContext]) for(const page of context.pages())
      console.log('Grand Hotel online failure DOM:',JSON.stringify(await hotelDiagnostics(page)));
    await Promise.all([aContext.close(),bContext.close(),alice.http.dispose(),boris.http.dispose()]);
  }
});

test('the trial door stays in reach and a rehearsal cannot overwrite the evening', async ({ page }) => {
  const saved = () => page.evaluate(() => localStorage.getItem('iva-grand-hotel:practice:v1'));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/grand-hotel');
  await page.getByRole('button', { name: 'Попробовать испытание' }).click();
  const ready = page.getByRole('button', { name: 'Я готов. Открывайте!' });
  await expect(ready).toBeVisible();
  const before = await saved();
  expect(before).toBeTruthy();
  for (const [width, height] of [[1366,768],[390,700],[844,390]]) {
    await page.setViewportSize({ width, height });
    await expect(ready).toBeInViewport({ ratio: 1 });
    await page.locator('.hotel-brief-copy summary').click();
    await expect(ready).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Репетиция без очков' }).click();
    await expect(page.locator('.hotel-clock')).toBeVisible();
    await expect.poll(() => page.locator('.hotel-clock').innerText()).not.toMatch(/^45\s/);
    expect(await saved()).toBe(before);
    await page.getByRole('button', { name: 'Закончить репетицию' }).click();
    await expect(ready).toBeVisible();
    expect(await saved()).toBe(before);
  }
  await ready.click();
  await expect(page.locator('.hotel-clock')).toBeVisible();
  expect(JSON.parse((await saved())!).phase).toBe('playing');
});
