import { expect, test } from '@playwright/test'
import type { Page, Route } from '@playwright/test'
import { Knight, Pawn, name, square } from '@chess-2/engine-sdk/geometry'
import { apply, preview } from '../src/core/rules'
import type { Move, State } from '../src/core/rules'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cell = (page: Page, at: number) => page.locator('[data-square="' + name(at) + '"]')
const myTurn = (page: Page) => expect(page.getByRole('heading', { name: 'Ваш ход', exact: true })).toBeVisible()

// Every major stake includes a black pawn or knight. Cooperatively expose that
// exact piece, so the real, random server draw always leads to a linked capture.
function exposeLinkedPiece(start: State): Move[] {
  const targets = start.initialPairs.map(pair => pair.black)
  const pawn = targets.find(at => start.position.board[at] === -Pawn)
  if (pawn !== undefined) {
    const neighbor = pawn % 8 === 7 ? -1 : 1
    const ours = pawn - 40 + neighbor
    return [{ from: ours, to: ours + 16 }, { from: pawn, to: pawn - 16 }, { from: ours + 16, to: pawn - 16 }]
  }
  const knight = targets.find(at => start.position.board[at] === -Knight)
  if (knight === undefined) throw Error('Major stake has neither a black pawn nor a knight')
  const line = knight === square('b8')
    ? ['d2d4', 'b8c6', 'd4d5', 'h7h6', 'd5c6']
    : ['e2e4', 'g8f6', 'e4e5', 'a7a6', 'e5f6']
  return line.map(pair => ({ from: square(pair.slice(0, 2)), to: square(pair.slice(2)) }))
}

async function play(page: Page, move: Move, touch = false) {
  const from = cell(page, move.from), to = cell(page, move.to)
  if (touch) await from.tap()
  else await from.click()
  await expect(to.locator('i')).toBeVisible()
  if (touch) await to.tap()
  else await to.click()
}

test('two guests share the open deal, pay both losses once, restore their seats and agree on the rematch draw', async ({ browser, baseURL }) => {
  const host = await browser.newContext({ baseURL, viewport: { width: 1280, height: 760 },
    permissions: ['clipboard-read', 'clipboard-write'] })
  const guest = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  let release: (() => void) | undefined
  try {
    const white = await host.newPage(), black = await guest.newPage()
    const errors: string[] = []
    for (const p of [white, black]) p.on('pageerror', err => errors.push(err.message))
    await white.goto('/doubles/')
    await button(white, '2D').click()
    await button(white, 'С другом').click()
    const creating = white.waitForResponse(r => r.url().endsWith('/api/doubles/rooms') && r.request().method() === 'POST')
    await button(white, 'Создать комнату').click()
    const initial = (await (await creating).json()).state as State
    await button(white, 'Скопировать ссылку').click()
    await expect(white.getByRole('status')).toContainText('Ссылка скопирована')
    const invite = await white.evaluate(() => navigator.clipboard.readText())
    expect(invite).toBe(await white.getByLabel('Пригласительная ссылка').inputValue())
    const url = new URL(invite)
    expect(url.pathname).toBe('/doubles/')
    expect([...url.searchParams.keys()]).toEqual(['room'])
    await black.goto(invite)
    await button(black, '2D').click()
    const deals = (p: Page) => p.locator('.db-pairs li')
    await expect(deals(white)).toHaveCount(6)
    await expect(deals(black)).toHaveCount(6)
    expect(await deals(black).allTextContents()).toEqual(await deals(white).allTextContents())
    for (const page of [white, black]) await button(page, 'К доске').click()
    const line = exposeLinkedPiece(initial)
    let state = initial
    const first = line[0]
    const recorded: string[] = []
    let fail = true
    const dropConfirmation = async (route: Route) => {
      recorded.push(route.request().postData()!)
      if (!fail) return route.continue()
      const accepted = await route.fetch()
      expect(accepted.status()).toBe(200)
      await route.abort('connectionclosed')
    }
    await white.route('**/commands', dropConfirmation)
    await myTurn(white)
    await play(white, first)
    state = apply(state, { kind: 'move', move: first })
    await myTurn(black)
    await expect(white.getByRole('alert')).toBeVisible()
    fail = false
    await white.reload()
    await expect.poll(() => recorded.length).toBeGreaterThanOrEqual(2)
    expect(recorded[1]).toBe(recorded[0])
    await white.unroute('**/commands', dropConfirmation)
    for (const move of line.slice(1, -1)) {
      const byBlack = state.position.turn === 'black'
      const actor = byBlack ? black : white
      await myTurn(actor)
      await play(actor, move, byBlack)
      state = apply(state, { kind: 'move', move })
    }
    await myTurn(white)
    const capture = line.at(-1)!
    const { victim, twin } = preview(state.position, capture)
    expect(victim).not.toBeNull()
    expect(twin).not.toBeNull()
    const pollUrl = new URL('/api/doubles/rooms/' + url.searchParams.get('room'), url).href
    let received!: () => void
    const captured = new Promise<void>(resolve => { received = resolve })
    const delay = new Promise<void>(resolve => { release = resolve })
    let polls = 0
    await white.route(pollUrl, async route => {
      if (++polls > 1) return route.continue()
      const headers = { ...route.request().headers() }
      // This intercepted poll needs the full old snapshot, even if the current
      // browser already has an ETag for it and would normally receive 304.
      delete headers['if-none-match']
      delete headers['if-modified-since']
      const old = await route.fetch({ headers })
      expect(old.status()).toBe(200)
      expect((await old.json()).state).toEqual(state)
      received()
      await delay
      await route.fulfill({ response: old })
    })
    await captured
    await guest.setOffline(true)
    await cell(white, capture.from).click()
    await expect(cell(white, victim!.at).locator('img')).toBeVisible()
    await expect(cell(white, twin!.at).locator('img')).toBeVisible()
    const accepted = white.waitForResponse(r => r.url().endsWith('/commands') && r.request().method() === 'POST')
    await cell(white, capture.to).click()
    const final = apply(state, { kind: 'move', move: capture })
    expect((await (await accepted).json()).state).toEqual(final)
    expect(final.log.at(-1)?.losses.map(loss => loss.reason)).toEqual(['capture', 'twin'])
    release!()
    await expect.poll(() => polls).toBeGreaterThan(1)
    await expect(cell(white, twin!.at).locator('img')).toHaveCount(0)
    await guest.setOffline(false)
    await black.goto(invite)
    await myTurn(black)
    await expect(cell(black, twin!.at).locator('img')).toHaveCount(0)
    await black.getByText('Действия партии', { exact: true }).click()
    await button(black, 'Сдаться').click()
    await expect(black.getByRole('heading', { name: 'Сдаться?' })).toBeVisible()
    await button(black, 'Сдаться').click()
    await expect(button(white, 'Реванш')).toBeVisible()
    await Promise.all([button(white, 'Реванш').click(), button(black, 'Реванш').tap()])
    await expect(deals(white)).toHaveCount(6)
    await expect(deals(black)).toHaveCount(6)
    expect(await deals(black).allTextContents()).toEqual(await deals(white).allTextContents())
    await expect(black).toHaveURL(invite)
    expect(errors).toEqual([])
  } finally {
    release?.()
    await Promise.all([host.close(), guest.close()])
  }
})
