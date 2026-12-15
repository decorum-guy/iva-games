import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
import { cameraSides, fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { name, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { advance, create, moves } from '../src/core/rules'
import { searchTwoFaced } from '../src/core/engine'

// A cooperative five-ply mate from the published starting position. The
// knight arriving on d2 becomes a long-range attacker and takes the queen on d8.
const mate = ['d2c3', 'd7d6', 'b1d2', 'd6c5', 'd2d8']
const labels = ['', 'Пешка', 'Конь', 'Слон', 'Ладья', 'Ферзь', 'Король']
const button = (page: Page, title: string) => page.getByRole('button', { name: title, exact: true })
const cell = (page: Page, address: string) => page.locator('[data-square="' + address + '"]')
const heading = (page: Page, title: string) => expect(page.locator('.ct-panel h2')).toHaveText(title)
const rows = (page: Page) => page.locator('.tf-history li')

async function move(page: Page, coordinates: string, promotion?: number, tap = false) {
  const from = cell(page, coordinates.slice(0, 2)), to = cell(page, coordinates.slice(2))
  if (tap) await from.tap()
  else await from.click()
  await expect(to).toHaveAttribute('aria-label', /цель|destination/)
  if (tap) await to.tap()
  else await to.click()
  if (promotion) await button(page, labels[promotion]).click()
}

async function tapRotatedSpatialSquare(page: Page, address: string, height: number) {
  const box = await page.locator('[data-ready=true] canvas').boundingBox()
  if (!box) throw Error('Spatial board unavailable')
  const selectedAngle = await page.getByRole('combobox', { name: 'Ракурс доски' }).inputValue()
  const side = cameraSides.find(value => value === selectedAngle)
  if (!side) throw Error(`Unknown board angle: ${selectedAngle}`)
  const camera = new OrthographicCamera()
  fitChessCamera(camera, box.width, box.height, side)
  const at = square(address)
  const point = new Vector3(3.5 - at % 8, height, Math.floor(at / 8) - 3.5).project(camera)
  await page.touchscreen.tap(box.x + (1 + point.x) * box.width / 2, box.y + (1 - point.y) * box.height / 2)
}

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
    && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
}

test('the full phone lesson returns to a saved hotseat game, which ends by mate', async ({ browser, baseURL }) => {
  test.setTimeout(150_000)
  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
  try {
    const page = await phone.newPage()
    const camera = readFileSync(new URL('../../../../packages/chess-table/camera-probe.mjs', import.meta.url), 'utf8')
    await page.addInitScript({ content: camera.replace('export function ', 'function ') + '\ninstallCameraProbe(true)' })
    await page.goto('/')
    await page.getByRole('article').filter({ hasText: 'Двуликие' }).getByRole('link', { name: 'Играть' }).click()
    await button(page, '2D').click()
    await button(page, 'С другом').click()
    await button(page, 'На одном устройстве').click()
    await heading(page, 'Ходят белые')
    await move(page, mate[0], undefined, true)
    await page.reload()
    await button(page, 'Продолжить').click()
    await expect(rows(page)).toHaveText(['Пешка d2 → c3'])
    await button(page, 'Меню').click()
    await button(page, 'Обучение').click()
    await page.getByTestId('tutorial-start').click()
    await heading(page, 'Два удара пешки')
    await cell(page, 'e3').tap()
    await cell(page, 'a4').tap()
    await expect(page.getByRole('status')).toContainText('С тёмной e3')
    await button(page, 'Отмена').tap()
    await button(page, 'Развернуть доску').tap()
    await expect(page.locator('.ct-files span').first()).toHaveText('h')
    await move(page, 'e3e4', undefined, true)
    await move(page, 'g8h8', undefined, true)
    await move(page, 'e4d5', undefined, true)
    await button(page, 'Следующий этюд').tap()
    await heading(page, 'Прыжок с шахом')
    await button(page, '3D').tap()
    await expect(page.locator('[data-ready=true] canvas')).toBeVisible({ timeout: 45_000 })
    await page.getByRole('combobox', { name: 'Ракурс доски' }).selectOption('far-right')
    // The projected touch uses the destination angle, so wait for the visible board to reach it.
    await page.waitForFunction(() => {
      const probe = (window as Window & {
        chessProbe?: { canvas: HTMLCanvasElement; history: { rawYaw: number; pitch: number }[] }
      }).chessProbe
      const last = probe?.history.at(-1)
      return probe?.canvas.isConnected && !!last && Math.abs(last.rawYaw + 164) < .05 && Math.abs(last.pitch - 54) < .05
    })
    await tapRotatedSpatialSquare(page, 'b1', .25)
    await expect(button(page, 'Отмена')).toBeVisible()
    await expect(page.locator('.tf-forms')).toContainText('Конь')
    await tapRotatedSpatialSquare(page, 'c3', .03)
    await expect(page.getByText(/Закройте шах чёрной ладьёй/)).toBeVisible()
    await button(page, '2D').tap()
    await move(page, 'd7c7', undefined, true)
    await button(page, 'Следующий этюд').tap()
    await heading(page, 'Луч и прыжок ферзя')
    await move(page, 'd1d4', undefined, true)
    await move(page, 'b8c8', undefined, true)
    await move(page, 'd4c6', undefined, true)
    await button(page, 'Следующий этюд').tap()
    await move(page, 'b7b8', 5, true)
    await expect(page.getByRole('status')).toContainText('До короля шесть клеток')
    await button(page, 'Назад').tap()
    await button(page, 'Конь').tap()
    await expect(page.getByRole('status')).toContainText('Конь с b8')
    await button(page, 'К своей партии').tap()
    await heading(page, 'Ходят чёрные')
    await expect(rows(page)).toHaveText(['Пешка d2 → c3'])
    for (const turn of mate.slice(1)) await move(page, turn, undefined, true)
    await heading(page, 'Белые победили')
    await expect(page.getByText('Мат.', { exact: true })).toBeVisible()
    await page.reload()
    await button(page, 'Последняя партия').click()
    await expect(rows(page)).toHaveCount(5)
    await button(page, 'Реванш').tap()
    await heading(page, 'Ходят белые')
    await expect(rows(page)).toHaveCount(0)
    await fits(page)
  } finally { await phone.close() }
})

test('two seats finish by mate, see identical journals, and vote for a rematch concurrently', async ({ browser, baseURL }) => {
  const host = await browser.newContext({ baseURL, viewport: { width: 1280, height: 640 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const guest = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  try {
    const a = await host.newPage(), b = await guest.newPage()
    const errors: string[] = []
    a.on('pageerror', e => errors.push(e.message)); b.on('pageerror', e => errors.push(e.message))
    await a.goto('/two-faced/')
    await button(a, '2D').click()
    await button(a, 'С другом').click()
    await button(a, 'Создать комнату').click()
    await button(a, 'Скопировать ссылку').click()
    await expect(a.getByRole('status')).toContainText('Ссылка скопирована')
    const invite = await a.evaluate(() => navigator.clipboard.readText())
    expect(invite).toBe(await a.getByLabel('Пригласительная ссылка').inputValue())
    expect(new URL(invite).pathname).toBe('/two-faced/')
    expect([...new URL(invite).searchParams.keys()]).toEqual(['room'])
    await b.goto(invite)
    await button(b, '2D').click()
    await heading(a, 'Ваш ход')
    await heading(b, 'Ход соперника')
    await cell(b, 'b1').tap()
    const card = b.getByRole('region', {name:'Ходы фигуры'})
    await expect(card).toContainText('Конь · b1')
    await expect(card).toContainText('Белые · ⚪')
    await expect(card.locator('[data-at]').first()).toHaveAttribute('data-at','h1')
    await expect(b.locator('.ct-target, .ct-capture')).toHaveCount(0)
    await button(b, 'Справочник ходов').tap()
    const guide = b.getByRole('dialog', { name: 'Справочник ходов' })
    await expect(guide).toBeVisible()
    await expect(guide.getByRole('button', {name:'Конь',exact:true})).toHaveAttribute('aria-pressed','true')

    // With white at the bottom, keyboard navigation begins on a1.
    const board = a.getByRole('group', { name: 'Шахматная доска' })
    await board.focus()
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter']) await a.keyboard.press(key)
    await expect(cell(a, 'c3')).toHaveAccessibleName(/цель/)
    for (const key of ['ArrowLeft', 'ArrowUp', 'Enter']) await a.keyboard.press(key)
    await expect(b.locator('.tf-panel-heading h2')).toHaveText('Ваш ход')
    await expect(guide).toBeVisible()
    await guide.getByRole('button', { name: 'Закрыть' }).tap()
    await expect(b.locator('dialog')).toHaveCount(0)
    await heading(b, 'Ваш ход')
    await move(b, mate[1], undefined, true)
    await heading(a, 'Ваш ход')
    await move(a, mate[2])
    await heading(b, 'Ваш ход')
    await b.reload()
    await heading(b, 'Ваш ход')
    await button(b, 'Меню').click()
    await button(b, 'Продолжить').click()
    await move(b, mate[3], undefined, true)
    await heading(a, 'Ваш ход')
    await move(a, mate[4])
    for (const p of [a, b]) {
      await heading(p, 'Белые победили')
      await expect(p.getByText('Мат.', { exact: true })).toBeVisible()
      await p.locator('.tf-history summary').click()
      await expect(rows(p)).toHaveCount(5)
    }
    expect(await rows(a).allTextContents()).toEqual(await rows(b).allTextContents())
    // Both votes can be sent against the same final revision. Each seat
    // should see a fresh board even before either receives the other's poll.
    await Promise.all([button(a, 'Реванш').click(), button(b, 'Реванш').tap()])
    await heading(a, 'Ваш ход')
    await heading(b, 'Ход соперника')
    await b.goto(invite)
    await heading(b, 'Ход соперника')
    await move(a, mate[0])
    await heading(b, 'Ваш ход')
    await move(b, mate[1], undefined, true)
    await expect(rows(a)).toHaveCount(2)
    expect(await rows(a).allTextContents()).toEqual(await rows(b).allTextContents())
    await fits(a); await fits(b)
    expect(errors).toEqual([])
  } finally { await host.close(); await guest.close() }
})

function readMove(text: string): Move {
  const match = /([a-h][1-8]) [×→] ([a-h][1-8])(?: = ([А-Яа-яЁё]+))?/.exec(text)
  if (!match) throw Error('Unreadable move in visible match history: ' + text)
  return { from: square(match[1]), to: square(match[2]), ...(match[3] && { promotion: labels.indexOf(match[3]) }) }
}

test('a human-side driver plays the shipped Worker to a board result', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/two-faced/')
  await button(page, '2D').click()
  await button(page, 'Новая партия').click()
  await page.getByLabel('Движок · уровень').selectOption('1')
  await button(page, 'Начать партию').click()
  let state = create()
  while (!state.end && state.ply < 600) {
    if (state.position.turn === 'white') {
      await heading(page, 'Ваш ход')
      const pick = searchTwoFaced(state, 8, {
        policy: 'activity', seed: 126210 + state.ply, maxDepth: 3, nodeLimit: 700, timeLimitMs: Infinity,
      }).action
      if (!pick) throw Error('Missing white move')
      await move(page, name(pick.from) + name(pick.to), pick.promotion)
    }
    const row = rows(page).nth(state.ply)
    await expect(row).toBeAttached()
    const reported = readMove((await row.textContent())!)
    expect(moves(state)).toContainEqual(reported)
    state = advance(state, reported)
  }
  expect(state.end).toBeTruthy()
  await heading(page, state.end!.winner ? labelsForWinner[state.end!.winner] : 'Ничья')
  await test.info().attach('played-game', { body: JSON.stringify({ result: state.end, log: await rows(page).allTextContents() }), contentType: 'application/json' })
  await button(page, 'Реванш').click()
  await expect(rows(page)).toHaveCount(0)
  await heading(page, 'Ваш ход')
})
const labelsForWinner = { white: 'Белые победили', black: 'Чёрные победили' }
