import assert from 'node:assert/strict'

// Both profiles and the built server belong to the isolated local room test.
export async function fairway({browser, baseURL, host, visit, button}) {
  const guest = await browser.newContext({baseURL, viewport:{width:360,height:640}, isMobile:true, hasTouch:true})
  const a = await visit(host), b = await visit(guest)
  const card = a.locator('article.game-blind-fairway')
  try {
    const trial = await browser.newContext({baseURL, viewport:{width:360,height:640}, isMobile:true, hasTouch:true})
    try {
      const guestPage = await visit(trial)
      const writes = []
      guestPage.on('request', r => {
        if (r.method() !== 'GET' || r.url().includes('/rooms/')) writes.push(r.method())
      })
      await guestPage.goto('/games')
      const demo = guestPage.locator('article.game-blind-fairway')
      await button(demo,'Пробный ход').tap()
      const d = guestPage.getByRole('dialog')
      await d.getByText(/Сбейте последние/).waitFor()
      await button(d,'Закрыть').tap()
      await button(guestPage,'EN').tap()
      await button(demo,'Practice').tap()
      await button(d,'+2 salt').tap()
      await button(d,'Discord · Rush').tap()
      await d.locator('[data-lane="1"]').tap()
      await d.getByRole('button',{name:/^Play/}).tap()
      await button(d,'End turn').tap()
      await d.getByText('−2 ♥',{exact:true}).waitFor()
      await button(d,'Next').tap()
      await d.locator('.bf-held small').getByText('Rush',{exact:true}).waitFor()
      assert(await d.evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight))
      await guestPage.keyboard.press('Escape')
      await d.waitFor({state:'hidden'})
      assert.equal(guestPage.url(),baseURL+'/games')
      assert.deepEqual(writes,[])
    } finally { await trial.close() }
    await a.goto('/games')
    await card.waitFor()
    assert.equal(await card.count(),1)
    assert.match(await card.innerText(), /четырёх линиях[^]*пожертвовать[^]*две схватки/i)
    const cover = card.locator('.library-game-cover img')
    await cover.scrollIntoViewIfNeeded()
    await cover.evaluate(img => img.decode())
    assert(await cover.evaluate(img => img.naturalWidth > 0))
    await button(a,'EN').click()
    await button(card,'Gather a table').waitFor()
    assert.match(await card.innerText(), /four lanes[^]*sacrifice[^]*two fights/i)
    await button(a,'RU').click()
    await button(card,'Собрать стол').click()
    await button(a.getByRole('dialog'),'Создать комнату').press('Enter')
    await button(a,'Скопировать ссылку').click()
    await a.getByText('Ссылка скопирована',{exact:true}).waitFor()
    const link = await a.evaluate(()=>navigator.clipboard.readText())
    assert(link.startsWith(baseURL+'/join#'))
    const room = new URL(a.url()).pathname
    assert.match(room,/^\/rooms\//)
    const snapshot = async () => (await (await a.request.get('/api/platform/v1'+room)).json()).room
    assert.equal((await snapshot()).capacity,2)
    assert.deepEqual(await guest.cookies(),[])
    await b.goto(link)
    await b.getByLabel('Ваше имя').fill('Луна')
    await button(b,'Войти гостем').tap()
    await b.waitForURL(baseURL+room)
    assert.equal(await button(b,'Ссылка для гостей').count(),0)
    assert.equal(await button(b,'Скопировать ссылку').count(),0)
    const start = async () => {
      await button(b,'Я готов').tap()
      // The host's command includes the room revision shown on their screen.
      // Wait until the guest's ready event has actually reached that screen.
      await a.locator('.seat-row').filter({hasText:'Луна'}).locator('.ready-status.is-ready').waitFor()
      await button(a,'Я готов').click()
      await button(a,'Начать игру').click()
      for(const page of [a,b]) await page.locator('[data-rev][data-phase]').waitFor()
      return (await snapshot()).matchId
    }
    const match = await start()
    const revision = async p => Number(await p.locator('[data-rev][data-phase]').getAttribute('data-rev'))
    const practice = async (p, touch) => {
      const before = await revision(p)
      const tap = async l => touch ? l.tap() : l.press('Enter')
      await tap(button(p,'Урок'))
      const d = p.getByRole('dialog')
      const pick = label => tap(button(d,label))
      const lane = n => tap(d.locator('[data-lane="'+n+'"]'))
      const play = async () => {
        await tap(d.getByRole('button',{name:/^Играть/}))
        await pick('Завершить ход')
      }
      const discord = () => pick('Раздор · Рывок')
      await pick('Добор +2')
      await d.getByText(/Карты пришли/).waitFor()
      await pick('Повторить')
      await pick('+2 соли')
      await discord()
      await lane(0)
      await play()
      await d.getByText(/перехватил/).waitFor()
      await pick('Повторить')
      await pick('+2 соли')
      await discord()
      await lane(1)
      await play()
      await pick('Дальше')
      await pick('Искра · Приманка')
      await lane(3)
      await play()
      await d.getByText(/Без рывка/).waitFor()
      await pick('Повторить')
      await discord()
      await lane(3)
      await play()
      await pick('Дальше')
      await discord()
      await lane(2)
      await lane(0)
      await play()
      await d.getByText(/нанёс все 4/).waitFor()
      await pick('К столу')
      await d.waitFor({state:'hidden'})
      assert.equal(await revision(p),before)
      await tap(button(p,'Урок'))
      await tap(button(d,'Закрыть'))
      assert.equal(await revision(p),before)
    }
    await practice(a,false)
    await practice(b,true)
    const played = new Set()
    for(let i=0;i<4;i++) {
      const current = await revision(a)
      const player = await a.locator('[data-mine="true"]').count() ? a : b
      const action = player.locator('[data-act="salt"]:enabled,[data-act="end"]:enabled').first()
      if(player===a) await action.press('Enter')
      else await action.tap()
      for(const p of [a,b]) await p.waitForFunction(prev=>Number(document.querySelector('[data-rev][data-phase]')?.dataset.rev)>prev,current)
      assert.equal(await revision(a),await revision(b))
      played.add(player)
    }
    assert.equal(played.size,2)
    await guest.setOffline(true)
    await b.waitForTimeout(1800)
    await guest.setOffline(false)
    await b.reload()
    await b.locator('[data-rev][data-phase]').waitFor()
    assert.equal(await revision(a),await revision(b))
    await button(b,'Меню').tap()
    await button(b,'Сдаться').tap()
    await b.locator('[data-act="resign"]').tap()
    await b.getByText('Партия завершена сдачей',{exact:true}).waitFor()
    await button(a,'Реванш в комнате').click()
    const rematch = await start()
    assert.notEqual(rematch,match)
    // Play back one deterministic, local-only turn through the built renderer.
    // The test server and both players have already completed the real rematch flow.
    const {create,choose,view,unit} = await import('../../blind-fairway/src/rules.ts')
    const zero = () => 0
    const model = create(['A','B'],zero)
    model.turn = 17
    model.players[0].row = [0,0,1,8].map(id => ({...unit(id),fresh:false}))
    model.players[1].row = [null,null,unit(1),unit(0)]
    model.players[1].hp = 3
    model.revision = await revision(a) + 1
    assert(choose(model,0,{kind:'salt'},zero))
    const preview = async () => {
      await a.evaluate(()=>window.dispatchEvent(new Event('online')))
      await a.locator('[data-rev="'+model.revision+'"]').waitFor()
    }
    await a.route('**'+room+'/match',route=>route.fulfill({json:{view:view(model,0,rematch)}}))
    await preview()
    const history = a.locator('.bf-event')
    await history.evaluate(el=>{
      window.fairwayFrames = []
      new MutationObserver(()=>window.fairwayFrames.push(el.textContent)).observe(el,{subtree:true,characterData:true,childList:true})
    })
    assert(choose(model,0,{kind:'end'},zero))
    await preview()
    await a.waitForFunction(()=>window.fairwayFrames.some(s=>s.includes('Прорыв')) && window.fairwayFrames.at(-1)?.includes('Схватка выиграна'))
    const frames = await a.evaluate(()=>window.fairwayFrames)
    let offset = 0
    for (const fragment of ['I · Искра','II · Искра','III · Звонарь','IV ·','Прорыв','Схватка выиграна']) {
      const n = frames.findIndex((text,k) => k >= offset && text.includes(fragment))
      assert(n >= offset,JSON.stringify(frames))
      offset = n+1
    }

    console.log('Fairway · anonymous RU/EN practice, three puzzles in two clients, cover, private link, two turns, reconnect, resignation, rematch, six-event rendering passed')
  } finally {await a.close(); await guest.close()}
}
