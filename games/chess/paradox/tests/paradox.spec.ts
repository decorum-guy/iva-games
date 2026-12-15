import { King, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import { create } from '../src/core/paradox'
import { readFileSync } from 'node:fs'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
const button = (p: Page, n: string) => p.getByRole('button', { name: n, exact: true })
const cell = (p: Page, at: string) => p.locator('[data-square="' + at + '"]')
const title = (p: Page, n: string) => expect(p.locator('.ct-panel h2')).toHaveText(n)
async function move(p: Page, a: string, b: string) {
  await cell(p, a).click()
  await cell(p, b).click()
}
async function tap(p: Page, at: string, flipped = false) {
  const box = await p.locator('[data-ready=true] canvas').boundingBox()
  if (!box) throw Error('Missing 3D board')
  const camera = new OrthographicCamera()
  fitChessCamera(camera, box.width, box.height)
  const s = flipped ? -1 : 1,
    pt = new Vector3(s * (at.charCodeAt(0) - 100.5), 0.09, s * (4.5 - Number(at[1]))).project(camera)
  await p.touchscreen.tap(box.x + ((pt.x + 1) * box.width) / 2, box.y + ((1 - pt.y) * box.height) / 2)
}
test('catalogue and phone lesson: real splits, two committed coins and rejected unsafe capture', async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })
  const p = await ctx.newPage()
  const camera = readFileSync(new URL('../../../../packages/chess-table/camera-probe.mjs', import.meta.url), 'utf8')
  await p.addInitScript({ content: camera.replace('export function ', 'function ') + '\ninstallCameraProbe(true)' })
  await p.goto('/')
  await p.getByRole('article').filter({ hasText: 'Парадокс' }).getByRole('link', { name: 'Играть' }).click()
  await expect(p.locator('.ct-brand')).toHaveText('Парадокс')
  await button(p, 'Обучение').click()
  await p.getByTestId('tutorial-start').click()
  await p.locator('[data-ready=true] canvas').waitFor()
  await tap(p, 'e4')
  await button(p, 'Расщепить').click()
  await tap(p, 'd6')
  await tap(p, 'f6')
  await button(p, '2D').click()
  await expect(p.locator('.ct-fragment')).toHaveCount(2)
  await expect(p.locator('.ct-links line')).toHaveCount(2)
  await button(p, 'Проба пары').click()
  await cell(p, 'c3').click()
  const half = cell(p, 'd5').locator('.ct-tag')
  await expect(half).toHaveText('½')
  expect(await half.evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThan(10)
  await cell(p, 'd5').click()
  await expect(p.locator('.px-coins li')).toHaveCount(0)
  await p.getByRole('button', { name: /^Бросить монету/ }).click()
  await expect(p.locator('.px-coins li')).toHaveCount(2)
  await expect(p.locator('.px-coins li').first()).toContainText('Атакующий')
  const previous = p.viewportSize()!
  await p.setViewportSize({ width: 568, height: 320 })
  for (const option of ['Если конь промахнётся', 'Если ладья уйдёт']) {
    await expect(button(p, option)).toBeInViewport({ ratio: 1 })
  }
  await p.setViewportSize(previous)
  await button(p, 'Ловушка для короля').click()
  await button(p, '3D').click()
  await button(p, 'Развернуть доску').click()
  await p.locator('[data-ready=true] canvas').waitFor()
  // The destination is on the far rank until the visible rotation has finished.
  await p.waitForFunction(() => {
    const probe = (window as Window & { chessProbe?: { canvas: HTMLCanvasElement; history: { rawYaw: number }[] } }).chessProbe
    const yaw = probe?.history.at(-1)?.rawYaw
    return probe?.canvas.isConnected && yaw !== undefined && Math.abs(Math.abs(yaw) - 180) < .1
  })
  await tap(p, 'e1', true)
  await tap(p, 'e2', true)
  await title(p, 'Король защищён')
  await button(p, 'В меню').click()
  await ctx.close()
})

test('the engine replies to a direct move, and a lesson preserves the saved match', async ({ page: p }) => {
  await p.goto('/paradox/')
  await button(p, '2D').click()
  await button(p, 'English').click()
  await expect(p.locator('.ct-brand')).toHaveText('Paradox')
  await button(p, 'New game').click()
  await button(p, 'Start game').click()
  await move(p, 'e2', 'e4')
  await expect(p.locator('summary').filter({ hasText: 'History' })).toContainText('2')
  await button(p, 'Menu').click()
  await button(p, 'Tutorial').click()
  await p.getByTestId('tutorial-start').click()
  await button(p, 'Leave tutorial').click()
  await button(p, 'Continue').click()
  await p.reload()
  await button(p, 'Continue').click()
  await expect(p.locator('summary').filter({ hasText: 'History' })).toContainText('2')
})

test('actual copied invitation, steps from both seats, disconnect, checkmate and same-room rematch', async ({
  browser,
  baseURL,
}) => {
  const host = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] })
  const guest = await browser.newContext({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })
  try {
    const a = await host.newPage(),
      b = await guest.newPage()
    await a.goto('/paradox/')
    await button(a, '2D').click()
    await button(a, 'С другом').click()
    await button(a, 'Создать комнату').click()
    await button(a, 'Скопировать ссылку').click()
    const link = await a.evaluate(() => navigator.clipboard.readText())
    expect(link).toBe(await a.getByLabel('Пригласительная ссылка').inputValue())
    await b.goto(link)
    await button(b, '2D').click()
    await title(a, 'Ваш ход')
    await title(b, 'Ход соперника')
    await move(a, 'f2', 'f3')
    await title(b, 'Ваш ход')
    await move(b, 'e7', 'e5')
    await title(a, 'Ваш ход')
    await guest.setOffline(true)
    await expect(b.getByRole('alert')).toContainText('Связь прервалась')
    await move(a, 'g2', 'g4')
    await guest.setOffline(false)
    await title(b, 'Ваш ход')
    await b.goto(link)
    await title(b, 'Ваш ход')
    await move(b, 'd8', 'h4')
    await title(a, 'Чёрные победили')
    await title(b, 'Чёрные победили')
    await expect(a.locator('.ct-panel p').first()).toHaveText('Мат')
    await button(a, 'Реванш').click()
    await expect(button(a, 'Ждём соперника')).toBeDisabled()
    await expect.poll(() => b.locator('.ct-panel h2').textContent()).toBe('Чёрные победили')
    await b.waitForTimeout(1400)
    await button(b, 'Реванш').click()
    await title(a, 'Ваш ход')
    await b.reload()
    await title(b, 'Ход соперника')
    expect(new URL(b.url()).search).toBe(new URL(link).search)
  } finally {
    await host.close()
    await guest.close()
  }
})
test('paired pawn capture is replayed unchanged in both clients after reload', async ({
  browser,
  baseURL,
}) => {
  const host = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] }),
    guest = await browser.newContext()
  try {
    const a = await host.newPage(),
      b = await guest.newPage()
    await a.goto('/paradox/')
    await button(a, '2D').click()
    await button(a, 'С другом').click()
    await button(a, 'Создать комнату').click()
    await button(a, 'Скопировать ссылку').click()
    await b.goto(await a.evaluate(() => navigator.clipboard.readText()))
    await button(b, '2D').click()
    await title(a, 'Ваш ход')
    await cell(a, 'e2').click()
    await button(a, 'Расщепить').click()
    await cell(a, 'e3').click()
    await cell(a, 'e4').click()
    await title(b, 'Ваш ход')
    await move(b, 'd7', 'd5')
    await title(a, 'Ваш ход')
    await move(a, 'e4', 'd5')
    await title(b, 'Ход соперника')
    await button(a, 'Изменить выбор').click()
    await expect(a.locator('.px-coins li')).toHaveCount(0)
    await cell(a, 'd5').click()
    await a.getByRole('button', { name: /^Бросить монету/ }).click()
    await expect(a.locator('.px-coins li')).toHaveCount(1)
    const result = await a.locator('.px-coins').innerText()
    await expect(b.locator('.px-coins')).toHaveText((await a.locator('.px-coins').textContent()) ?? '')
    await b.reload()
    await expect(b.locator('.px-coins')).toBeVisible()
    expect(await b.locator('.px-coins').innerText()).toBe(result)
    await b.getByText('История · 3', { exact: true }).click()
    await b.locator('.ct-details ol li').last().getByRole('button').click()
    await title(b, 'Повтор хода')
    expect(await b.locator('.px-coins').innerText()).toBe(result)
  } finally {
    await host.close()
    await guest.close()
  }
})

test('a promotion waits for the selected piece and commits a single move', async ({ page }) => {
  const board = Array<number>(64).fill(0)
  board[square('e1')] = King
  board[square('h8')] = -King
  board[square('b7')] = Pawn
  board[square('a8')] = -Rook
  const state = create({ board, turn: 'white', castle: 0, ep: -1, quiet: 0 })
  await page.addInitScript((state) => {
    localStorage.setItem('iva-table.paradox.local', JSON.stringify({ state, mode: 'hotseat', side: 'white', level: 1, seed: 1 }))
  }, state)
  await page.goto('/paradox/')
  await button(page, '2D').click()
  await button(page, 'Продолжить').click()
  await move(page, 'b7', 'a8')
  await expect(page.locator('.ct-details summary').filter({ hasText: 'История' })).toHaveCount(0)
  await expect(cell(page, 'b7')).toHaveAttribute('aria-label', /Белые, пешка/)
  await expect(page.locator('.px-promo')).toHaveCount(4)
  await button(page, 'Изменить выбор').click()
  await cell(page, 'a8').click()
  await page.getByRole('button', { name: /^Белые, конь/ }).click()
  await expect(cell(page, 'a8')).toHaveAttribute('aria-label', /Белые, конь/)
  await expect(page.getByText('История · 1', { exact: true })).toBeVisible()
  await expect(page.locator('.px-coins li')).toHaveCount(0)
})

test('keyboard split and the sound setting apply to the committed action', async ({page}) => {
  await page.addInitScript(() => {
    const oscillator = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      document.documentElement.dataset.voices = String(Number(document.documentElement.dataset.voices ?? 0) + 1)
      return oscillator.call(this)
    }
  })
  await page.goto('/paradox/')
  await button(page, '2D').click()
  await button(page, 'Звук').click()
  await button(page, 'Обучение').click()
  await page.getByTestId('tutorial-start').click()
  const board = page.getByRole('group', {name:'Шахматная доска'})
  await board.focus()
  for (const key of ['ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowUp','ArrowUp','ArrowUp','Enter']) await board.press(key)
  await button(page, 'Расщепить').click()
  await cell(page,'d6').click()
  await cell(page,'f6').click()
  await expect(page.locator('.ct-fragment')).toHaveCount(2)
  expect(await page.locator('html').getAttribute('data-voices')).toBeNull()
  await button(page, 'Звук').click()
  await button(page, 'Проба пары').click()
  await move(page,'c3','d5')
  await page.getByRole('button', { name: /^Бросить монету/ }).click()
  await expect.poll(async () => Number(await page.locator('html').getAttribute('data-voices'))).toBeGreaterThan(0)
})
