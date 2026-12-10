import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { initialPosition, name, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { advance, create, moves } from '../src/core/rules'
import { searchDoubles } from '../src/core/engine'

const button = (page: Page, title: string) => page.getByRole('button', { name: title, exact: true })
const cell = (page: Page, at: string) => page.locator('[data-square="' + at + '"]')
const rows = (page: Page) => page.locator('.db-history li')
const heading = (page: Page, title: string) => expect(page.locator('.ct-panel h2')).toHaveText(title)
const labels = ['', 'Пешка', 'Конь', 'Слон', 'Ладья', 'Ферзь', 'Король']
// There are no captures in this mate, so all six drawn pairs remain in play.
const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4']

async function readDeal(page: Page) {
  // Read the same numbered markers a player can inspect before the first move.
  const markers = page.locator('[data-square] .ct-tag')
  await expect(markers).toHaveCount(12)
  const tags = await markers.evaluateAll(elements => elements.map(el => ({
    at: el.closest('[data-square]')!.getAttribute('data-square')!, tag: el.textContent!,
  })))
  const pairs = [...new Set(tags.map(t => t.tag))].sort().map((tag, index) => {
    const partners = tags.filter(t => t.tag === tag).sort((a, b) => a.at[1].localeCompare(b.at[1]))
    expect(partners).toHaveLength(2)
    expect(Number(partners[0].at[1])).toBeLessThan(3)
    expect(Number(partners[1].at[1])).toBeGreaterThan(6)
    return { id: index + 1, white: square(partners[0].at), black: square(partners[1].at) }
  })
  expect(pairs).toHaveLength(6)
  return pairs
}

async function makeMove(page: Page, coordinates: string, promotion?: number, tap = false) {
  const from = cell(page, coordinates.slice(0, 2)), to = cell(page, coordinates.slice(2))
  if (tap) await from.tap()
  else await from.click()
  await expect(to).toHaveAccessibleName(/цель|destination/)
  if (tap) await to.tap()
  else await to.click()
  if (promotion) await button(page, labels[promotion]).click()
  const confirm = page.getByRole('button', { name: /Подтвердить взятие/ })
  if (await confirm.isVisible()) await confirm.click()
}

test('independent host and guest see one open deal, a mate, and the same fresh rematch board', async ({ browser, baseURL }) => {
  const host = await browser.newContext({ baseURL, viewport: { width: 1280, height: 640 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const guest = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
  try {
    const a = await host.newPage(), b = await guest.newPage()
    await a.goto('/')
    await a.getByRole('article').filter({ hasText: 'Двойники' }).getByRole('link', { name: 'Играть' }).click()
    await button(a, '2D').click()
    await button(a, 'С другом').click()
    await button(a, 'Создать комнату').click()
    await button(a, 'Скопировать ссылку').click()
    await expect(a.getByRole('status')).toContainText('Ссылка скопирована')
    const invite = await a.evaluate(() => navigator.clipboard.readText())
    expect(invite).toBe(await a.getByLabel('Пригласительная ссылка').inputValue())
    expect(new URL(invite).pathname).toBe('/doubles/')
    expect([...new URL(invite).searchParams.keys()]).toEqual(['room'])
    await b.goto(invite)
    await button(b, '2D').click()
    await Promise.all([button(a, 'К доске').click(), button(b, 'К доске').tap()])
    await heading(a, 'Ваш ход')
    await heading(b, 'Ход соперника')
    const deal = await readDeal(a)
    expect(await readDeal(b)).toEqual(deal)
    await b.reload()
    await heading(b, 'Ход соперника')
    expect(await readDeal(b)).toEqual(deal)
    for (const [ply, move] of mate.entries()) {
      const current = ply % 2 ? b : a
      await heading(current, 'Ваш ход')
      await makeMove(current, move, undefined, current === b)
    }
    for (const p of [a, b]) {
      await heading(p, 'Чёрные победили')
      await expect(p.getByText('Мат.', { exact: true })).toBeVisible()
      await expect(rows(p)).toHaveCount(4)
    }
    expect(await rows(a).allTextContents()).toEqual(await rows(b).allTextContents())
    await Promise.all([button(a, 'Реванш').click(), button(b, 'Реванш').tap()])
    await Promise.all([button(a, 'К доске').click(), button(b, 'К доске').tap()])
    await heading(a, 'Ваш ход')
    await heading(b, 'Ход соперника')
    expect(await readDeal(b)).toEqual(await readDeal(a))
    await b.goto(invite)
    await heading(b, 'Ход соперника')
    await makeMove(a, 'e2e4')
    await heading(b, 'Ваш ход')
    await makeMove(b, 'e7e5', undefined, true)
    await expect(rows(a)).toHaveCount(2)
    expect(await rows(a).allTextContents()).toEqual(await rows(b).allTextContents())
  } finally { await host.close(); await guest.close() }
})

function readMove(text: string): Move {
  const match = /([a-h][1-8]) [×→] ([a-h][1-8])(?: = ([А-Яа-яЁё]+))?/.exec(text)
  if (!match) throw Error('Unreadable move in visible history: ' + text)
  return { from: square(match[1]), to: square(match[2]), ...(match[3] && { promotion: labels.indexOf(match[3]) }) }
}

test('the real Worker plays the displayed six-pair deal through a board result', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/doubles/')
  await button(page, '2D').click()
  await button(page, 'Новая партия').click()
  await page.getByLabel('Движок · уровень').selectOption('1')
  await button(page, 'Начать партию').click()
  await button(page, 'К доске').click()
  const pairs = await readDeal(page)
  let state = create({ ...initialPosition(), pairs })
  while (!state.end && state.ply < 600) {
    if (state.position.turn === 'white') {
      await heading(page, 'Ваш ход')
      const pick = searchDoubles(state, 8, {
        policy: 'activity', seed: 126210 + state.ply, maxDepth: 3, nodeLimit: 700, timeLimitMs: Infinity,
      }).action
      if (!pick) throw Error('Missing white move')
      await makeMove(page, name(pick.from) + name(pick.to), pick.promotion)
    }
    const row = rows(page).nth(state.ply)
    await expect(row).toBeAttached()
    const reported = readMove((await row.textContent())!)
    expect(moves(state)).toContainEqual(reported)
    state = advance(state, reported)
  }
  expect(state.end).toBeTruthy()
  await heading(page, state.end!.winner ? (state.end!.winner === 'white' ? 'Белые победили' : 'Чёрные победили') : 'Ничья')
  await test.info().attach('played-game', { body: JSON.stringify({ pairs, result: state.end, log: await rows(page).allTextContents() }), contentType: 'application/json' })
  await page.reload()
  await button(page, 'Последняя партия').click()
  await expect(rows(page)).toHaveCount(state.ply)
  await button(page, 'Реванш').click()
  await button(page, 'К доске').click()
  await heading(page, 'Ваш ход')
  await expect(rows(page)).toHaveCount(0)
  await readDeal(page)
})
