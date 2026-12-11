import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import type { Page, Route } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cell = (page: Page, square: string) => page.locator('[data-square="' + square + '"]')
const myTurn = (page: Page) => expect(page.getByText('Ваш ход', { exact: true })).toBeVisible()

async function move(page: Page, from: string, to: string) {
  await cell(page, from).click()
  await expect(cell(page, to).locator('i')).toBeVisible()
  await cell(page, to).click()
}

test('two guest seats keep the same board through a lost receipt, delayed poll, reconnect and rematch', async ({ browser, baseURL }) => {
  const host = await browser.newContext({ baseURL, viewport: { width: 1280, height: 760 },
    permissions: ['clipboard-read', 'clipboard-write'] })
  const guest = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  let releaseLate: (() => void) | undefined
  try {
    const white = await host.newPage(), black = await guest.newPage()
    const errors: string[] = []
    for (const page of [white, black]) page.on('pageerror', err => errors.push(err.message))
    await white.goto('/two-faced/')
    await button(white, '2D').click()
    await button(white, 'С другом').click()
    await button(white, 'Создать комнату').click()
    await button(white, 'Скопировать ссылку').click()
    await expect(white.getByRole('status')).toContainText('Ссылка скопирована')
    const link = await white.evaluate(() => navigator.clipboard.readText())
    expect(link).toEqual(await white.getByLabel('Пригласительная ссылка').inputValue())
    const url = new URL(link)
    expect(url.pathname).toBe('/two-faced/')
    expect([...url.searchParams.keys()]).toEqual(['room'])
    await black.goto(link)
    await button(black, '2D').click()
    await myTurn(white)

    // The server accepted the move, but its response never reaches this tab.
    const sent: { commandId: string; expectedRevision: number; command: unknown }[] = []
    let drop = true
    await white.route('**/commands', async route => {
      sent.push(route.request().postDataJSON())
      if (!drop) return route.continue()
      const accepted = await route.fetch()
      expect(accepted.status()).toBe(200)
      await route.abort('connectionclosed')
    })
    await move(white, 'b1', 'c3')
    await myTurn(black)
    await expect(white.getByRole('alert')).toBeVisible()
    drop = false
    await white.reload()
    await expect.poll(() => sent.length).toBeGreaterThanOrEqual(2)
    expect(sent[1]).toEqual(sent[0])
    await expect(cell(white, 'c3').locator('img')).toBeVisible()
    await white.unroute('**/commands')
    await move(black, 'g8', 'f6')
    await myTurn(white)
    await expect(cell(white, 'f6').locator('img')).toBeVisible()

    // Pause a genuine older snapshot and deliver it after the newer move reply.
    const pollPath = '**/api/two-faced/rooms/' + url.searchParams.get('room')
    let markCaptured!: () => void
    const captured = new Promise<void>(resolve => { markCaptured = resolve })
    const held = new Promise<void>(resolve => { releaseLate = resolve })
    const latePoll = async (route: Route) => {
      const earlier = await route.fetch()
      expect((await earlier.json()).state.ply).toBe(2)
      markCaptured()
      await held
      await route.fulfill({ response: earlier })
    }
    await white.route(pollPath, latePoll, { times: 1 })
    await captured
    await guest.setOffline(true)
    await move(white, 'c3', 'c4')
    await expect(cell(white, 'c4').locator('img')).toBeVisible()
    const stableBoard = white.evaluate(() => new Promise<boolean>(resolve => {
      let regressed = false
      const check = () => { if (!document.querySelector('[data-square="c4"] img')) regressed = true }
      const observer = new MutationObserver(check)
      observer.observe(document.body, { childList: true, subtree: true })
      const done = () => { check(); observer.disconnect(); resolve(!regressed) }
      window.addEventListener('late-snapshot-settled', done, { once: true })
    }))
    const delivered = white.waitForResponse(response => response.request().method() === 'GET'
      && new URL(response.url()).pathname === '/api/two-faced/rooms/' + url.searchParams.get('room'))
    releaseLate!()
    await (await delivered).finished()
    await white.evaluate(() => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => { dispatchEvent(new Event('late-snapshot-settled')); resolve() }))))
    expect(await stableBoard).toBe(true)
    await guest.setOffline(false)
    await myTurn(black)
    await black.goto(link)
    await myTurn(black)
    await expect(cell(black, 'c4').locator('img')).toBeVisible()
    await move(black, 'f6', 'f5')
    await myTurn(white)
    await expect(cell(white, 'f5').locator('img')).toBeVisible()

    await white.getByText('Действия партии', { exact: true }).click()
    await button(white, 'Сдаться').click()
    await expect(white.getByRole('heading', { name: 'Сдаться?' })).toBeVisible()
    await button(white, 'Сдаться').click()
    await expect(button(black, 'Реванш')).toBeVisible()
    await button(white, 'Реванш').click()
    await expect(button(white, 'Ждём соперника')).toBeDisabled()
    await button(black, 'Реванш').click()
    await myTurn(white)
    await expect(cell(white, 'b1').locator('img')).toBeVisible()
    await expect(cell(black, 'f6').locator('img')).toHaveCount(0)
    await expect(black).toHaveURL(link)
    expect(errors).toEqual([])
  } finally {
    releaseLate?.()
    await Promise.all([host.close(), guest.close()])
  }
})

test('both players recover from a partial room response and a malformed snapshot still requires a reload', async ({ page: white, browser, baseURL }) => {
  const black = await browser.newPage({ baseURL })
  const incomplete = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': '100', 'X-Test-Stream': 'interrupted-room-poll' })
    response.write('{"state":')
  })
  try {
    await new Promise<void>(resolve => incomplete.listen(0, '127.0.0.1', resolve))
    const partialUrl = 'http://127.0.0.1:' + (incomplete.address() as AddressInfo).port + '/partial'
    await white.goto('/two-faced/')
    await button(white, '2D').click()
    await button(white, 'С другом').click()
    await button(white, 'Создать комнату').click()
    const invite = await white.getByLabel('Пригласительная ссылка').inputValue()
    await black.goto(invite)
    await button(black, '2D').click()
    await myTurn(white)

    const poll = '**/api/two-faced/rooms/' + new URL(invite).searchParams.get('room')
    // The page still fetches its own room. Route only this request to a real
    // loopback socket so production's same-origin policy also applies in CI.
    const headers = black.waitForResponse(response => response.headers()['x-test-stream'] === 'interrupted-room-poll', { timeout: 10000 })
    await black.route(poll, route => route.continue({ url: partialUrl }), { times: 1 })
    expect((await headers).status()).toBe(200)
    incomplete.closeAllConnections()
    await expect(black.getByRole('alert')).toContainText('Восстанавливаем соединение')
    await move(white, 'b1', 'c3')
    await myTurn(black)
    await expect(black.getByRole('alert')).toHaveCount(0)
    await move(black, 'g8', 'f6')
    await myTurn(white)
    await expect(cell(white, 'f6').locator('img')).toBeVisible()
    await expect(black).toHaveURL(invite)

    await black.route(poll, route => route.fulfill({ status: 200, contentType: 'application/json', body: '{' }), { times: 1 })
    await expect(black.getByRole('alert')).toHaveText('Обновите страницу для новой версии игры.')
  } finally {
    incomplete.closeAllConnections()
    await new Promise<void>(resolve => incomplete.close(() => resolve()))
    await black.close()
  }
})
