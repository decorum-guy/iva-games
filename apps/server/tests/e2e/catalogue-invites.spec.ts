import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
const button = (p: Page, n: string) => p.getByRole('button', { name: n, exact: true })
const cell = (p: Page, s: string) => p.locator('[data-square="' + s + '"]')
async function view(ctx: BrowserContext, id: string) {
  await ctx.addInitScript((game) => {
    const settings: Record<string, [string, unknown]> = {
      remorse: ['remorse-settings-v1', { locale: 'en', board: '2d', reduce: true, sound: false, volume: 0 }],
      overdrive: [
        'overdrive-settings-v1',
        { version: 1, settings: { lang: 'en', view: '2d', mute: true, volume: 0, reduced: true } },
      ],
      colossus: [
        'colossus.settings.v1',
        { lang: 'en', view: '2d', sound: false, reduced: true, theme: 'ivory' },
      ],
    }
    const [key, pref] = settings[game]
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(pref))
  }, id)
}
async function ordinary(p: Page, game: string, from: string, to: string) {
  if (game === 'remorse') {
    await expect(cell(p, from)).toHaveAttribute('draggable', 'true')
    if (!(await cell(p, from).getAttribute('class'))?.split(' ').includes('mark-selected'))
      await cell(p, from).click()
  } else {
    await expect(p.locator('.od-lobby')).toHaveCount(0)
    await expect(cell(p, from)).toBeEnabled()
    if (await cell(p, from).getAttribute('aria-selected') !== 'true') await cell(p, from).click()
    await expect(cell(p, to)).toHaveAttribute('data-target', 'true')
  }
  await cell(p, to).click()
}
async function guard(p: Page, at: string) {
  const intent = p.locator('.intent-mobile-toggle')
  if ((await intent.isVisible()) && (await intent.getAttribute('aria-expanded')) === 'true')
    await intent.click()
  await cell(p, at).click()
  await p.locator('.piece-actions').getByRole('button', { name: 'Guard', exact: true }).click()
}
for (const game of ['remorse', 'overdrive', 'colossus'])
  test(game + ' copied invitation returns both active seats', async ({ browser, baseURL }) => {
    const host = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    const guest = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    try {
      await view(host, game)
      await view(guest, game)
      const a = await host.newPage(),
        b = await guest.newPage()
      await a.goto('/' + game + '/')
      await a.getByTestId('mode-friend').click()
      if (game === 'remorse') {
        await a.getByTestId('mode-online').click()
        await a.getByTestId('online-name').fill('Host')
        await a.getByTestId('online-side-white').click()
        await a.getByTestId('online-create').click()
        await a.getByTestId('online-copy').click()
      } else {
        await button(a, 'Online').click()
        if (game === 'overdrive') await a.getByLabel('Your name', { exact: true }).fill('Host')
        await button(a, 'Create room').click()
        await a.getByRole('button', { name: /^Copy (invite link|invitation|link)$/i }).click()
      }
      const invitation = await a.evaluate(() => navigator.clipboard.readText())
      const url = new URL(invitation)
      expect(url.origin).toBe(new URL(baseURL!).origin)
      expect(url.pathname).toBe('/' + game + '/')
      const roomId = url.searchParams.get('room') ?? new URLSearchParams(url.hash.slice(1)).get('room')
      expect(roomId).toBeTruthy()
      await b.goto(invitation)
      if (game === 'colossus') {
        await a
          .getByRole('dialog', { name: 'Invitation', exact: true })
          .getByRole('button', { name: 'Close / Закрыть', exact: true })
          .click()
        await expect(b.getByTestId('board-2d')).toBeVisible()
        await expect(a.locator('.online-banner')).toHaveCount(0)
        await guard(a, 'a1')
        await expect(b.locator('.coop-bar')).toContainText('Your command')
        await guard(b, 'd1')
        for (const p of [a, b]) await expect(p.locator('.command-resource .full')).toHaveCount(1)
        await guest.setOffline(true)
        await b.goto('about:blank')
        await guest.setOffline(false)
        await b.goto(invitation)
        await expect(b.locator('.coop-bar')).toContainText('Partner')
        await expect(b.locator('.command-resource .full')).toHaveCount(1)
        expect(new URL(b.url()).searchParams.get('room')).toBe(roomId)
        await expect(a.locator('.online-banner')).toHaveCount(0)
        const [third] = await Promise.all([
          a.waitForResponse(
            (r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/commands'),
          ),
          guard(a, 'g1'),
        ])
        const accepted = await third.json()
        expect(third.status(), accepted.error).toBe(200)
        await expect(b.locator('.command-resource .full')).toHaveCount(0)
      } else {
        const ready = (page: Page) =>
          game === 'remorse' ? page.getByTestId('online-ready') : button(page, 'I’m ready')
        await ready(b).waitFor()
        await ready(a).click()
        await ready(b).click()
        const progress = (page: Page) =>
          game === 'remorse' ? page.getByTestId('playfield') : page.locator('.od-app')
        const attr = game === 'remorse' ? 'data-revision' : 'data-turn'
        await ordinary(a, game, 'e2', 'e4')
        await expect(progress(b)).toHaveAttribute(attr, '1')
        await ordinary(b, game, 'e7', 'e5')
        await expect(progress(a)).toHaveAttribute(attr, '2')
        await guest.setOffline(true)
        await b.goto('about:blank')
        await guest.setOffline(false)
        await b.goto(invitation)
        await expect(progress(b)).toHaveAttribute(attr, '2')
        await ordinary(a, game, 'g1', 'f3')
        await expect(progress(b)).toHaveAttribute(attr, '3')
        await ordinary(b, game, 'b8', 'c6')
        await expect(progress(a)).toHaveAttribute(attr, '4')
        expect(new URLSearchParams(new URL(b.url()).hash.slice(1)).get('room')).toBe(roomId)
      }
      const outsider = await browser.newContext({ baseURL })
      try {
        await view(outsider, game)
        const page = await outsider.newPage()
        await page.goto(invitation)
        await expect(
          page
            .getByText(
              /both seats|room is full|invitation (?:was used|is invalid)|seats are taken|room already has two players/i,
            )
            .first(),
        ).toBeVisible()
        const broken = new URL(invitation)
        if (game === 'colossus') broken.search = '?room=x&invite='
        else broken.hash = 'room=x&invite='
        await page.goto(broken.href)
        // Only a fragment changes in two games, so simulate opening the link from outside the site.
        await page.reload()
        await expect(page.getByText(/invitation is invalid/i).first()).toBeVisible()
      } finally {
        await outsider.close()
      }
    } finally {
      await guest.close()
      await host.close()
    }
  })
