import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'

const url = new URL(process.env.ECHO_BROWSER_URL ?? 'http://127.0.0.1:5212/echo/')
const output = fileURLToPath(new URL('../../../../.qa/echo/', import.meta.url))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.ECHO_CHROMIUM_PATH ?? chromium.executablePath(),
  headless: true,
  args: ['--mute-audio', '--enable-unsafe-swiftshader'],
})
const errors = []
async function open(width = 1220, height = 820, link = url.href, beforeOpen) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width < 500,
    deviceScaleFactor: 1,
  })
  const p = await context.newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message))
  if (beforeOpen) await beforeOpen(p)
  await p.goto(link, { waitUntil: beforeOpen ? 'domcontentloaded' : 'load' })
  await p.evaluate(() => document.fonts.ready)
  return p
}
const button = (p, name) => p.getByRole('button', { name, exact: true })
const spatialBoard = '.echo-three[data-ready="true"]'
const square = (p, name) => p.locator('[data-square="' + name + '"]')
const shot = (p, name) => p.screenshot({ path: output + name + '.png' })
async function flat(p) {
  // A clean second client's WebGL asset decode can occupy the software renderer on CI.
  await button(p, '2D').click({ timeout: 30000 })
  await expect(square(p, 'e4')).toBeVisible()
}
async function waitForBoard(p, boardSelector) {
  await expect(p.locator(boardSelector)).toBeVisible({ timeout: 30000 })
}
async function resumeSaved(p, boardSelector) {
  await p.reload({ waitUntil: 'domcontentloaded' })
  await waitForBoard(p, boardSelector)
  await expect(button(p, 'Продолжить обучение')).toBeVisible()
  const resume = p.locator('.panel').getByRole('button', { name: /^Продолжить(?:\s*↗)?$/ })
  await expect(resume).toBeEnabled({ timeout: 20000 })
  await resume.click({ timeout: 20000 })
  await expect(p.getByRole('button', { name: /Запись ходов/ })).toBeVisible({ timeout: 20000 })
}
async function move(p, from, to) {
  await square(p, from).click()
  await square(p, to).click()
}
async function onlineMove(p, from, to) {
  await p.bringToFront()
  const destination = square(p, to)
  const target = destination.locator('.target,.capture')
  await expect(async () => {
    if (!await target.isVisible()) await square(p, from).click()
    await expect(target).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 15000 })
  const submitted = p.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/commands'))
  await destination.click()
  assert.equal((await submitted).status(), 200)
}
async function ready(p, name) {
  await p.bringToFront()
  await expect(p.locator('.panel h2')).toHaveText(name, { timeout: 15000 })
}
async function status(p, name) {
  await expect(p.locator('.table-state')).toHaveText(name)
}
async function dimensions(p) {
  const d = await p.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    h: document.documentElement.scrollHeight,
    vw: innerWidth,
    vh: innerHeight,
  }))
  assert.ok(d.w <= d.vw && d.h <= d.vh, JSON.stringify(d))
}
// Practice is an extra choice on first visit. Check it before a saved
// match takes its place. The outer viewport can fit while the side panel
// silently scrolls its three navigation buttons out of reach.
async function firstLessonFinish(p) {
  const size = p.viewportSize()
  await expect(button(p, 'Тренировка с d4')).toBeVisible()
  for (const language of ['ru', 'en']) {
    if (language === 'en') await button(p, 'EN').click()
    await expect(p.locator('html')).toHaveAttribute('lang', language)
    for (const [width, height] of [[320, 568], [568, 320]]) {
      await p.setViewportSize({ width, height })
      await dimensions(p)
      const panel = p.locator('.panel')
      await expect(panel.locator('.chess-lesson-nav button')).toHaveCount(3)
      await expect(panel.locator('button')).toHaveCount(6)
      const table = p.locator('.table')
      await expect(table.locator('.views select')).toHaveCount(2)
      const blocked = await table.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return [...element.querySelectorAll('.views button, .views select, .table-state, .reserve')].filter((control) => {
          const r = control.getBoundingClientRect()
          return r.left < bounds.left - 1 || r.right > bounds.right + 1 ||
            [0.15, 0.5, 0.85].some((x) => !control.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2)))
        }).map((node) => node.getAttribute('aria-label') || node.innerText)
      })
      assert.deepEqual(blocked, [], 'Board controls ' + language + ' ' + width + '×' + height)
      const hidden = await panel.evaluate((element) => {
        const panel = element.getBoundingClientRect()
        return [...element.querySelectorAll('.instruction, button')].filter((control) => {
          const r = control.getBoundingClientRect()
          return r.top < panel.top || r.bottom > panel.bottom || control.scrollWidth > control.clientWidth + 1 ||
            !control.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        }).map((node) => node.innerText)
      })
      assert.deepEqual(hidden, [], language + ' ' + width + '×' + height)
    }
  }
  await button(p, 'RU').click()
  await p.setViewportSize(size)
}
async function click3d(p, at, piece = false) {
  const r = await p.locator('.echo-three canvas').boundingBox()
  assert.ok(r)
  const camera = new OrthographicCamera()
  fitChessCamera(camera, r.width, r.height)
  const v = new Vector3(at.charCodeAt(0) - 97 - 3.5, piece ? 0.31 : 0.015, 3.5 - (Number(at[1]) - 1)).project(
    camera,
  )
  const x = r.x + ((v.x + 1) * r.width) / 2,
    y = r.y + ((1 - v.y) * r.height) / 2
  if ((await p.evaluate(() => navigator.maxTouchPoints)) > 0) await p.touchscreen.tap(x, y)
  else await p.mouse.click(x, y)
}
try {
  const desk = await open()
  await expect(desk.locator('header .chess-collection-link')).toHaveText('Эхо')
  await waitForBoard(desk, spatialBoard)
  await dimensions(desk)
  await shot(desk, 'home-wide-3d')
  await button(desk, 'Обучение').click()
  await desk.getByTestId('tutorial-start').click()
  await ready(desk, 'Кто займёт центр?')
  await click3d(desk, 'e2', true)
  await shot(desk, 'lesson-wide-3d-target')
  await click3d(desk, 'e4')
  await button(desk, 'Показать ответ чёрных').click()
  await expect(desk.locator('.instruction')).toContainText('Пешки упёрлись')
  // Replacing the 3D position redraws both armies on CI's software WebGL context.
  await button(desk, 'Сыграть эхо 2').click({ timeout: 30000 })
  await click3d(desk, 'd2', true)
  await click3d(desk, 'd4')
  await desk.getByRole('button', { name: /Подтвердить эхо/ }).click()
  await expect(desk.locator('.instruction')).toContainText('один жетон')
  await button(desk, 'Новый ответ чёрных').click()
  await button(desk, 'Сыграть за чёрных').click()
  await button(desk, 'Сыграть эхо 2').click()
  await click3d(desk, 'g7', true)
  await click3d(desk, 'g6')
  await desk.getByRole('button', {name:/Подтвердить эхо/}).click()
  await expect(desk.locator('.panel h2')).toHaveText('Пешка f7 спасена')
  await expect(desk.locator('.instruction')).toContainText('перекрыла диагональ')
  await firstLessonFinish(desk)
  await button(desk, 'Тренировка с d4').click({ timeout: 30000 })
  await desk.getByRole('button', { name: /Запись ходов 4/ }).waitFor({ timeout: 15000 })
  await button(desk, 'Меню').click()
  await resumeSaved(desk, spatialBoard)
  await button(desk, 'EN').click()
  await expect(desk.locator('html')).toHaveAttribute('lang', 'en')
  await flat(desk)
  await status(desk, 'White to move')
  await desk.getByRole('button', { name: /Move record/ }).click()
  await expect(desk.locator('.history li')).toHaveCount(4)
  await desk.context().close()
  console.log(
    'Wide 3D lesson, real figure and tile picks, echo, worker reply, saved practice and English passed.',
  )

  let releaseModels
  const modelsPending = new Promise(resolve => { releaseModels = resolve })
  const phone = await open(390, 844, url.href, page => page.route(
    requestUrl => requestUrl.pathname.endsWith('.glb'),
    async route => { await modelsPending; await route.continue() },
  ))
  try {
    await dimensions(phone)
    await button(phone, 'Обучение').tap()
    await phone.getByTestId('tutorial-start').tap()
    await expect(phone.locator('.flat-grid img')).toHaveCount(32)
    await square(phone, 'e2').tap()
    await expect(square(phone, 'e2')).toHaveClass(/selected/)
    await expect(square(phone, 'e4').locator('.target')).toBeVisible()
    await expect(phone.locator('.board-stage')).toBeFocused()
    await shot(phone, 'lesson-phone-models-pending')
  } finally { releaseModels() }
  await waitForBoard(phone, spatialBoard)
  await expect(phone.locator('.flat-frame')).toBeHidden()
  await shot(phone, 'lesson-phone-3d-target')
  await click3d(phone, 'e4')
  await button(phone, 'Показать ответ чёрных').tap()
  await expect(phone.locator('.instruction')).toContainText('Пешки упёрлись')
  await button(phone, 'Выйти из обучения').tap()
  await expect(button(phone, 'С другом')).toBeVisible()
  await waitForBoard(phone, spatialBoard)
  await shot(phone, 'home-phone-3d')
  await flat(phone)
  await shot(phone, 'home-phone-2d')
  await button(phone, 'С другом').click()
  await button(phone, 'На одном устройстве').click()
  // The board remains visible while the new hotseat match commits to IndexedDB.
  // Wait for the playable instructions before sending its first actual move.
  await expect(phone.locator('.instruction')).toHaveText('Выберите фигуру, затем клетку.')
  const sequence = ['a2a3', 'a7a6', '@b2b3', 'a7a6', 'f2f3', 'e7e5', '@f2f4', 'e7e5', 'g2g4', 'd8h4']
  for (const [i, s] of sequence.entries()) {
    const m = s.replace('@', '')
    if (s[0] === '@') {
      await phone.getByRole('button', { name: /Сыграть эхо/ }).click()
      if (i === 2) {
        await expect(square(phone, 'a2').locator('img')).toHaveCount(1)
        await phone.getByRole('button', { name: /Вернуться в настоящее/ }).click()
        await expect(square(phone, 'a3').locator('img')).toHaveCount(1)
        await phone.getByRole('button', { name: /Сыграть эхо/ }).click()
      }
    }
    await move(phone, m.slice(0, 2), m.slice(2))
    if (s[0] === '@') {
      await shot(phone, 'replacement-phone-2d')
      await phone.getByRole('button', { name: /Подтвердить эхо/ }).click()
    }
    await expect(
      phone.getByRole('button', { name: new RegExp('Запись ходов ' + (i + 1) + ' ') }),
    ).toBeVisible()
    if (i === 2) {
      await resumeSaved(phone, '.flat-frame')
      await expect(square(phone, 'b3').locator('img')).toHaveCount(1)
    }
  }
  await ready(phone, 'Чёрные победили')
  await expect(phone.locator('.instruction')).toHaveText('Мат')
  await shot(phone, 'mate-phone-2d')
  await button(phone, 'Ещё партия').click()
  await ready(phone, 'Ход белых')
  await phone.context().close()
  console.log(
    'Portrait touch lesson, local two-player mate after two paid rewinds, cancel, reload and rematch passed.',
  )

  const wide = await open(844, 390)
  await dimensions(wide)
  await flat(wide)
  await wide.getByRole('button', { name: /Новая партия/ }).click()
  await wide.getByLabel('Формат следующей партии').selectOption('rated')
  await wide.getByLabel('Сложность движка').selectOption('1')
  await button(wide, 'Начать партию').click()
  // The preview is visible while IndexedDB opens the new rated match.
  await ready(wide, 'Ход белых')
  await square(wide, 'e2').click()
  await expect(square(wide, 'e4').locator('.target')).toBeVisible()
  await square(wide, 'e4').click()
  await expect(square(wide, 'e4').locator('img')).toBeVisible()
  await expect(wide.getByRole('button', { name: /Запись ходов 2 / })).toBeVisible({ timeout: 15000 })
  await wide.getByText('Действия партии', { exact: true }).click()
  await button(wide, 'Сдаться').click()
  await button(wide, 'Подтвердить').click()
  await ready(wide, 'Чёрные победили')
  await wide.reload()
  await button(wide, 'Настройки').click()
  await expect(wide.locator('.panel>small')).toContainText('0/0/1')
  await dimensions(wide)
  await wide.context().close()
  console.log('Short landscape, rated worker game and single settlement after reload passed.')

  const host = await open()
  await flat(host)
  await button(host, 'С другом').click()
  await button(host, 'Создать комнату').click()
  await ready(host, 'Комната открыта')
  await host.context().grantPermissions(['clipboard-read','clipboard-write'])
  await button(host, 'Скопировать ссылку').click()
  const invite = await host.evaluate(() => navigator.clipboard.readText())
  assert.equal(invite, await host.getByLabel('Ссылка на комнату').inputValue())
  const guest = await open(390, 844, invite)
  await ready(guest, 'Ход белых')
  await flat(guest)
  await ready(host, 'Ход белых')
  const own = await host.evaluate(() => JSON.parse(localStorage.getItem('echo.seat')).token)
  assert.notEqual(own, await guest.evaluate(() => JSON.parse(localStorage.getItem('echo.seat')).token))
  // Keep the guest's old snapshot in flight while the host acts. On return
  // from a suspended tab, the guest must fetch the new position immediately.
  const readRoom = '**/api/echo/rooms/*'
  let stalled
  const pauseOneRead = async route => {
    if (!stalled && route.request().method() === 'GET') stalled = route
    else await route.continue()
  }
  await guest.route(readRoom, pauseOneRead)
  try {
    await expect.poll(() => !!stalled, { timeout: 15000 }).toBe(true)
    await onlineMove(host, 'e2', 'e4')
    await guest.bringToFront()
    await guest.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await ready(guest, 'Ход чёрных')
    await expect(square(guest, 'e4').locator('img')).toBeVisible()
  } finally {
    await guest.unroute(readRoom, pauseOneRead)
    await stalled?.continue().catch(() => {}) // The browser may already have cancelled this read.
  }
  await onlineMove(guest, 'e7', 'e5')
  await ready(host, 'Ход белых')
  await guest.bringToFront()
  const lostPoll = guest.waitForEvent('requestfailed', {
    predicate: (request) => request.method() === 'GET' && request.url().includes('/api/echo/rooms/'),
  })
  await guest.context().setOffline(true)
  await lostPoll
  await host.getByRole('button', { name: /Сыграть эхо/ }).click()
  await move(host, 'd2', 'd4')
  const committedEcho = host.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().endsWith('/commands'),
  )
  await host.getByRole('button', { name: /Подтвердить эхо/ }).click()
  assert.equal((await committedEcho).status(), 200)
  await ready(host, 'Ход чёрных')
  await guest.context().setOffline(false)
  await guest.goto(invite)
  await ready(guest, 'Ход чёрных')
  await expect(square(guest, 'e7').locator('img')).toHaveCount(1)
  // Verify the recovered game and its pieces below after the document is ready.
  await guest.reload({ waitUntil: 'domcontentloaded', timeout: 15000 })
  await ready(guest, 'Ход чёрных')
  await expect(square(guest, 'd4').locator('img')).toHaveCount(1)
  await move(guest, 'd7', 'd5')
  await ready(host, 'Ход белых')
  await expect(square(host, 'd5').locator('img')).toHaveCount(1)
  await guest.getByText('Действия партии', { exact: true }).click()
  await button(guest, 'Предложить ничью').click()
  await host.getByText('Действия партии', { exact: true }).click()
  await button(host, 'Принять ничью').click()
  await ready(host, 'Ничья')
  await ready(guest, 'Ничья')
  await host.reload({ waitUntil: 'domcontentloaded', timeout: 15000 })
  await ready(host, 'Ничья')
  await button(host, 'Ещё партия').click()
  await button(host, 'Создать комнату').click()
  await ready(host, 'Комната открыта')
  assert.notEqual(await host.getByLabel('Ссылка на комнату').inputValue(), invite)
  await host.locator('.collection').click()
  await expect(host.getByRole('heading', { name: 'Эхо', exact: true })).toBeVisible()
  await host
    .getByRole('article')
    .filter({ has: host.getByRole('heading', { name: 'Эхо', exact: true }) })
    .getByRole('link', { name: 'Играть' })
    .click()
  await expect(host.locator('.wordmark h1')).toHaveText('Эхо')
  await guest.context().close()
  await host.context().close()
  console.log(
    'Two independent HTTP clients, remote moves, rewind, reconnect, draw, new invitation and catalogue passed.',
  )
  const fallback = await open(320, 568)
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2' || type === 'webgl') return null
      return original.call(this, type, ...args)
    }
  })
  await fallback.reload()
  await expect(square(fallback, 'e2')).toBeVisible()
  await dimensions(fallback)
  await shot(fallback, 'small-fallback')
  const primary = fallback.getByRole('button', { name: /Новая партия/ })
  const r = await primary.boundingBox()
  assert.ok(r && r.y >= 0 && r.y + r.height <= 568)
  await fallback.context().close()
  assert.deepEqual(errors, [])
  console.log('320px WebGL fallback, primary action and no document overflow passed.')
} finally {
  await browser.close()
}
