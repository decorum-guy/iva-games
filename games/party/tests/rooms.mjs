import { tour, unlisted } from './portal.mjs'
import { chromium } from 'playwright'
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
// Run only against our own loopback child. Real accounts and delivery transports stay out of this check.
const socket = createServer()
await new Promise((r) => socket.listen(0, '127.0.0.1', r))
const port = String(socket.address().port)
await new Promise((r) => socket.close(r))
const baseURL = 'http://127.0.0.1:' + port,
  folder = (await mkdtemp(join(tmpdir(), 'iva-party-browser-'))) + '/'
const capture = process.env.IVA_PARTY_CAPTURE ? '.qa/party-capture/' + Date.now() + '/' : ''
const video = capture ? { recordVideo: { dir: capture } } : {}
const games = {
  nightline: 2,
  'hungry-house': 2,
  'carry-on': 3,
  'first-line': 3,
  'on-air': 3,
  'fine-print': 4,
}
const url = '/api/platform/v1'
const browser = await chromium.launch({ channel: process.env.IVA_BROWSER || 'chromium', headless: true })
const child = spawn(process.execPath, ['dist-platform/main.js'], {
  env: {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
    NODE_ENV: 'development',
    PLATFORM_HOST: '127.0.0.1',
    PLATFORM_PORT: port,
    PORTAL_ORIGIN: baseURL,
    PLATFORM_ALLOWED_HOSTS: '127.0.0.1:' + port,
    PLATFORM_ALLOWED_ORIGINS: baseURL,
    PLATFORM_DATABASE_PATH: folder + 'portal.sqlite',
    PLATFORM_LAB_DATABASE_PATH: folder + 'matches.sqlite',
    MAIL_MODE: 'file',
    MAIL_FILE_DIRECTORY: folder + 'mail',
    PORTAL_DIST_DIRECTORY: 'apps/portal/dist',
    TELEGRAM_ENABLED: 'false',
    TELEGRAM_AUTH_ENABLED: 'false',
  },
  stdio: 'ignore',
})
const stop = () => child.kill('SIGTERM')
process.once('exit', stop)
const host = await browser.newContext({
  ...video,
  baseURL,
  viewport: { width: 1270, height: 773 },
  locale: 'ru-RU',
  permissions: ['clipboard-read', 'clipboard-write'],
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
const failures = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
async function visit(context) {
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico'))
      failures.push(r.status() + ' ' + new URL(r.url()).pathname.split('/').pop())
  })
  return page
}
const img = async (p, name) => {
  if (capture) await p.screenshot({ path: capture + name + '.jpg', quality: 92, timeout: 12000 })
}
const start = async (a, b) => {
  await button(b, 'Я готов').tap()
  await a.locator('.table-panel .primary:enabled').press('Enter')
  await Promise.all([a, b].map((p) => p.waitForSelector('.pf[data-step]')))
}
async function run(id) {
  const a = await visit(host)
  const mobile = await browser.newContext({
    ...video,
    baseURL,
    viewport: { width: 360, height: 640 },
    locale: 'ru-RU',
    deviceScaleFactor: 1.75,
    hasTouch: true,
    isMobile: true,
  })
  const b = await visit(mobile)
  try {
    await a.goto('/games', { waitUntil: 'domcontentloaded' })
    await a.locator('.library-shelves [data-shelf="all"]').click()
    const card = a.locator('.game-' + id)
    if (unlisted.includes(id)) {
      await a.locator('.game-nightline').waitFor()
      assert.equal(await card.count(), 0)
      await a.goto('/games/' + id, { waitUntil: 'domcontentloaded' })
    } else await card.locator('a[href="/games/' + id + '"]').click()
    await a.waitForSelector('.pf-hero')
    if (id === 'nightline') {
      // The focused sound control used to consume Enter after a menu shortcut.
      const audio = a.locator('.pf-tools button:has(+ .pf-language)')
      await audio.press('Enter')
      const mode = await audio.getAttribute('title')
      await a.keyboard.press('Digit3')
      await a.locator('.pf-training').waitFor()
      assert.match(await a.locator('.nl-top').innerText(), /Капитал 16 \/ 40/)

      await a.keyboard.press('Enter')
      await a.locator('.pf[data-step="2"]').waitFor()
      assert.equal(await audio.getAttribute('title'), mode)
      await audio.press('Enter')
      const changed = await audio.getAttribute('title')
      assert.notEqual(changed, mode)
      await a.keyboard.press('ArrowRight')
      await a.keyboard.press('Enter')
      await a.locator('.pf[data-step="3"]').waitFor()
      assert.equal(await audio.getAttribute('title'), changed)
      await a.keyboard.press('Backspace')
      await a.locator('.pf[data-step="2"]').waitFor()
      await a.waitForFunction(() => {
        const icons = Array.from(document.querySelectorAll('.nl-city .nl-cargo'))
        return icons.length === 19 && icons.every((img) => img.complete && img.naturalWidth === 192)
      })
      for (let step = 3; step <= 10; step++) {
        if (step === 6 || step === 9) {
          const fork = a.locator('.nl-plans button')
          assert.equal(await fork.count(), 2)
          assert.equal(await a.locator('.nl-plans [aria-pressed=true]').count(), 0)
          const before = await fork.allTextContents()
          await a.keyboard.press('Enter')
          assert.notDeepEqual(await fork.allTextContents(), before)
          assert.equal(await a.locator('.pf').getAttribute('data-step'), String(step - 1))
          if (step === 6) {
            // Enter alone must not silently decide the route. Switching from
            // pointer to keyboard must dispatch exactly the selected train.
            for (let n = 0; n < 4; n++) await a.keyboard.press('Enter')
            assert.equal(await a.locator('.pf').getAttribute('data-step'), '5')
            await fork.nth(1).click()
            assert.match(await a.locator('.nl-go').innerText(), /Отправить.*[+]5/)
            await a.keyboard.press('Enter')
            await a.locator('.pf[data-step="6"]').waitFor()
            await a.keyboard.press('Backspace')
            await a.locator('.pf[data-step="5"]').waitFor()
          }
          await a.keyboard.press(step === 6 ? 'ArrowRight' : 'Digit3')
          if (step === 9) {
            assert.equal(await a.locator('.nl-picker .nl-cargo').count(), 2)
            assert.match(await a.locator('.nl-go').innerText(), /Сдать заказ/)
          }
        }
        await a.keyboard.press('Enter')
        await a.locator('.pf[data-step="' + step + '"]').waitFor()
        if (step === 3) assert.match(await a.locator('.nl-arithmetic').innerText(), /16 − 1 \+ 6 = 21/)
        if (step === 9) assert.match(await a.locator('.nl-past').innerText(), /\+11 − 2 .*= \+9/)
        if (step === 10) {
          assert.match(await a.locator('.nl-arithmetic').innerText(), /39 \+ 5 = 44/)
          assert.match(await a.locator('.pf-training').innerText(), /Цель достигнута/)
        }
      }
      await a.keyboard.press('Enter')
      await a.locator('.pf-hero').waitFor()
      assert.equal(await a.evaluate(() => localStorage.getItem('party-1-nightline')), null)
    }
    if (id === 'first-line') {
      await a.goto('/games', { waitUntil: 'domcontentloaded' })
      await a.locator('.library-shelves [data-shelf="all"]').click()
      await card.getByRole('button', { name: 'Собрать друзей' }).press('Enter')
      assert.equal(await a.getByRole('dialog').count(), 0)
    } else {
      await a.keyboard.press('Digit2')
      await a.locator('[data-stage="' + id + '"]').waitFor()
      if (id === 'carry-on') {
        await button(a, 'Настройки комнаты').press('Enter')
        const modal = a.getByRole('dialog')
        await modal.getByLabel('Название').fill('Суббота')
        await button(modal, 'Сохранить').click()
        await a.locator('.room-heading').getByText(/Суббота/).waitFor()
      }
    }
    await button(a, 'Скопировать ссылку').waitFor()
    if (process.env.IVA_ROOM_INSPECT) await a.screenshot({path: '.qa/room-' + id + '.jpg'})
    const path = new URL(a.url()).pathname
    console.log(id, 'room')
    for (let i = 2; i < games[id]; i++) {
      await a.locator('.add-bot button').click()
      await a
        .locator('.seat-row:not(.vacant)')
        .nth(i - 1)
        .waitFor()
    }
    const copyLink = async () => {
      await button(a, 'Скопировать ссылку').click()
      await a.getByText('Ссылка скопирована', { exact: true }).waitFor()
      const link = await a.evaluate(() => navigator.clipboard.readText())
      assert(link.startsWith(baseURL + '/join#'))
      return link
    }
    if (id === 'hungry-house') {
      const first = await copyLink()
      await button(a, 'Управление ссылкой').press('Enter')
      await button(a, 'Отключить ссылку').click()
      await a.getByRole('dialog').waitFor({state:'hidden'})
      const stranger = await browser.newContext({baseURL})
      try {
        const session = await (await stranger.request.get(url + '/session')).json()
        const rejected = await stranger.request.post(url + '/room-guest/join', {
          headers: { Origin: baseURL, 'X-CSRF-Token': session.csrfToken },
          data: { token: new URL(first).hash.slice(1), displayName: 'Visitor' },
        })
        assert.equal(rejected.status(), 404)
        assert(!(await stranger.request.get(url + path)).ok())
      } finally { await stranger.close() }
    }
    const copied = await copyLink()
    assert.equal((await mobile.cookies()).length, 0)
    await b.goto(copied, { waitUntil: 'domcontentloaded' })
    await b.getByLabel('Ваше имя').fill('Полина')
    await button(b, 'Войти гостем').tap()
    await b.waitForURL(baseURL + path)
    await a
      .locator('.seat-row:not(.vacant)')
      .nth(games[id] - 1)
      .waitFor()
    await button(b, 'Я готов').waitFor()
    if (id === 'hungry-house') {
      await button(b, 'EN').tap()
      await button(b, 'I’m ready').waitFor()
      await button(b, 'RU').tap()
      await button(b, 'Я готов').waitFor()
    }
    if (games[id] <= 4) {
      const area = await button(b, 'Я готов').boundingBox()
      assert(area && area.y + area.height <= 640, 'Guest ready button below the fold: ' + JSON.stringify(area))
    }
    assert.equal(new URL(b.url()).hash, '')
    assert.equal(await b.locator('.room-invite-actions').count(), 0)
    assert(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await b.waitForFunction(() => {
      const img = document.querySelector('.table-panel .game-art img')
      return img?.complete && img.naturalWidth > 0
    })
    if (process.env.IVA_ROOM_INSPECT) await b.screenshot({path: '.qa/guest-' + id + '.jpg'})
    console.log(id, 'invited')
    await start(a, b)
    console.log(id, 'playing')
    if (id === 'nightline') {
      // The practice table and an unsubmitted main-table move can have the same step number.
      await a.waitForSelector('.nl-map canvas[data-ready]')
      await a.keyboard.press('Digit4')
      const tab = a.locator('.nl-ticket nav [aria-pressed=true]')
      assert.match(await tab.innerText(), /Банк/)
      await a.keyboard.press('i')
      await a.locator('.nl-report').waitFor()
      await a.locator('.pf-tools button').first().click()
      await a.locator('dialog .pf-main').click()
      await a.locator('.pf-training').waitFor()
      assert.equal(await a.locator('.nl-report').count(), 0)
      assert.equal(await tab.count(), 0)
      assert.match(await a.locator('.nl-go').innerText(), /Строить/)
      await a.keyboard.press('ArrowRight')
      await a.keyboard.press('Enter')
      await a.locator('.pf[data-step="2"]').waitFor()
      await a.keyboard.press('Escape')
      await a.locator('.pf-training').waitFor({ state: 'detached' })
      await a.locator('.nl-report').waitFor()
      assert.match(await tab.innerText(), /Банк/)
      await a.keyboard.press('i')
      await a.keyboard.press('Digit1')
    }
    const view = async (p) => {
      const r = await p.request.get(url + path + '/match')
      assert(r.ok())
      const { view } = await r.json()
      for (const key of ['data', 'votes', 'seed', 'playerId']) assert(!(key in view))
      return view
    }
    const move = async (p, v, num) => {
      if (v.waiting) return
      const key = id === 'nightline' ? 1 : 1 + (num % v.options.length)
      const loc = p.locator(
        '.pf[data-step="' + v.step + '"] .pf-play button[data-choice="' + key + '"]:enabled',
      )
      await loc.waitFor()
      const posted = p.waitForResponse(
        (r) => r.url().endsWith(path + '/actions') && r.request().method() === 'POST',
      )
      if (p === a) await p.keyboard.press(id === 'nightline' ? 'Enter' : 'Digit' + key)
      else await loc.tap()
      const response = await posted
      if (!response.ok()) throw Error('Play failed ' + response.status())
    }
    let restored = false,
      finished = false
    for (let n = 0; n < 82; n++) {
      const [av, bv] = await Promise.all([view(a), view(b)])
      assert.notEqual(av.mine, bv.mine)
      assert.equal(av.step, bv.step)
      assert.deepEqual(av.scores, bv.scores)
      await Promise.all([a, b].map((p) => p.locator('.pf[data-step="' + av.step + '"]').waitFor()))
      if (n === 0 || n === 1 || n === 3 || av.end) {
        const f = id + '-' + (av.end ? 'end' : n)
        await Promise.all([img(a, f + '-a'), img(b, f + '-b')])
      }
      if (av.end) {
        assert.deepEqual(av.end, bv.end)
        assert(restored)
        finished = true
        console.log(id, 'finished', av.step, av.scores)
        break
      }
      if (!restored && !av.waiting && !bv.waiting) {
        await move(b, bv, n + 1)
        const locked = await view(b)
        assert(locked.waiting && locked.selected >= 0)
        const other = await view(a)
        assert.deepEqual(other, { ...av, revision: av.revision + 1, locked: locked.locked })
        // Lose the guest's connection after submitting, then recover the same sealed decision.
        await mobile.setOffline(true)
        await b.locator('.pf-play [role="alert"]').waitFor()
        await mobile.setOffline(false)
        await b.reload({ waitUntil: 'domcontentloaded' })
        await b.locator('.pf-wait').waitFor()
        assert.deepEqual(await view(b), locked)
        restored = true
        console.log(id, 'recovered', av.step)
        await move(a, av, n)
      } else await Promise.all([move(a, av, n), move(b, bv, n + 1)])
    }
    assert(finished)
    await button(a, 'Реванш').waitFor()
    const current = async () => (await (await a.request.get(url + path)).json()).room
    const old = await current()
    await a.keyboard.press('Digit1')
    await a.getByText('Ждём подтверждения от другого игрока').waitFor()
    await a.reload({waitUntil:'domcontentloaded'})
    await a.getByText('Ждём подтверждения от другого игрока').waitFor()
    if (process.env.IVA_ROOM_INSPECT) await b.screenshot({path: '.qa/result-' + id + '.jpg'})
    await button(b, 'Подтвердить реванш').tap()
    await b.locator('.room-countdown').waitFor()
    await Promise.all([a,b].map(p => p.locator('.pf[data-step="1"]').waitFor()))
    const next = await current()
    assert.notEqual(next.matchId, old.matchId)
    assert.deepEqual(next.settings, old.settings)
    assert.deepEqual(next.members, old.members)
    assert.equal((await view(b)).history.length, 0)
    console.log(id, 'rematch ok')
  } catch (e) {
    console.log('Failure in', id)
    for (const [role, p] of [
      ['host', a],
      ['guest', b],
    ]) {
      await img(p, id + '-error-' + role).catch(() => {})
    }
    throw e
  } finally {
    await a.close()
    await mobile.close()
  }
}
try {
  const deadline = Date.now() + 24000
  while (
    !(await host.request
      .get(url + '/session', { timeout: 1200 })
      .then((r) => r.ok())
      .catch(() => false))
  ) {
    if (Date.now() > deadline || child.exitCode !== null) throw Error('Built platform did not start')
    await delay(175)
  }
  // Each test leaves its rematch in play. A host may have five active rooms.
  const cases = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(games)
  for (const [index, id] of cases.entries()) {
    if (index % 5 === 0) {
      if (index) await host.clearCookies()
      await signUp(host)
    }
    if (id === 'blind-fairway') {
      const { fairway } = await import('./fairway.mjs')
      await fairway({browser, baseURL, host, visit, button})
    } else if (id === 'portal') {
      await tour({browser, baseURL, visit, folder, games})
    } else await run(id)
  }
  assert.deepEqual(failures, [])
} finally {
  try {
    await host.close()
    await browser.close()
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit')
      stop()
      await Promise.race([stopped, delay(4000, 0, { ref: false })])
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    }
    process.off('exit', stop)
    await rm(folder, { recursive: true, force: true })
  }
}
