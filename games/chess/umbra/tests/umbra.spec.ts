import { readFileSync } from 'node:fs'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
import { Bishop, King, Rook, square } from '@chess-2/engine-sdk/geometry'
import { create } from '../src/core/umbra'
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
test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })

  test('from catalogue through the lesson: choose the layer, seal the exit, escape and compare mate', async ({ page: p }) => {
    const probe = readFileSync(new URL('../../../../packages/chess-table/camera-probe.mjs', import.meta.url), 'utf8')
    await p.addInitScript({ content: probe.replace('export function ', 'function ') + '\ninstallCameraProbe(true)' })
    await p.goto('/')
    await p.getByRole('article').filter({ hasText: 'Изнанка' }).getByRole('link', { name: 'Играть' }).click()
    await expect(p.locator('.ct-brand')).toHaveText('Изнанка')
    await button(p, 'Обучение').click()
    await p.getByTestId('tutorial-start').click()
    await p.locator('[data-ready=true] canvas').waitFor()
    await tap(p, 'a1')
    await tap(p, 'a4')
    await button(p, 'Выбрать слой').click()
    await button(p, 'Развернуть доску').click()
    // Both rooks must actually be under the finger when testing the layer picker.
    await p.waitForFunction(() => {
      const probe = (window as Window & { chessProbe?: { canvas: HTMLCanvasElement; history: { rawYaw: number }[] } }).chessProbe
      const yaw = probe?.history.at(-1)?.rawYaw
      return probe?.canvas.isConnected && yaw !== undefined && Math.abs(Math.abs(yaw) - 180) < .1
    })
    await tap(p, 'a4', true)
    await expect(p.getByRole('group', { name: 'Фигура на a4' })).toBeVisible()
    await button(p, 'Явь · Белые, ладья').click()
    await expect(p.locator('.ub-inspect')).toContainText('Выход запечатан')
    await tap(p, 'a4', true)
    await button(p, 'Тень · Чёрные, ладья').click()
    await expect(p.locator('.ub-inspect')).toContainText('Тень')
    await tap(p, 'b4', true)
    await button(p, 'Спасти короля').click()
    await tap(p, 'h8', true)
    await button(p, 'Перейти в Тень').click()
    const preview = p.locator('.ub-shift-confirm')
    await expect(preview).toContainText('h8')
    await expect(preview).toContainText(/якор/i)
    await button(p, 'Отмена').click()
    await expect(preview).toHaveCount(0)
    await expect(button(p, 'Сравнить с якорем')).toHaveCount(0)
    await button(p, 'Перейти в Тень').click()
    await button(p, 'Подтвердить переход в Тень').click()
    await button(p, '2D').click()
    await expect(cell(p, 'h8')).toHaveAccessibleName(/Тень.*якорь/)
    const symbols = cell(p, 'h8').locator('.ct-layer-marker')
    expect(await symbols.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(10)
    await button(p, 'Сравнить с якорем').click()
    await cell(p, 'h8').click()
    await expect(p.locator('.ub-outcome')).toContainText('Мат')
    await expect(p.locator('.ub-inspect')).toContainText('С якорем')
    await button(p, 'Защитить без подсказки').click()
    await expect(p.locator('.ct-panel [role="status"]')).not.toContainText('e3')
    await cell(p, 'e3').tap()
    await button(p, 'Перейти в Явь').tap()
    await expect(p.locator('.ub-outcome')).toContainText('Король остался на месте')
    await expect(cell(p, 'e3')).toHaveAccessibleName(/Явь.*ладья.*якорь/i)
    await button(p, 'Назад').tap()
    await expect(cell(p, 'e3')).toHaveAccessibleName(/Тень.*ладья/i)
    await button(p, 'Перейти в Явь').tap()
    await button(p, 'В меню').click()
    await button(p, 'Новая партия').click()
    await expect(button(p, 'Начать партию')).toBeVisible()
  })

  test('an English Worker game resumes after visiting the tutorial and reloading', async ({ page }) => {
    await page.goto('/umbra/')
    await button(page, '2D').click()
    await button(page, 'English').click()
    await expect(page.locator('.ct-brand')).toHaveText('Umbra')
    await button(page, 'New game').click()
    await button(page, 'Start game').click()
    for (const [language, groupName, view] of [
      ['Русский', 'Видимые слои', 'Тень'],
      ['English', 'Visible layers', 'Both layers'],
    ]) {
      await button(page, language).click()
      const layers = page.getByRole('group', { name: groupName })
      await layers.getByRole('button', { name: view }).click()
      await expect(layers.getByRole('button', { pressed: true })).toHaveText(view)
      await page.evaluate(async () => { await document.fonts.ready })
      const geometry = await layers.getByRole('button').evaluateAll(buttons => buttons.map(button => {
        const bounds = button.getBoundingClientRect()
        const text = document.createRange()
        text.selectNodeContents(button)
        const label = text.getBoundingClientRect()
        return {
          name: button.textContent ?? '', height: bounds.height,
          offsetX: Math.abs(label.left + label.width / 2 - bounds.left - bounds.width / 2),
          offsetY: Math.abs(label.top + label.height / 2 - bounds.top - bounds.height / 2),
        }
      }))
      expect(geometry).toHaveLength(3)
      for (const { name, height, offsetX, offsetY } of geometry) {
        expect(height, name).toBeGreaterThanOrEqual(44)
        expect(offsetX, name).toBeLessThanOrEqual(1)
        expect(offsetY, name).toBeLessThanOrEqual(1)
      }
    }
    await move(page, 'e2', 'e4')
    await expect(page.getByText('History · 2', { exact: true })).toBeVisible()
    await button(page, 'Menu').click()
    await button(page, 'Tutorial').click()
    await page.getByTestId('tutorial-start').click()
    await button(page, 'Leave tutorial').click()
    await button(page, 'Continue').click()
    await page.reload()
    await button(page, 'Continue').click()
    await expect(page.getByText('History · 2', { exact: true })).toBeVisible()
  })
})

test('actual copied invitation, both layers, disconnect, sealed king checkmate and same-room rematch', async ({
  browser,
  baseURL,
}) => {
  const host = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] }),
    guest = await browser.newContext({
      viewport: { width: 360, height: 640 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    })
  try {
    const a = await host.newPage(),
      b = await guest.newPage()
    await a.goto('/umbra/')
    await button(a, '2D').click()
    await button(a, 'С другом').click()
    await button(a, 'Создать комнату').click()
    await button(a, 'Скопировать ссылку').click()
    const url = await a.evaluate(() => navigator.clipboard.readText())
    expect(url).toBe(await a.getByLabel('Пригласительная ссылка').inputValue())
    await b.goto(url)
    await button(b, '2D').click()
    await title(a, 'Ваш ход')
    const hostCommands: unknown[] = []
    a.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/commands'))
        hostCommands.push(request.postDataJSON().command)
    })
    await cell(a, 'g1').click()
    await button(a, 'Перейти в Тень').click()
    await expect(a.locator('.ub-shift-confirm')).toContainText('g1')
    await button(a, 'Отмена').click()
    await title(a, 'Ваш ход')
    await title(b, 'Ход соперника')
    await expect(cell(b, 'g1')).toHaveAccessibleName(/Явь.*конь/i)
    expect(hostCommands).toEqual([])
    await button(a, 'Перейти в Тень').click()
    await button(a, 'Подтвердить переход в Тень').click()
    await title(b, 'Ваш ход')
    expect(hostCommands).toEqual([{ kind: 'shift', layer: 0, from: 6 }])
    await expect(cell(b, 'g1')).toHaveAccessibleName(/Тень.*якорь/)
    await move(b, 'e7', 'e5')
    await title(a, 'Ваш ход')
    await guest.setOffline(true)
    await expect(b.getByRole('alert')).toContainText('Связь прервалась')
    await move(a, 'f2', 'f3')
    await guest.setOffline(false)
    await title(b, 'Ваш ход')
    await b.goto(url)
    await title(b, 'Ваш ход')
    await move(b, 'a7', 'a6')
    await title(a, 'Ваш ход')
    await move(a, 'g1', 'f3')
    await title(b, 'Ваш ход')
    await move(b, 'b7', 'b6')
    await title(a, 'Ваш ход')
    await button(a, 'Тень').click()
    await move(a, 'f3', 'e1')
    await button(a, 'Оба слоя').click()
    await expect(cell(a, 'e1').locator('img')).toHaveCount(2)
    await title(b, 'Ваш ход')
    await move(b, 'a6', 'a5')
    await title(a, 'Ваш ход')
    await move(a, 'g2', 'g4')
    await title(b, 'Ваш ход')
    await move(b, 'd8', 'h4')
    await title(a, 'Чёрные победили')
    await title(b, 'Чёрные победили')
    await expect(a.locator('.ct-panel p').first()).toHaveText('Мат')
    await button(a, 'Реванш').click()
    await expect(button(a, 'Ждём соперника')).toBeDisabled()
    await expect
      .poll(async () => {
        await button(b, 'Реванш')
          .click({ timeout: 1000 })
          .catch(() => {})
        return a.locator('.ct-panel h2').textContent()
      })
      .toBe('Ваш ход')
    await title(b, 'Ход соперника')
    expect(new URL(b.url()).search).toBe(new URL(url).search)
  } finally {
    await host.close()
    await guest.close()
  }
})
test('keyboard and hotseat distinguish entering, cancelling and leaving Shadow', async ({ page: p }) => {
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.addInitScript(() => {
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      document.documentElement.dataset.voices = String(
        Number(document.documentElement.dataset.voices ?? 0) + 1,
      )
      return create.call(this)
    }
  })
  await p.goto('/umbra/')
  await button(p, 'English').click()
  await button(p, '2D').click()
  await button(p, 'Sound').click()
  await button(p, 'With a friend').click()
  await button(p, 'On one device').click()
  const board = p.getByRole('group', { name: 'Chessboard' })
  await board.focus()
  await board.press('Enter')
  await button(p, 'Cross to Shadow').dblclick()
  await expect(p.getByText('History · 0', { exact: true })).toBeVisible()
  const preview = p.locator('.ub-shift-confirm')
  await expect(preview).toContainText('a1')
  await expect(preview).toContainText(/anchor/i)
  await button(p, 'Cancel').press('Enter')
  const enterShadow = button(p, 'Cross to Shadow')
  await expect(enterShadow).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(preview).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await expect(enterShadow).toBeFocused()
  await expect(p.getByText('History · 0', { exact: true })).toBeVisible()
  await expect(cell(p, 'a1')).toHaveAccessibleName(/Waking.*rook/i)
  await button(p, 'Cross to Shadow').click()
  await button(p, 'Confirm crossing to Shadow').click()
  await expect(cell(p, 'a1')).toHaveAccessibleName(/Shadow.*anchored/i)
  expect(await p.locator('html').getAttribute('data-voices')).toBeNull()
  await button(p, 'Sound').click()
  await move(p, 'e7', 'e5')
  await expect
    .poll(async () => Number(await p.locator('html').getAttribute('data-voices')))
    .toBeGreaterThan(0)
  await button(p, 'Shadow').click()
  await expect(cell(p, 'a1').locator('img')).toHaveCount(1)
  await expect(cell(p, 'e5').locator('img')).toHaveCount(0)
  await move(p, 'a1', 'a3')
  await button(p, 'Both layers').click()
  await move(p, 'a7', 'a6')
  await cell(p, 'a3').click()
  await button(p, 'Cross to Waking').click()
  await expect(cell(p, 'a3')).toHaveAccessibleName(/Waking.*rook.*anchored/i)
  await expect(p.getByText('History · 5', { exact: true })).toBeVisible()
  await expect(preview).toHaveCount(0)
})

test('a rook marks captures on its selected layer and can seal an occupied square on the other', async ({ page }) => {
  const waking = Array<number>(64).fill(0)
  const shadow = Array<number>(64).fill(0)
  waking[square('a1')] = King
  waking[square('h8')] = -King
  waking[square('c7')] = -Rook
  shadow[square('c3')] = Rook
  shadow[square('c5')] = -Bishop
  const state = create({ board: waking, turn: 'black', castle: 0, ep: -1, quiet: 0 }, shadow)
  await page.addInitScript(saved => {
    localStorage.setItem('iva-table.umbra.local', JSON.stringify({ state: saved, mode: 'hotseat', side: 'black', level: 3, seed: 42 }))
    localStorage.setItem('iva-table.umbra.settings', JSON.stringify({ ru: true, three: false, sound: false, side: 'black', level: 3 }))
  }, state)
  await page.goto('/umbra/')
  await page.getByRole('button', { name: /^Продолжить/ }).click()
  await cell(page,'c7').click()
  await expect(cell(page,'c3').locator('.ct-layer-pass')).toBeVisible()
  await expect(cell(page,'c3').locator('.ct-capture')).toHaveCount(0)
  await cell(page,'c3').click()
  await expect(cell(page,'c3').locator('img')).toHaveCount(2)
  await cell(page,'c3').click()
  await button(page,'Тень · Белые, ладья').click()
  await expect(cell(page,'c5').locator('.ct-capture')).toBeVisible()
  await expect(cell(page,'c5').locator('.ct-target')).toHaveCount(0)
  await cell(page,'c5').click()
  await expect(cell(page,'c5')).toHaveAccessibleName(/Тень.*Белые, ладья/)
  await expect(cell(page,'c3')).toHaveAccessibleName(/Явь.*Чёрные, ладья/)
})

test('a capture commits on its target and a promoting capture waits for the chosen piece', async ({ page }) => {
  await page.goto('/umbra/')
  await button(page, '2D').click()
  await button(page, 'С другом').click()
  await button(page, 'На одном устройстве').click()

  await move(page, 'a2', 'a4')
  await move(page, 'b7', 'b5')
  await move(page, 'a4', 'b5')
  await expect(cell(page, 'b5')).toHaveAccessibleName(/Явь.*Белые, пешка/)
  await expect(page.getByText('История · 3', { exact: true })).toBeVisible()
  await move(page, 'h7', 'h5')
  await move(page, 'b5', 'b6')
  await move(page, 'h5', 'h4')
  await move(page, 'b6', 'b7')
  await move(page, 'h4', 'h3')

  await move(page, 'b7', 'a8')
  const choice = page.locator('.ub-promotion')
  for (const piece of ['ферзь', 'ладья', 'слон', 'конь'])
    await expect(choice.getByRole('button', { name: 'Белые, ' + piece, exact: true })).toBeVisible()
  const board = page.getByRole('group', { name: 'Шахматная доска' })
  await choice.getByRole('button', { name: 'Белые, конь', exact: true }).press('Escape')
  await expect(choice).toHaveCount(0)
  await expect(board).toBeFocused()
  await expect(cell(page, 'b7')).toHaveClass(/ct-selected/)
  await cell(page, 'a8').click()
  await button(page, 'Отмена').press('Enter')
  await expect(choice).toHaveCount(0)
  await expect(board).toBeFocused()
  await expect(cell(page, 'b7')).toHaveClass(/ct-selected/)
  await expect(page.getByText('История · 8', { exact: true })).toBeVisible()
  await expect(cell(page, 'b7')).toHaveAccessibleName(/Белые, пешка/)
  await expect(cell(page, 'a8')).toHaveAccessibleName(/Чёрные, ладья/)
  await move(page, 'b7', 'a8')
  await choice.getByRole('button', { name: 'Белые, конь', exact: true }).click()
  await expect(cell(page, 'a8')).toHaveAccessibleName(/Явь.*Белые, конь/)
  await expect(page.getByText('История · 9', { exact: true })).toBeVisible()
})

test('a repeated tap on the Shadow entry button leaves confirmation pending', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 768, height: 1024 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  })
  try {
    const page = await context.newPage()
    await page.goto('/umbra/')
    await button(page, '2D').tap()
    await button(page, 'С другом').tap()
    await button(page, 'На одном устройстве').tap()
    await cell(page, 'e2').tap()
    const trigger = button(page, 'Перейти в Тень')
    await trigger.scrollIntoViewIfNeeded()
    const bounds = await trigger.boundingBox()
    if (!bounds) throw Error('Shadow entry button unavailable')
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2
    await page.touchscreen.tap(x, y)
    await page.touchscreen.tap(x, y)
    await expect(page.getByText('История · 0', { exact: true })).toBeVisible()
    await expect(cell(page, 'e2')).toHaveAccessibleName(/Явь.*Белые, пешка/)
    await button(page, 'Подтвердить переход в Тень').tap()
    await expect(page.getByText('История · 1', { exact: true })).toBeVisible()
    await expect(cell(page, 'e2')).toHaveAccessibleName(/Тень.*Белые, пешка.*якорь/)
  } finally {
    await context.close()
  }
})
