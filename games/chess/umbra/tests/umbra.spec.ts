import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
const button = (p: Page, n: string) => p.getByRole('button', { name: n, exact: true })
const cell = (p: Page, at: string) => p.locator('[data-square="' + at + '"]')
const title = (p: Page, n: string) => expect(p.locator('.ct-panel h2')).toHaveText(n)
async function move(p: Page, a: string, b: string) {
  await cell(p, a).click()
  await cell(p, b).click()
  await p.getByRole('button', { name: /^(Подтвердить ход|Confirm move)/ }).click()
}
async function tap(p: Page, at: string, flipped = false) {
  const box = await p.locator('[data-ready=true] canvas').boundingBox()
  if (!box) throw Error('Missing 3D board')
  const ratio = box.width / box.height,
    half = Math.max(4.53 / ratio, 3.99)
  const camera = new OrthographicCamera(-half * ratio, half * ratio, half, -half, 0.1, 50)
  camera.position.set(0, 13, 10.1)
  camera.lookAt(0, 0.13, 0)
  camera.updateMatrixWorld()
  const s = flipped ? -1 : 1,
    pt = new Vector3(s * (at.charCodeAt(0) - 100.5), 0.09, s * (4.5 - Number(at[1]))).project(camera)
  await p.touchscreen.tap(box.x + ((pt.x + 1) * box.width) / 2, box.y + ((1 - pt.y) * box.height) / 2)
}
test('from catalogue through the phone lesson: choose the layer, seal the exit, escape and compare mate', async ({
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
  try {
    const p = await ctx.newPage()
    await p.goto('/')
    await p.getByRole('article').filter({ hasText: 'Изнанка' }).getByRole('link', { name: 'Играть' }).click()
    await expect(p.locator('.ct-brand')).toHaveText('Изнанка')
    await button(p, 'Обучение').click()
    await p.locator('[data-ready=true] canvas').waitFor()
    await tap(p, 'a1')
    await tap(p, 'a4')
    await p.getByRole('button', { name: /Подтвердить ход/ }).click()
    await button(p, 'Выбрать слой').click()
    await button(p, 'Развернуть доску').click()
    await tap(p, 'a4', true)
    await button(p, 'Явь · Белые, ладья').click()
    await expect(p.locator('.ub-inspect')).toContainText('Выход запечатан')
    await tap(p, 'a4', true)
    await button(p, 'Тень · Чёрные, ладья').click()
    await expect(p.locator('.ub-inspect')).toContainText('Тень')
    await tap(p, 'b4', true)
    await p.getByRole('button', { name: /Подтвердить ход/ }).click()
    await button(p, 'Спасти короля').click()
    await button(p, '2D').click()
    await cell(p, 'h8').click()
    await button(p, 'Перейти в Тень').click()
    await p.getByRole('button', { name: /Подтвердить ход/ }).click()
    await expect(cell(p, 'h8')).toHaveAccessibleName(/Тень.*якорь/)
    await button(p, 'Сравнить с якорем').click()
    await cell(p, 'h8').click()
    await expect(p.locator('.ub-outcome')).toContainText('Мат')
    await expect(p.locator('.ub-inspect')).toContainText('С якорем')
    await button(p, 'В меню').click()
    await button(p, 'English').click()
    await expect(p.locator('.ct-brand')).toHaveText('Umbra')
    await button(p, 'New game').click()
    await button(p, 'Start game').click()
    await move(p, 'e2', 'e4')
    await expect(p.getByText('History · 2', { exact: true })).toBeVisible()
    await button(p, 'Menu').click()
    await button(p, 'Tutorial').click()
    await button(p, 'Menu').click()
    await button(p, 'Continue').click()
    await p.reload()
    await button(p, 'Continue').click()
    await expect(p.getByText('History · 2', { exact: true })).toBeVisible()
  } finally {
    await ctx.close()
  }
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
    await cell(a, 'g1').click()
    await button(a, 'Перейти в Тень').click()
    await a.getByRole('button', { name: /Подтвердить ход/ }).click()
    await title(b, 'Ваш ход')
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
test('keyboard, local two-player and move sound preserve the chosen layer', async ({ page: p }) => {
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
  await button(p, '2D').click()
  await button(p, 'Звук').click()
  await button(p, 'С другом').click()
  await button(p, 'На одном устройстве').click()
  const board = p.getByRole('group', { name: 'Шахматная доска' })
  await board.focus()
  await board.press('Enter')
  await button(p, 'Перейти в Тень').click()
  await p.getByRole('button', { name: /Подтвердить ход/ }).click()
  expect(await p.locator('html').getAttribute('data-voices')).toBeNull()
  await button(p, 'Звук').click()
  await move(p, 'e7', 'e5')
  await expect
    .poll(async () => Number(await p.locator('html').getAttribute('data-voices')))
    .toBeGreaterThan(0)
  await button(p, 'Тень').click()
  await expect(cell(p, 'a1').locator('img')).toHaveCount(1)
  await expect(cell(p, 'e5').locator('img')).toHaveCount(0)
})
