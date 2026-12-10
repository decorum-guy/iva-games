import { expect, test } from '@playwright/test'
import type { Page, Route } from '@playwright/test'
import type { State } from '../src/core/rules'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cell = (page: Page, at: string) => page.locator('[data-square="' + at + '"]')
const myTurn = (page: Page) => expect(page.getByRole('heading', { name: 'Ваш ход', exact: true })).toBeVisible()

async function selectTarget(page: Page, from: string, to: string) {
  await cell(page, from).click()
  await expect(cell(page, to).locator('i')).toBeVisible()
  await cell(page, to).click()
}

test('the copied guest link restores a borrowed capture and its reply without rolling the board back', async ({ browser, baseURL }) => {
  const host = await browser.newContext({ baseURL, viewport: { width: 1280, height: 760 },
    permissions: ['clipboard-read', 'clipboard-write'] })
  const guest = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  let release: (() => void) | undefined
  try {
    const white = await host.newPage(), black = await guest.newPage()
    const errors: string[] = []
    for (const p of [white, black]) p.on('pageerror', err => errors.push(err.message))
    await white.goto('/borrowed-strike/')
    await button(white, '2D').click()
    await button(white, 'С другом').click()
    await button(white, 'Создать комнату').click()
    await button(white, 'Скопировать ссылку').click()
    await expect(white.getByRole('status')).toContainText('Ссылка скопирована')
    const invite = await white.evaluate(() => navigator.clipboard.readText())
    expect(invite).toBe(await white.getByLabel('Пригласительная ссылка').inputValue())
    const url = new URL(invite)
    expect(url.pathname).toBe('/borrowed-strike/')
    expect([...url.searchParams.keys()]).toEqual(['room'])
    await black.goto(invite)
    await button(black, '2D').click()
    for (const [page, from, to] of [[white, 'b1', 'c3'], [black, 'd7', 'd6'], [white, 'c3', 'b5'], [black, 'd8', 'd7']] as const) {
      await myTurn(page)
      await selectTarget(page, from, to)
    }

    // Hold the real queen-on-d7 snapshot until white's capture is visible.
    await myTurn(white)
    const pollUrl = new URL('/api/borrowed-strike/rooms/' + url.searchParams.get('room'), url).href
    let received!: () => void
    const captured = new Promise<void>(resolve => { received = resolve })
    const delay = new Promise<void>(resolve => { release = resolve })
    let polls = 0
    await white.route(pollUrl, async route => {
      if (++polls > 1) return route.continue()
      const old = await route.fetch()
      expect((await old.json()).state.ply).toBe(4)
      received()
      await delay
      await route.fulfill({ response: old })
    })
    await captured
    await guest.setOffline(true)
    await selectTarget(white, 'b5', 'd7')
    const accepted = white.waitForResponse(r => r.url().endsWith('/commands'))
    await button(white, 'Нанести удар').click()
    const state = (await (await accepted).json()).state as State
    expect(state.log.at(-1)).toMatchObject({ piece: 2, captured: -5, borrowed: true })
    expect(state.position.board[51]).toBe(2)
    release!()
    await expect.poll(() => polls).toBeGreaterThan(1)
    await expect(cell(white, 'd7').locator('img')).toHaveAttribute('src', /w-knight/)
    await guest.setOffline(false)
    await black.goto(invite)
    await myTurn(black)
    await expect(cell(black, 'd7').locator('img')).toHaveAttribute('src', /w-knight/)

    // Black's reply reaches the game server, but its response is lost. After
    // reload the guest must send the original envelope and obtain one receipt.
    const commands: string[] = []
    let fail = true
    const loseReceipt = async (route: Route) => {
      commands.push(route.request().postData()!)
      if (!fail) return route.continue()
      const answer = await route.fetch()
      const replay = (await answer.json()).state as State
      expect(replay.log.at(-1)).toMatchObject({ side: 'black', piece: -2, captured: 2, borrowed: true })
      await route.abort('connectionclosed')
    }
    await black.route('**/commands', loseReceipt)
    await selectTarget(black, 'b8', 'd7')
    await button(black, 'Нанести удар').tap()
    await expect(black.getByRole('alert')).toBeVisible()
    await myTurn(white)
    fail = false
    await black.reload()
    await expect.poll(() => commands.length).toBeGreaterThanOrEqual(2)
    expect(commands[1]).toBe(commands[0])
    for (const p of [white, black]) {
      await expect(cell(p, 'd7').locator('img')).toHaveAttribute('src', /b-knight/)
      await expect(p.locator('.ct-panel summary').filter({ hasText: 'История' })).toContainText('6')
    }
    await expect(black).toHaveURL(invite)
    expect(errors).toEqual([])
  } finally {
    release?.()
    await Promise.all([host.close(), guest.close()])
  }
})
