import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
async function flat(page: Page) {
  const button = page.getByRole('button', { name: 'Вид доски: 2D', exact: true })
  if (await button.count()) await button.click()
}
async function clickSquare(page: Page, square: string) {
  await page.locator(`button[data-square="${square}"]`).click()
}
const readSave = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('signal:save:1') ?? 'null'))
test('3D entry, real move, bot reply, recovery, settings and save protection', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Начать партию', exact: true })).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Начать партию', exact: true }).click()
  await flat(page)
  await page.getByRole('button', { name: 'Развернуть', exact: true }).click()
  await expect(page.locator('.player-row strong').first()).toHaveText('Белые')
  await expect(page.locator('.player-row strong').last()).toHaveText('Чёрные')
  await page.getByRole('button', { name: 'Развернуть', exact: true }).click()
  await clickSquare(page, 'e2')
  await clickSquare(page, 'e4')
  await expect.poll(async () => (await readSave(page))?.state.ply).toBe(2)
  const before = await readSave(page)
  await page.reload()
  await expect.poll(async () => (await readSave(page))?.state.ply).toBe(2)
  await expect(page.getByRole('heading', { name: 'Ход: Белые' })).toBeVisible()
  await page.getByRole('button', { name: 'Меню', exact: true }).click()
  await page.getByRole('button', { name: 'Новая партия', exact: true }).click()
  await page.getByRole('button', { name: 'Начать партию', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Новая партия' })).toBeVisible()
  await page.getByRole('button', { name: 'Отмена', exact: true }).click()
  expect((await readSave(page)).state).toEqual(before.state)
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await page.getByRole('button', { name: 'Язык', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'To move: White' })).toBeVisible()
  const dims = await page.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    h: document.documentElement.scrollHeight,
    iw: innerWidth,
    ih: innerHeight,
  }))
  expect(dims.w).toBeLessThanOrEqual(dims.iw + 1)
  expect(dims.h).toBeLessThanOrEqual(dims.ih + 1)
  expect(errors).toEqual([])
})
test('all interactive lessons use real moves and preserve normal saves', async ({ page }) => {
  await page.goto('/')
  await flat(page)
  await page.getByRole('button', { name: 'Начать партию', exact: true }).click()
  const before = await readSave(page)
  await page.getByRole('button', { name: 'Меню', exact: true }).click()
  await page.getByRole('button', { name: 'Обучение', exact: true }).click()
  await page.getByTestId('tutorial-start').click()
  for (const [i, [from, to]] of [
    ['c3', 'b1'],
    ['c3', 'd5'],
    ['h4', 'f5'],
    ['g2', 'g3'],
  ].entries()) {
    await expect(page.getByRole('heading', { name: `Урок ${i + 1}/4` })).toBeVisible()
    if (i===0) {
      await clickSquare(page,'d5')
      await expect(page.locator('.lesson-card')).toContainText('Без связи')
    }
    if (i>=2) await clickSquare(page,from)
    await clickSquare(page, to)
    if (i===1) {
      await page.getByRole('button',{name:'Показать ответ чёрных'}).click()
      await page.locator('.chess-lesson-nav').getByRole('button',{name:'Назад'}).click()
      await page.getByRole('button',{name:'Показать ответ чёрных'}).click()
    }
    await expect(
      page.getByRole('button', { name: i === 3 ? 'Завершить обучение' : 'Дальше', exact: true }),
    ).toBeVisible()
    expect((await readSave(page)).state).toEqual(before.state)
    await page
      .getByRole('button', { name: i === 3 ? 'Завершить обучение' : 'Дальше', exact: true })
      .click()
    expect(from).toBeTruthy()
  }
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
  expect((await readSave(page)).state).toEqual(before.state)
})
test('hotseat legal checkmate, final history and another game', async ({ page }) => {
  await page.goto('/')
  await flat(page)
  await page.locator('summary').click()
  await page.getByRole('combobox', { name: 'С другом', exact: true }).selectOption('local')
  await page.getByRole('button', { name: 'Начать партию', exact: true }).click()
  for (const [from, to] of [
    ['f2', 'f3'],
    ['e7', 'e5'],
    ['g2', 'g4'],
    ['d8', 'h4'],
    ['a2', 'a3'],
    ['g8', 'f6'],
  ]) {
    await clickSquare(page, from)
    await clickSquare(page, to)
  }
  await expect(
    page.getByRole('heading', { name: 'Чёрные победили', exact: true }).last(),
  ).toBeVisible()
  expect((await readSave(page)).state.result.reason).toBe('checkmate')
  await page.getByRole('button', { name: 'История', exact: true }).click()
  await expect(page.locator('.history-list li')).toHaveCount(6)
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await page.getByRole('button', { name: 'Ещё партия', exact: true }).click()
  await page.getByRole('button', { name: 'Начать партию', exact: true }).click()
  expect((await readSave(page)).state.ply).toBe(0)
})

test('delayed room polling never rolls back an acknowledged move', async ({ page }) => {
  const { createGame, applyMove, square } = await import('../../src/core')
  const base = {
    roomId: 'qa-signal',
    side: 'white',
    revision: 1,
    state: createGame(),
    players: { white: { name: 'One' }, black: { name: 'Two' } },
    status: 'playing',
  }
  let latest = base,
    gets = 0,
    release: (() => Promise<void>) | undefined
  await page.addInitScript(() => {
    localStorage.setItem('signal:settings:1', JSON.stringify({ view: '2d', sound: false }))
    localStorage.setItem(
      'signal:room:1',
      JSON.stringify({ roomId: 'qa-signal', token: 'a'.repeat(43), side: 'white' }),
    )
  })
  await page.route('**/api/signal/rooms/qa-signal', async (route) => {
    gets++
    if (gets === 2) {
      release = () => route.fulfill({ json: base })
      return
    }
    await route.fulfill({ json: latest })
  })
  await page.route('**/api/signal/rooms/qa-signal/commands', async (route) => {
    latest = {
      ...base,
      revision: 2,
      state: applyMove(base.state, { from: square('e2'), to: square('e4') }),
    }
    await route.fulfill({ json: latest })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ход: Белые', exact: true })).toBeVisible()
  await expect.poll(() => !!release).toBe(true)
  await clickSquare(page, 'e2')
  await clickSquare(page, 'e4')
  await expect(page.getByRole('heading', { name: 'Ход: Чёрные', exact: true })).toBeVisible()
  await release!()
  await page.waitForTimeout(100)
  await expect(page.getByRole('heading', { name: 'Ход: Чёрные', exact: true })).toBeVisible()
  await expect(page.locator('[data-square="e4"] svg')).toBeVisible()
  await expect(page.locator('[data-square="e2"] svg')).toHaveCount(0)
})

test('reconnect waits for its snapshot and discards a stale persisted command', async ({
  page,
}) => {
  const { createGame, applyMove, square } = await import('../../src/core')
  let state = createGame()
  state = applyMove(state, { from: square('e2'), to: square('e4') })
  state = applyMove(state, { from: square('e7'), to: square('e5') })
  const snapshot = {
    roomId: 'qa-signal',
    side: 'white',
    revision: 3,
    state,
    players: { white: { name: 'One' }, black: { name: 'Two' } },
    status: 'playing',
  }
  const releases: (() => Promise<void>)[] = []
  let unlocked = false
  await page.addInitScript(() => {
    localStorage.setItem('signal:settings:1', JSON.stringify({ view: '2d', sound: false }))
    localStorage.setItem(
      'signal:room:1',
      JSON.stringify({ roomId: 'qa-signal', token: 'a'.repeat(43), side: 'white' }),
    )
    localStorage.setItem(
      'signal:pending-command:1',
      JSON.stringify({
        roomId: 'qa-signal',
        revision: 0,
        id: 'old-command',
        command: { from: 12, to: 28 },
      }),
    )
  })
  await page.route('**/api/signal/rooms/qa-signal', async (route) => {
    if (!unlocked) {
      releases.push(() => route.fulfill({ json: snapshot }))
      return
    }
    await route.fulfill({ json: snapshot })
  })
  await page.route('**/api/signal/rooms/qa-signal/commands', (route) =>
    route.fulfill({ status: 409, json: { error: 'staleRevision' } }),
  )
  await page.goto('/')
  await expect.poll(() => releases.length).toBeGreaterThan(0)
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('signal:pending-command:1')))
    .toBeNull()
  await expect(page.locator('.room-loading')).toBeVisible()
  await expect(page.locator('[data-square]')).toHaveCount(0)
  unlocked = true
  await Promise.all(releases.map((release) => release()))
  await expect(page.getByRole('heading', { name: 'Ход: Белые', exact: true })).toBeVisible()
  await expect(page.locator('[data-square="e4"] svg')).toBeVisible()
  await expect(page.locator('[data-square="e5"] svg')).toBeVisible()
})

test('the short phone keeps setup, piece selection and moves in view', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone layout')
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addInitScript(() => {
    localStorage.setItem('signal:settings:1', JSON.stringify({ view: '2d', sound: false, level: 1 }))
  })
  await page.goto('/')
  const start = page.getByRole('button', { name: 'Начать партию', exact: true })
  await expect(start).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.command-panel select').first()).toBeInViewport({ ratio: 1 })
  await start.click()
  const board = page.locator('.board-frame .board2d')
  await expect(board).toBeInViewport({ ratio: 1 })
  expect((await board.boundingBox())!.width).toBeGreaterThan(280)
  await clickSquare(page, 'e2')
  await expect(page.locator('.inspector-piece')).toBeInViewport({ ratio: 1 })
  await clickSquare(page, 'e4')
  await expect.poll(async () => (await readSave(page))?.state.ply).toBe(2)
  await expect(page.locator('.command-panel .move-caption')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.inspector > p')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Вернуть ход', exact: true })).toBeInViewport({ ratio: 1 })
  expect(await page.locator('.command-panel').evaluate(element => element.scrollTop)).toBe(0)
  await page.setViewportSize({ width: 390, height: 600 })
  await clickSquare(page, 'd2')
  await expect(page.locator('.inspector-piece')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Вернуть ход', exact: true })).toBeInViewport({ ratio: 1 })
  expect(await page.locator('.command-panel').evaluate(element => element.scrollTop)).toBe(0)
  await page.getByRole('button', { name: 'История', exact: true }).click()
  await expect(page.getByRole('dialog').locator('.match-summary')).toContainText(/ход/i)
})
