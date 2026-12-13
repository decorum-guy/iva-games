import { chromium } from 'playwright'
import { readFile, readdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
// Run only against our own loopback child. Real accounts and delivery transports stay out of this check.
const socket = createServer()
await new Promise((r) => socket.listen(0, '127.0.0.1', r))
const port = String(socket.address().port)
await new Promise((r) => socket.close(r))
const baseURL = 'http://127.0.0.1:' + port,
  folder = (await mkdtemp(join(tmpdir(), 'iva-party-browser-'))) + '/'
const url = '/api/platform/v1'
const browser = await chromium.launch({ channel: process.env.IVA_BROWSER || undefined, headless: true,
  args:process.argv.includes('--more')?['--enable-unsafe-swiftshader']:[] })
const history = process.argv.includes('--archive')
// The clock offset is local to this disposable server, including its sweeper.
const clock = "import {existsSync} from 'node:fs'; const now=Date.now; Date.now=()=>now()+(existsSync(process.env.TEST_JUMP)?660000:0)"
const observe = process.argv.includes('--garage') || process.argv.includes('--more')
const child = spawn(process.execPath, [
  ...(observe?['--import=./scripts/room-socket-probe.mjs']:[]),
  ...(history?['--import=data:text/javascript,'+encodeURIComponent(clock)]:[]),'dist-platform/main.js'], {
  env: {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
    NODE_ENV: 'development',
    PLATFORM_HOST: '127.0.0.1',
    TEST_JUMP:folder+'jump',
    PLATFORM_PORT: port,
    PORTAL_ORIGIN: baseURL,
    PLATFORM_ALLOWED_HOSTS: '127.0.0.1:' + port,
    PLATFORM_ALLOWED_ORIGINS: baseURL,
    PLATFORM_DATABASE_PATH: folder + 'portal.sqlite',
    PLATFORM_LAB_DATABASE_PATH: folder + 'matches.sqlite',
    MAIL_MODE: 'file',
    MAIL_FILE_DIRECTORY: folder + 'mail',
    PORTAL_DIST_DIRECTORY: process.env.ROOMS_TEST_DIST || 'apps/portal/dist',
    TELEGRAM_ENABLED: 'false',
    TELEGRAM_AUTH_ENABLED: 'false',
  },
  stdio: ['ignore','ignore','inherit',...(observe?['ipc']:[])],
})
const serverPeers=new Set(), events=[]
child.on('message',event=>{
  events.push(event)
  if(event.type==='open')serverPeers.add(event.id)
  if(event.type==='close')assert(serverPeers.delete(event.id))
})
async function checkPeers(expected){
  for(let i=0;i<100 && serverPeers.size!==expected;i++)await delay(100)
  console.log('Server active',Array.from(serverPeers),'events',events)
  assert.equal(serverPeers.size,expected)
}
const stop = () => child.kill('SIGTERM')
process.once('exit', stop)
const host = await browser.newContext({
  baseURL,
  deviceScaleFactor:observe?0.5:1,
  viewport: { width: 1270, height: 773 },
  locale: 'ru-RU',
})
async function signUp(context) {
  const handle = 'party' + Date.now().toString(36)
  const email = handle + '@example.test'
  const request = context.request
  const session = async () => await (await request.get(url + '/session')).json()
  const post = async (path, data) => {
    const csrf = (await session()).csrfToken
    const r = await request.post(url + path, { data, headers: { 'X-CSRF-Token': csrf, Origin: baseURL } })
    if (!r.ok()) throw Error(path + ' ' + r.status() + ' ' + (await r.json()).error.code)
  }
  await post('/auth/register', { email, displayName: 'Игрок', handle, password: randomUUID() })
  let token
  for (const file of await readdir(folder + 'mail')) {
    const contents = await readFile(folder + 'mail/' + file, 'utf8')
    if (!contents.startsWith('To: ' + email + '\n')) continue
    const link = contents.match(/https?:\/\/[^\s]+\/verify\?token=[^\s]+/)?.[0]
    if (link) token = new URL(link).searchParams.get('token')
  }
  assert(token)
  await post('/auth/verify', { token })
  assert((await session()).user.emailVerified)
}

const btn = (page, name) => page.getByRole('button', { name, exact:true })
try {
  for (let i=0; ; i++) {
    try { if ((await host.request.get(url+'/session')).ok()) break } catch { /* Child still starting. */ }
    if (i>500 || child.exitCode !== null) throw Error('Platform failed to start')
    await delay(100)
  }
  await signUp(host)
  console.log('Local player ready')
  await host.addInitScript(() => Object.defineProperty(navigator,'clipboard',{value:{
    writeText: async value => { window.copied = value },
  }}))
  const play=process.argv.includes('--play')
  const more=history || process.argv.includes('--more') || process.argv.includes('--retry')
  if(more) await otherRooms()
  for (const ms of more?[]:play?[0,0]:[0,0,0,300,600]) {
    const mobile = await browser.newContext({baseURL, locale:'ru-RU', isMobile:true,hasTouch:true,viewport:{width:360,height:640}})
    const a=await host.newPage(), b=await mobile.newPage()
    const en=play && !!(await host.cookies()).find(c=>c.name==='locale_test')
    if(en) for(const page of [a,b])await page.addInitScript(()=>localStorage.setItem("iva.portal.language","en"))
    const t=(ru,eng)=>en?eng:ru
    const game='nightline'
    let count=0, guest=0, created=0, begin
    for (const page of [a,b]) {
      page.setDefaultTimeout(60000)
      await page.addInitScript(()=>window.addEventListener('vite:preloadError',e=>console.error(e.payload?.stack||String(e.payload))))
      page.on('pageerror',err=>console.error(err.message))
      page.on('console',msg=>{ if(msg.type()==='error') console.error(msg.text().slice(0,320)) })
      page.on('response', r=>{ if(r.status()>=400) console.log(r.status(),new URL(r.url()).pathname.split('/').pop()) })
      await page.route('**/api/platform/**',async route=>{
        if(page===a) count++; else guest++
        if(ms) await delay(ms)
        await route.continue().catch(()=>{})
      })
    }
    await a.goto('/games/'+game,{waitUntil:'domcontentloaded'})
    console.log('Game loaded',ms)
    await a.waitForSelector('.pf-hero').catch(async error=>{console.error((await a.locator('body').innerText()).slice(0,200));throw error})
    await delay(800)
    count=0
    a.on('response', r=>{if(r.request().method()==='POST' && r.url().endsWith('/rooms')) created=Date.now()-begin})
    begin=Date.now()
    await a.keyboard.press('Digit2')
    const copy=btn(a,t('Скопировать ссылку','Copy link'))
    await copy.waitFor().catch(async error => {console.log((await a.locator('body').innerText()).slice(0,600),count); throw error})
    const shown=Date.now()-begin
    await copy.click()
    await a.waitForFunction(()=>window.copied)
    const ready=Date.now()-begin, calls=count
    const link=await a.evaluate(()=>window.copied)
    assert(link.startsWith(baseURL+'/join#'))
    const entered=Date.now()
    await b.goto(link,{waitUntil:'domcontentloaded'})
    await b.getByLabel(t('Ваше имя','Your name')).fill('Guest')
    // Simulate a background guest: a successful navigation must refresh the
    // session on its own, without waiting for a visible-tab interval to fire.
    const background=play && !en
    if(background)await b.evaluate(()=>Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'}))
    let acceptedAt,sessionAt
    b.on('response',response=>{
      if(response.url().endsWith('/room-guest/join')&&response.ok())acceptedAt=Date.now()
    })
    b.on('request',req=>{
      if(acceptedAt && !sessionAt && req.url().endsWith('/session'))sessionAt=Date.now()
    })
    await btn(b,t('Войти гостем','Join as guest')).tap()
    const readyBtn=btn(b,t('Я готов','I’m ready'))
    await readyBtn.waitFor({timeout:background?15000:60000})
    if(background)await b.evaluate(()=>{delete document.visibilityState})
    assert(acceptedAt && sessionAt)
    console.log({ms,created,shown,ready,calls,join:Date.now()-entered,guest,afterJoin:sessionAt-acceptedAt})
    if(play){
      const path=new URL(a.url()).pathname
      const room=async page=>(await (await page.request.get(url+path)).json()).room
      const view=async page=>(await (await page.request.get(url+path+'/match')).json()).view
      const before=await room(b)
      assert.equal(before.members.length,2)
      const snap=(page,name)=>page.screenshot({path:'.qa/rooms-'+(en?'en':'ru')+'-'+name+'.png'})
      await b.getByText(t('По приглашению','Invite only'),{exact:false}).first().waitFor()
      await btn(b,t('Уйти и освободить место','Leave and give up seat')).scrollIntoViewIfNeeded()
      await snap(b,'lobby-actions')
      await b.evaluate(()=>window.scrollTo(0,0))
      assert(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await snap(b,'lobby')
      await readyBtn.tap()
      await a.locator('.table-panel .primary:enabled').press('Enter')
      await Promise.all([a,b].map(p=>p.waitForSelector('.pf[data-step]')))
      console.log('Playing',en)
      const av=await view(a), bv=await view(b)
      assert.notEqual(av.mine,bv.mine)
      for(const [page,v] of [[a,av],[b,bv]]){
        if(v.waiting) continue
        const action=page.waitForResponse(r=>r.url().endsWith(path+'/actions'))
        const choice=page.locator('.pf-play button[data-choice="1"]:enabled')
        await choice.waitFor()
        if(page===a)await page.keyboard.press('Enter')
        else await choice.tap()
        assert((await action).ok())
      }
      const tab=await host.newPage()
      await tab.goto(path)
      await tab.waitForSelector('.pf[data-step]')
      await tab.close()
      await mobile.setOffline(true)
      await delay(1650)
      await mobile.setOffline(false)
      await b.reload()
      await b.waitForSelector('.pf[data-step]')
      assert.equal((await view(b)).mine,bv.mine)
      assert.equal((await view(a)).step,(await view(b)).step)
      const outsider=await browser.newContext({baseURL})
      try {
        const session=await (await outsider.request.get(url+'/session')).json()
        const bad=await outsider.request.post(url+'/room-guest/join',{data:{token:new URL(link).hash.slice(1),displayName:'Third'},headers:{Origin:baseURL,'X-CSRF-Token':session.csrfToken}})
        assert.equal(bad.status(),404)
        assert(!(await outsider.request.get(url+path+'/match')).ok())
      } finally {await outsider.close()}
      await snap(b,'match')
      await b.locator('.pf-tools .room-tools-inline').tap()
      await b.locator('.room-tools[open] article').waitFor()
      assert.equal(await b.locator('.room-tools[open] .end-room').count(),0)
      await snap(b,'tools')
      await b.getByRole('link',{name:t('Выйти, сохранив место','Leave and keep seat'),exact:true}).tap()
      await b.waitForSelector('.pf-hero')
      await b.locator('.room-tools-inline').tap()
      await b.getByRole('link',{name:t('Продолжить','Continue'),exact:true}).tap()
      await b.waitForSelector('.pf[data-step]')
      assert.equal((await view(b)).mine,bv.mine)
      assert.deepEqual((await room(b)).members.map(m=>m.participantId),before.members.map(m=>m.participantId))
      await a.locator('.pf-tools .room-tools-inline').click()
      const close=a.locator('.room-tools[open] .end-room')
      await close.waitFor()
      await snap(a,'tools')
      a.once('dialog',d=>d.dismiss())
      await close.click()
      assert.equal((await room(b)).state,'playing')
      a.once('dialog',d=>d.accept())
      await close.click()
      for(const page of [a,b]) await page.getByRole('heading',{name:t('Комната закрыта','Room closed')}).waitFor()
      assert.equal((await room(b)).state,'cancelled')
      assert(!(await b.request.get(url+path+'/match')).ok())
      await host.addCookies([{name:'locale_test',value:'en',url:baseURL}])
      console.log('Returned, protected, closed',en)
    }
    await mobile.close()
    await a.close()
  }
} finally {
  await browser.close()
  stop()
  if(child.exitCode===null && child.signalCode===null) await new Promise(resolve=>child.once('exit',resolve))
  await rm(folder,{recursive:true,force:true,maxRetries:4})
}

async function otherRooms(){
  const post=async(path,data={})=>{
    const {csrfToken}=await (await host.request.get(url+'/session')).json()
    const result=await host.request.post(url+path,{data,headers:{Origin:baseURL,'X-CSRF-Token':csrfToken,'Idempotency-Key':randomUUID()}})
    assert(result.ok(),path.split('/').pop()+' '+result.status())
    return result.json()
  }
  const games=history?['platform-lab']:process.argv.includes('--retry')?[]:process.argv.includes('--garage')?['tidebreak']:['platform-lab','tidebreak']
  for(const game of games){
    const tide=game==='tidebreak'
    const mobile=await browser.newContext({baseURL,locale:'ru-RU',isMobile:true,hasTouch:true,deviceScaleFactor:tide?0.5:1,viewport:{width:390,height:750}})
    const a=await host.newPage(), b=await mobile.newPage()
    let connected=0, disconnected=0
    const sockets=[]
    const livePlayers=()=>sockets.filter(s=>s.current()&&!s.closed).map(s=>s.owner).sort()
    const checkPlaying=async()=>{
      // Handshakes and close frames arrive on separate event loops.
      for(let i=0;i<100 && (livePlayers().join()!=='guest,host' || serverPeers.size!==2);i++)await delay(100)
      await checkPeers(2)
      assert.deepEqual(livePlayers(),['guest','host'])
    }
    for(const page of [a,b]){
      page.setDefaultTimeout(tide ? 120000 : 30000)
      let documentId=0
      const session=await page.context().newCDPSession(page)
      await session.send('Page.enable')
      session.on('Page.frameNavigated',({frame})=>{if(!frame.parentId)documentId++})
      page.on('websocket',socket=>{
        const doc=documentId
        const record={owner:page===a?'host':'guest',doc,closed:false,current:()=>doc===documentId}
        sockets.push(record)
        connected++
        socket.on('close',()=>{record.closed=true;disconnected++})
      })
      page.on('pageerror',error=>console.error(error.message))
    }
    try {
      if(tide){
        await a.setViewportSize({width:840,height:550})
        a.on('console',message=>{if(message.type()==='error')console.log('Renderer',message.text().split('http')[0].slice(0,120))})
        await a.goto('/tidebreak')
        await a.locator('.tb-poster').waitFor().catch(async error=>{
          console.error((await a.locator('body').innerText()).slice(0,200))
          throw error
        })
        await a.keyboard.press('ArrowUp')
        await a.keyboard.press('ArrowRight')
        await btn(a,'С другом').click()
        await a.locator('.tb-garage').waitFor()
        assert.equal(await a.locator('.tb-boats button').nth(1).getAttribute('aria-pressed'),'true')
      } else {
        const {room}=await post('/rooms',{gameId:game,capacity:2})
        await a.goto('/rooms/'+room.roomId)
        await btn(a,'Ссылка для гостей').click()
      }
      await btn(a,'Скопировать ссылку').click()
      await a.waitForFunction(()=>window.copied)
      if(!tide)await a.keyboard.press('Escape')
      const copied=await a.evaluate(()=>window.copied)
      assert(copied.startsWith(baseURL+'/join#'))
      // In one run keep the host deliberately on the pre-join roster. A
      // stale ready click must be rejected, never replayed for new players.
      if(history)await a.evaluate(()=>Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'}))
      await b.goto(copied)
      await b.getByLabel('Ваше имя').fill('Guest')
      await btn(b,'Войти гостем').tap()
      await btn(b,'Я готов').waitFor({timeout:90000}).catch(async e=>{console.log(game,(await b.locator('body').innerText()).slice(0,400));throw e})
      if(history){
        const refusal=a.waitForResponse(r=>r.url().endsWith('/ready')&&r.request().method()==='POST')
        await btn(a,'Я готов').click()
        const response=await refusal
        assert.equal(response.status(),409)
        assert.equal((await response.json()).error.code,'STALE_REVISION')
        await a.getByText('Состав или настройки комнаты изменились.',{exact:false}).waitFor()
        await a.evaluate(()=>{delete document.visibilityState})
      }
      // Joining is faster than the host's periodic roster refresh. Confirm
      // against the roster players can actually see on both screens.
      await a.locator(tide?'.tb-roster b':'.seat-row').filter({hasText:'Guest'}).first().waitFor()
      await btn(a,'Я готов').click()
      await btn(b,'Я готов').tap()
      if(tide){
        await Promise.all([a,b].map(page=>page.locator('.tb-standing').waitFor()))
        for(const page of [a,b]){
          const button=await page.locator('.room-tools-toggle').boundingBox()
          const steer=await page.locator('.tb-steer').boundingBox()
          assert(button && steer && button.y+button.height<=steer.y)
        }
        await b.locator('.tb-steer button').first().tap()
        await checkPlaying()
        const initial=Array.from(serverPeers)
        await b.reload()
        await b.locator('.tb-standing').waitFor()
        assert(connected>=3)
        await checkPlaying()
        assert.equal(initial.filter(id=>serverPeers.has(id)).length,1)
      } else {
        await a.locator('.table-panel .primary:enabled').click()
        for(let i=0;i<3;i++){
          for(const page of [a,b]){
            const choice=page.locator('.number-choice:enabled').nth(page===a?0:1)
            await choice.waitFor()
            const action=page.waitForResponse(r=>r.url().endsWith('/actions'))
            await choice.click()
            const response=await action
            assert(response.ok(),String((await response.json()).error?.code))
            const other=page===a?b:a
            await other.waitForResponse(r=>r.url().endsWith('/match') && r.ok(),{timeout:8000}).catch(()=>{})

          }
        }
        await Promise.all([a,b].map(page=>page.locator('.lab-result').waitFor()))
        if(history){
          const path=new URL(a.url()).pathname
          const get=async()=> (await (await host.request.get(url+path)).json()).room
          const final=await get()
          assert.equal(final.state,'finished')
          assert(final.outcome)
          const twin=await host.newPage()
          await twin.goto(path)
          await twin.locator('.lab-result').waitFor()
          await mobile.setOffline(true)
          await writeFile(folder+'jump','test')
          const archived=await get()
          assert(archived.archived)
          assert.deepEqual(archived.outcome,final.outcome)
          for(const [action,data] of [['rematch',{expectedRevision:final.revision}],['rematch-vote',{matchId:final.matchId}],['realtime-ticket',{}],['join',{}]]){
            const {csrfToken}=await (await host.request.get(url+'/session')).json()
            const result=await host.request.post(url+path+'/'+action,{data,headers:{Origin:baseURL,'X-CSRF-Token':csrfToken,'Idempotency-Key':randomUUID()}})
            assert(!result.ok(),action)
          }
          await mobile.setOffline(false)
          for(const page of [a,b,twin]){
            await page.getByText('Комната закрыта. Реванш недоступен.',{exact:true}).waitFor()
            assert.equal(await page.locator('.room-tools-toggle').count(),0)
          }
          await b.screenshot({path:'.qa/rooms-archive.png'})
          await twin.close()
          console.log('Result sealed on three open screens after clock jump, preserved and read-only')
          return
        }
      }
      await a.locator('.room-tools-toggle').click()
      await a.locator('.room-tools .end-room').waitFor()
      await a.screenshot({path:'.qa/rooms-'+game+'.png'})
      a.once('dialog',dialog=>dialog.accept())
      await a.locator('.room-tools .end-room').click()
      for(const page of [a,b])await page.getByText(tide?'Комната закрыта':'Комната закрыта. Реванш недоступен.',{exact:true}).waitFor()
      if(tide){
        await checkPeers(0)
        await delay(4000)
        await checkPeers(0)
        assert.equal(events.filter(e=>e.type==='open').length,connected)
        assert.equal(events.filter(e=>e.type==='close').length,connected)
        console.log('Chromium documents',sockets.map(s=>[s.owner,s.doc,s.current(),s.closed]))
        assert.equal(sockets.filter(s=>s.current()&&!s.closed).length,0)
        assert.equal(connected,disconnected+sockets.filter(s=>!s.current()&&!s.closed).length)
      }
      console.log(game,'joined, played, closed',{connected,disconnected})
    } finally {await mobile.close();await a.close()}
  }
  if(process.argv.includes('--garage'))return
  const a=await host.newPage()
  await a.goto('/games/nightline')
  await a.waitForSelector('.pf-hero')
  let dropped=false
  await a.route('**/api/platform/v1/rooms',async route=>{
    if(!dropped && route.request().method()==='POST'){
      const response=await route.fetch()
      assert(response.ok())
      dropped=true
      return route.abort()
    }
    return route.continue()
  })
  await a.keyboard.press('Digit2')
  await btn(a,'Повторить').dblclick()
  await btn(a,'Скопировать ссылку').waitFor()
  assert(dropped)
  const active=async()=> (await (await host.request.get(url+'/rooms/active')).json()).rooms
  assert.equal((await active()).length,1)
  for(let i=0;i<4;i++)await post('/rooms',{gameId:'platform-lab',capacity:2})
  await a.goto('/games/nightline')
  await a.locator('.room-tools-inline').click()
  await a.locator('.room-tools article').waitFor()
  assert.equal(await a.locator('.room-tools article').count(),1)
  await a.keyboard.press('Escape')
  await a.keyboard.press('Digit2')
  const manage=a.locator('.room-tools[open]')
  await manage.locator('article').nth(4).waitFor()
  a.once('dialog',d=>d.accept())
  await manage.locator('.end-room').first().click()
  await manage.getByText('Комната закрыта').waitFor()
  assert.equal((await active()).length,4)
  console.log('Dropped response, double click, scoped list and limit recovery OK')
  await a.close()
}
