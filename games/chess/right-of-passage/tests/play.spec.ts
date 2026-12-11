import { readFileSync } from 'node:fs'
import { devices, expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { Pawn } from '@chess-2/engine-sdk/geometry'
import { Envoy, create, positionFrom } from '../src/core/rules'

const game = '/diplomat/'
const cell = (page: Page, at: string) => page.locator('.ct-cell[data-square="' + at + '"]')
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const ply = (page: Page, number: number) => expect(page.getByTestId('match-status')).toHaveAttribute('data-ply', String(number))
const passes = (page: Page, side: 'white' | 'black', count: number) =>
  expect(page.getByTestId('passes-' + side)).toHaveText(String(count))
async function move(page: Page, from: string, to: string, touch = false) {
  if (touch) {
    await cell(page, from).tap()
    await cell(page, to).tap()
  } else {
    await cell(page, from).click()
    await cell(page, to).click()
  }
}
async function flat(page: Page) {
  await btn(page, '2D').click()
  await expect(page.locator('.ct-canvas canvas')).toHaveCount(0)
}
async function hotseat(page: Page) {
  await btn(page, 'С другом').click()
  await btn(page, 'На одном устройстве').click()
}

test('launches from the catalogue, teaches the premise first and preserves a saved game', async ({ page }) => {
  await page.goto('/')
  const title = page.getByRole('heading', { name: 'Дипломат', exact: true })
  await expect(title).toBeVisible()
  await page.getByRole('article').filter({ has: title }).getByRole('link', { name: 'Играть' }).click()
  await expect(page).toHaveURL(new RegExp(game + '$'))
  await flat(page)
  await hotseat(page)
  await move(page, 'e2', 'e4')
  await ply(page, 1)
  await btn(page, 'Меню').click()
  await btn(page, 'Обучение').click()
  const intro = page.getByRole('dialog')
  await expect(intro.getByRole('heading')).toHaveText('О чем игра')
  await expect(intro.getByText('Это гонка двух послов.', { exact: false })).toBeVisible()
  await expect(intro.getByText('Ферзей и шаха нет.', { exact: false })).toBeVisible()
  await intro.getByRole('button', { name: 'Назад' }).click()
  await expect(btn(page, 'Обучение')).toBeFocused()
  await btn(page, 'Обучение').click()
  await btn(page, 'К первому упражнению').click()
  await expect(page.getByRole('heading', { name: 'Перепрыгните заставу' })).toBeVisible()
  await cell(page, 'a1').click()
  await expect(page.getByText('Выберите посла на g6 и отмеченную цель g8.')).toBeVisible()
  await cell(page, 'g6').click()
  await expect(cell(page, 'g8')).toHaveAccessibleName(/прыжок за один пропуск/)
  await cell(page, 'g8').click()
  await passes(page, 'white', 0)
  await expect(cell(page, 'g7')).toHaveAccessibleName(/Чёрные · Пешка/)
  await expect(page.getByText('Теперь ход чёрных.', { exact: false })).toBeVisible()
  await btn(page, 'Выйти из обучения').click()
  await btn(page, 'Продолжить').click()
  await ply(page, 1)
  await expect(cell(page, 'e4')).toHaveAccessibleName(/Белые · Пешка/)
  await btn(page, 'Меню').click()
  await page.reload()
  await btn(page, 'Продолжить обучение').click()
  await btn(page, 'Показать ответ чёрных').click()
  await expect(cell(page, 'g8')).toHaveClass(/ct-danger/)
  await expect(page.getByText('Ладья h8 взяла g8 под бой.', { exact: false })).toBeVisible()
  await btn(page, 'Следующее упражнение').click()
  await move(page, 'a3', 'a1')
  await expect(cell(page, 'b1')).toHaveClass(/ct-danger/)
  await btn(page, 'Следующее упражнение').click()
  await passes(page, 'white', 0)
  await move(page, 'e4', 'e2')
  await passes(page, 'white', 1)
  await passes(page, 'black', 1)
  await expect(page.getByText('Десятая пара завершилась', { exact: false })).toBeVisible()
  await btn(page, 'Следующее упражнение').click()
  await move(page, 'f7', 'g8')
  await expect(page.getByText('Белые выиграли.', { exact: false })).toHaveCount(0)
  await btn(page, 'Показать ответ чёрных').click()
  await expect(page.getByText('Белые выиграли.', { exact: false })).toBeVisible()
  await btn(page, 'Следующее упражнение').click()
  await cell(page, 'g7').click()
  await btn(page, 'Допуск · 2 пропуска').click()
  await expect(cell(page, 'g8')).toHaveAccessibleName(/Допуск. Расход 2/)
  await cell(page, 'g8').click()
  await passes(page, 'white', 0)
  await btn(page, 'Показать ответ чёрных').click()
  await expect(page.getByText('Допуск действует, и белые выигрывают.', { exact: false })).toBeVisible()
  await btn(page, 'Следующее упражнение').click()
  await expect(cell(page, 'd7')).toHaveAccessibleName(/запасной выход открыт/)
  await move(page, 'c7', 'd7')
  await btn(page, 'Показать ответ чёрных').click()
  await expect(page.getByText('Посол удержал запасной выход', { exact: false })).toBeVisible()
  await btn(page, 'Завершить обучение').click()
  await hotseat(page)
  await expect(page.getByRole('heading', { name: 'Заменить текущую партию?' })).toBeVisible()
  await btn(page, 'Отмена').click()
  await btn(page, 'Назад').click()
  await btn(page, 'Продолжить').click()
  await ply(page, 1)
  await move(page, 'e7', 'e5')
  await ply(page, 2)
})

test('teaches all six exercises in English on a short touch screen with a flipped board', async ({ browser, baseURL }) => {
  const { userAgent, deviceScaleFactor } = devices['iPhone SE']
  const context = await browser.newContext({
    userAgent, deviceScaleFactor, hasTouch: true, isMobile: true, baseURL, viewport: { width: 375, height: 590 },
  })
  try {
    const page = await context.newPage()
    await page.goto(game)
    await btn(page, 'English').tap()
    await flat(page)
    await btn(page, 'Tutorial').tap()
    await expect(page.getByRole('dialog').getByText('Two envoys race', { exact: false })).toBeVisible()
    await btn(page, 'Start the first exercise').tap()
    await btn(page, 'Flip board').tap()
    await expect(btn(page, 'Flip board')).toHaveAttribute('aria-pressed', 'true')
    await move(page, 'g6', 'g8', true)
    await btn(page, 'Show Black’s reply').tap()
    await expect(page.getByText('The rook on h8 now controls g8.', { exact: false })).toBeVisible()
    await btn(page, 'Next exercise').tap()
    await move(page, 'a3', 'a1', true)
    await expect(page.getByText('The rook on a1 attacks b1.', { exact: false })).toBeVisible()
    await btn(page, 'Next exercise').tap()
    await move(page, 'e4', 'e2', true)
    await expect(page.getByText('both sides gained one.', { exact: false })).toBeVisible()
    await btn(page, 'Next exercise').tap()
    await move(page, 'f7', 'g8', true)
    await btn(page, 'Show Black’s reply').tap()
    await expect(page.getByText('White wins.', { exact: false })).toBeVisible()
    await btn(page, 'Next exercise').tap()
    await cell(page, 'g7').tap()
    await btn(page, 'Permit · 2 passes').tap()
    await expect(cell(page, 'g8')).toHaveAccessibleName(/Permit. Cost 2/)
    await cell(page, 'g8').tap()
    await passes(page, 'white', 0)
    await btn(page, 'Show Black’s reply').tap()
    await expect(page.getByText('The permit holds and White wins.', { exact: false })).toBeVisible()
    await btn(page, 'Next exercise').tap()
    await expect(cell(page, 'd7')).toHaveAccessibleName(/reserve exit open/)
    await move(page, 'c7', 'd7', true)
    await btn(page, 'Show Black’s reply').tap()
    await expect(page.getByText('The envoy held the reserve exit', { exact: false })).toBeVisible()
    await btn(page, 'Finish tutorial').tap()
    await expect(btn(page, 'Tutorial')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  } finally { await context.close() }
})

test('two clean clients use the copied invitation, recover after offline and spend a pass once', async ({ browser, baseURL }) => {
  const hostContext = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] })
  const guestContext = await browser.newContext({ baseURL })
  const host = await hostContext.newPage()
  const guest = await guestContext.newPage()
  try {
    await host.goto(game)
    await flat(host)
    await btn(host, 'С другом').click()
    await btn(host, 'Создать комнату').click()
    await expect(host.getByRole('heading', { name: 'Ждём соперника' })).toBeVisible()
    await move(host, 'e2', 'e4')
    await expect(cell(host, 'e2')).toHaveAccessibleName(/Белые · Пешка/)
    await btn(host, 'Скопировать ссылку').click()
    const invitation = await host.evaluate(() => navigator.clipboard.readText())
    expect(new URL(invitation).searchParams.has('room')).toBe(true)
    await guest.goto(invitation)
    await flat(guest)
    await ply(guest, 0)
    await ply(host, 0)
    await expect(btn(guest, 'Развернуть доску')).toHaveAttribute('aria-pressed', 'true')
    await move(host, 'e2', 'e4')
    await ply(guest, 1)
    await move(guest, 'd7', 'd5')
    await ply(host, 2)
    await guestContext.setOffline(true)
    await expect(guest.getByRole('alert')).toContainText('Связь прервалась')
    await move(host, 'e1', 'e2')
    await ply(host, 3)
    await ply(guest, 2)
    await guestContext.setOffline(false)
    await ply(guest, 3)
    await guest.reload()
    await ply(guest, 3)
    await move(guest, 'd5', 'd4')
    await ply(host, 4)
    await move(host, 'e2', 'e3')
    await ply(guest, 5)
    await move(guest, 'd4', 'd3')
    await ply(host, 6)
    // Let the server commit the jump and lose the reply. The ordinary client retries the same command.
    let discarded = false
    await host.route('**/commands', async route => {
      if (discarded || route.request().method() !== 'POST') return route.continue()
      const response = await route.fetch()
      expect(response.status()).toBe(200)
      discarded = true
      await route.abort('connectionreset')
    })
    await move(host, 'e3', 'c3')
    await ply(host, 7)
    await ply(guest, 7)
    expect(discarded).toBe(true)
    await passes(host, 'white', 0)
    await passes(guest, 'white', 0)
    await expect(cell(guest, 'c3')).toHaveAccessibleName(/Белые · Посол/)
    await expect(cell(guest, 'd3')).toHaveAccessibleName(/Чёрные · Пешка/)
    await btn(guest, 'Меню').click()
    await btn(guest, 'Обучение').click()
    await btn(guest, 'К первому упражнению').click()
    await btn(guest, 'English').click()
    await btn(guest, 'Leave tutorial').click()
    await btn(guest, 'Continue').click()
    await ply(guest, 7)
    await move(guest, 'h7', 'h6')
    await ply(host, 8)
  } finally { await Promise.all([hostContext.close(), guestContext.close()]) }
})

test('plays a full hotseat game to an exit, then resets on rematch', async ({ page }) => {
  await page.goto(game)
  await flat(page)
  await hotseat(page)
  const turns = [
    ['e2', 'e4'], ['h7', 'h6'], ['e1', 'e2'], ['h8', 'h7'], ['e2', 'f3'], ['g8', 'f6'],
    ['f3', 'g4'], ['f6', 'e4'], ['g4', 'g5'], ['a7', 'a6'], ['g5', 'g6'], ['a6', 'a5'], ['g6', 'g8'],
  ]
  for (const [index, [from, to]] of turns.entries()) {
    await move(page, from, to)
    await ply(page, index + 1)
  }
  await expect(page.getByRole('heading', { name: 'Ход · Чёрные' })).toBeVisible()
  await expect(page.getByText('выход удерживается до ответа соперника', { exact: false })).toBeVisible()
  await move(page, 'a5', 'a4')
  await expect(page.getByRole('heading', { name: 'Белые выиграли' })).toBeVisible()
  await btn(page, 'Реванш').click()
  await ply(page, 0)
  await passes(page, 'white', 1)
  await expect(cell(page, 'e1')).toHaveAccessibleName(/Белые · Посол/)
})

test('starts a normal engine game and makes a reply in the background worker', async ({ page }) => {
  await page.goto(game)
  await flat(page)
  await btn(page, 'Новая партия').click()
  await btn(page, 'Начать партию').click()
  await move(page, 'e2', 'e4')
  await ply(page, 2)
  await btn(page, 'Меню').click()
  await page.reload()
  await btn(page, 'Продолжить').click()
  await ply(page, 2)
  await expect(cell(page, 'e4')).toHaveAccessibleName(/Белые · Пешка/)
})

for (const [profile, label] of [['permit', 'Допуск за два пропуска'], ['reserve', 'Запасной выход']] as const) {
  test('keeps the ' + profile + ' profile across a copied invitation, reconnect and rematch', async ({ browser, baseURL }) => {
    const hostContext = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] })
    const guestContext = await browser.newContext({ baseURL })
    const host = await hostContext.newPage()
    const guest = await guestContext.newPage()
    try {
      await host.goto(game)
      await flat(host)
      await btn(host, 'С другом').click()
      await host.getByText('Правила партии · Два выхода', { exact: true }).click()
      await host.getByRole('combobox', { name: 'Режим', exact: true }).selectOption(profile, { timeout: 5000 })
      await btn(host, 'Создать комнату').click()
      await btn(host, 'Скопировать ссылку').click()
      const link = await host.evaluate(() => navigator.clipboard.readText())
      await guest.goto(link)
      await flat(guest)
      await ply(host, 0)
      await ply(guest, 0)
      for (const page of [host, guest]) {
        await expect(page.getByTestId('match-status')).toContainText(label)
        if (profile === 'reserve') await expect(cell(page, 'd7')).toHaveAccessibleName(/запасной выход ещё закрыт/)
      }
      await move(host, 'e2', 'e4')
      await ply(guest, 1)
      await move(guest, 'e7', 'e5')
      await ply(host, 2)
      await guestContext.setOffline(true)
      await expect(guest.getByRole('alert')).toContainText('Связь прервалась')
      await move(host, 'd2', 'd4')
      await ply(host, 3)
      await guestContext.setOffline(false)
      await ply(guest, 3)
      await guest.reload()
      await ply(guest, 3)
      await expect(guest.getByTestId('match-status')).toContainText(label)
      await move(guest, 'e5', 'd4')
      await ply(host, 4)
      await guest.getByText('Действия партии', { exact: true }).click()
      await btn(guest, 'Сдаться').click()
      await btn(guest, 'Подтвердить сдачу').click()
      await expect(host.getByRole('heading', { name: 'Белые выиграли' })).toBeVisible()
      await btn(host, 'Реванш').click()
      await btn(guest, 'Реванш').click()
      await ply(host, 0)
      await ply(guest, 0)
      await expect(host.getByTestId('match-status')).toContainText(label)
    } finally { await Promise.all([hostContext.close(), guestContext.close()]) }
  })
}

test('keeps the active game and keyboard moves when WebGL is lost', async ({ page }) => {
  await page.goto(game)
  await hotseat(page)
  const canvas = page.locator('.ct-canvas canvas')
  await expect(canvas).toBeVisible()
  await expect(page.locator('.ct-canvas')).toHaveAttribute('data-sculptures', '12')
  const board = page.getByRole('group', { name: 'Шахматная доска' })
  await board.focus()
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter']) {
    await page.keyboard.press(key)
  }
  await ply(page, 1)
  await canvas.evaluate(node => {
    const gl = (node as HTMLCanvasElement).getContext('webgl2')
    const loss = gl?.getExtension('WEBGL_lose_context')
    if (!loss) throw Error('Cannot exercise actual WebGL context loss')
    loss.loseContext()
  })
  await expect(btn(page, '2D')).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas).toHaveCount(0)
  await expect(cell(page, 'e4')).toHaveAccessibleName(/Белые · Пешка/)
  await expect.poll(() => page.locator('.ct-cell img').evaluateAll(nodes =>
    nodes.every(node => node instanceof HTMLImageElement && node.naturalWidth === 640 &&
      node.naturalHeight === 640 && node.currentSrc.includes('/sculpted-v1/')) && nodes.length)).toBe(30)
  await move(page, 'e7', 'e5')
  await ply(page, 2)
})

test('uses the game sculptures for pawn promotion for both armies', async ({ page }) => {
  const state = create(positionFrom({ e1: Envoy, e8: -Envoy, a7: Pawn, h2: -Pawn }))
  await page.addInitScript(saved => {
    localStorage.setItem('iva-table.right-of-passage.local', JSON.stringify(saved))
  }, { mode: 'hotseat', state, side: 'white', level: 4, seed: 1 })
  await page.goto(game)
  await flat(page)
  await btn(page, 'Продолжить').click()
  for (const [from, to, side, color, moveNumber] of [
    ['a7', 'a8', 'w', 'Белые', 1], ['h2', 'h1', 'b', 'Чёрные', 2],
  ] as const) {
    await move(page, from, to)
    const options = page.getByRole('group', { name: 'Превращение пешки' })
    await expect.poll(() => options.locator('img').evaluateAll(nodes =>
      nodes.filter(node => node instanceof HTMLImageElement && node.naturalWidth === 640)
        .map(node => new URL((node as HTMLImageElement).currentSrc).pathname.split('/').slice(-2).join('/')).sort(),
    )).toEqual(['bishop', 'knight', 'rook'].map(kind => 'sculpted-v1/' + side + '-' + kind + '.webp'))
    await options.getByRole('button', { name: 'Ладья' }).click()
    await ply(page, moveNumber)
    await expect(cell(page, to)).toHaveAccessibleName(new RegExp(color + ' · Ладья'))
  }
})

test('uses the last touch position when Safari reports a zero-coordinate release', async ({ page }) => {
  const probe = readFileSync(new URL('../../../../packages/chess-table/camera-probe.mjs', import.meta.url), 'utf8')
  await page.addInitScript({ content: probe.replace('export function ', 'function ') + '\ninstallCameraProbe(true)' })
  await page.goto(game)
  await hotseat(page)
  await btn(page, 'Развернуть доску').click()
  await page.waitForFunction(() => {
    const probe = (window as Window & { chessProbe?: unknown }).chessProbe as { history: { rawYaw: number }[] } | undefined
    const yaw = probe?.history.at(-1)?.rawYaw
    return yaw !== undefined && Math.abs(Math.abs(yaw) - 172) < 1
  })

  for (const [at, height] of [['e2', .24], ['e4', .04]] as const) {
    await page.evaluate(async ({ at, height }) => {
      const probe = (window as Window & { chessProbe?: unknown }).chessProbe as {
        canvas: HTMLCanvasElement
        project(x: number, y: number, z: number): [number, number]
      }
      const [clientX, clientY] = probe.project(at.charCodeAt(0) - 100.5, height, 4.5 - Number(at[1]))
      const touch = { pointerId: 7, pointerType: 'touch', bubbles: true, isPrimary: true }
      probe.canvas.dispatchEvent(new PointerEvent('pointerdown', { ...touch, clientX, clientY }))
      probe.canvas.dispatchEvent(new PointerEvent('pointerup', { ...touch, clientX: 0, clientY: 0 }))
      await new Promise(resolve => requestAnimationFrame(resolve))
    }, { at, height })
  }
  await ply(page, 1)
  await flat(page)
  await expect(cell(page, 'e4')).toHaveAccessibleName(/Белые · Пешка/)
})
