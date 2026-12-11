import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

type Entry = { gameId: string; collectionId: string; title: { ru: string; en: string }; chess?: { route: string } }
const registry = JSON.parse(
  readFileSync(new URL('../../../../packages/game-registry/games.json', import.meta.url), 'utf8'),
) as { games: Entry[] }
const chess = registry.games.filter((game) => game.collectionId === 'chess')

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
]) {
  test(
    'each chess game shows its own name at the upper left at ' + viewport.width + 'px',
    async ({ browser, baseURL }) => {
      const phone = viewport.width === 390
      const context = await browser.newContext({
        baseURL,
        viewport,
        isMobile: phone,
        hasTouch: phone,
        deviceScaleFactor: phone ? 3 : 1,
      })
      try {
        const page = await context.newPage()
        for (const game of chess) {
          await test.step(game.title.ru, async () => {
            await page.goto(game.chess?.route ?? '/' + game.gameId + '/')
            // Some established wordmarks use their English spelling in both locales.
            const names = [game.title.ru, game.title.en].map((name) =>
              name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
            )
            const wordmark = page
              .locator('header, .menu-copy')
              .getByText(new RegExp(names.join('|'), 'i'))
              .filter({ visible: true })
              .first()
            await expect(wordmark).toBeVisible()
            const bounds = await wordmark.boundingBox()
            expect(bounds!.x).toBeLessThan(viewport.width / 2)
            expect(bounds!.y).toBeLessThan(viewport.height / 4)
            if (['echo', 'veil', 'synchro', 'paradox', 'umbra'].includes(game.gameId)) {
              const brand = page.locator('header a[href="/"]')
              await expect(brand).toHaveText(game.title.ru)
              await page
                .locator('header')
                .getByRole('button', { name: /^(EN|English)$/ })
                .click()
              await expect(brand).toHaveText(game.title.en)
            }
          })
        }
      } finally {
        await context.close()
      }
    },
  )
}
