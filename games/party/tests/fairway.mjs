import assert from 'node:assert/strict'

// Both profiles and the built server belong to the isolated local room test.
export async function fairway({browser, baseURL, host, visit, button}) {
  const guest = await browser.newContext({baseURL, viewport:{width:360,height:640}, isMobile:true, hasTouch:true})
  const a = await visit(host), b = await visit(guest)
  const card = a.locator('article.game-blind-fairway')
  try {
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
    await button(a,'Ссылка для гостей').click()
    await button(a,'Скопировать ссылку').click()
    await a.getByText('Ссылка скопирована',{exact:true}).waitFor()
    const link = await a.evaluate(()=>navigator.clipboard.readText())
    assert(link.startsWith(baseURL+'/join#'))
    await a.keyboard.press('Escape')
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
    const start = async () => {
      await button(b,'Я готов').tap()
      await button(a,'Я готов').click()
      await button(a,'Начать игру').click()
      for(const page of [a,b]) await page.locator('[data-rev][data-phase]').waitFor()
      return (await snapshot()).matchId
    }
    const match = await start()
    const revision = async p => Number(await p.locator('[data-rev][data-phase]').getAttribute('data-rev'))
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
    assert.notEqual(await start(),match)
    console.log('Fairway · bilingual card, cover, private link, two turns, reconnect, resignation, rematch passed')
  } finally {await a.close(); await guest.close()}
}
