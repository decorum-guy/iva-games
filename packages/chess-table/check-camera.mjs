import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { runCameraMatrix } from './camera-acceptance.mjs'

// CHESS_CAMERA_URL=http://127.0.0.1:54681 node packages/chess-table/check-camera.mjs [game ...]
// CHESS_CAMERA_PROFILES=laptop,retina,phone,short selects the viewport matrix.
const origin = process.env.CHESS_CAMERA_URL ?? 'http://127.0.0.1:54681'
const profiles = { laptop: [1280, 720, 1], retina: [1280, 800, 2], phone: [390, 844, 3], short: [880, 440, 1] }
const requested = process.env.CHESS_CAMERA_PROFILES?.split(',') ?? Object.keys(profiles)
const registry = JSON.parse(await readFile(new URL('../game-registry/games.json', import.meta.url), 'utf8'))
const games =
  process.argv.length > 2 ? process.argv.slice(2) : registry.games.filter((g) => g.chess).map((g) => g.gameId)
const out = process.env.CHESS_CAMERA_OUT ?? '.qa/camera/' + Date.now()
const browser = await chromium.launch({
  channel: process.env.CHESS_CAMERA_CHANNEL,
  args: ['--mute-audio', '--enable-unsafe-swiftshader'],
})
const failures = []
try {
  for (const name of requested) {
    assert(profiles[name], 'Unknown camera profile ' + name)
    const [width, height, deviceScaleFactor] = profiles[name]
    for (const game of games) {
      const folder = join(out, name, game)
      await mkdir(folder, { recursive: true })
      const ctx = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor,
        hasTouch: name === 'phone',
        isMobile: name === 'phone',
        reducedMotion: 'no-preference',
        locale: 'ru-RU',
      })
      try {
        const page = await ctx.newPage()
        const ui = {
          goto: (path) => page.goto(new URL(path, origin).href),
          click: (selector) =>
            page
              .locator(selector + ':visible')
              .first()
              .click(),
          button: (pattern) =>
            page
              .getByRole('button', { name: new RegExp(pattern, 'i') })
              .first()
              .click(),
          tap: (x, y) => (name === 'phone' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)),
          select: (selector, value) =>
            page
              .locator(selector + ':visible')
              .first()
              .selectOption(value),
          evaluate: (fn, arg) => page.evaluate(fn, arg),
          capture: async (name) => {
            const surface = page.locator('canvas').filter({ visible: true })
            // Some editions have a separate dice canvas; read the actual probed element.
            const canvas = await page.evaluateHandle(() => window.chessProbe.canvas)
            try {
              assert((await surface.count()) > 0, 'Missing board canvas')
              return await canvas
                .asElement()
                .screenshot({
                  path: join(folder, name + '.jpg'),
                  type: 'jpeg',
                  quality: 86,
                  scale: 'device',
                  timeout: 12000,
                })
            } finally {
              await canvas.dispose()
            }
          },
          keyboard: async (side, altitude) => {
            const first = page.locator(side + ':visible').first(),
              second = page.locator(altitude + ':visible').first()
            await first.focus()
            await page.keyboard.press('Tab')
            assert(await second.evaluate((e) => document.activeElement === e), 'Tab skips the height control')
            await page.keyboard.press('Shift+Tab')
            assert(await first.evaluate((e) => document.activeElement === e), 'Shift+Tab skips the angle control')
            const box = await first.boundingBox(),
              other = await second.boundingBox()
            for (const r of [box, other])
              assert(
                r && r.x >= -0.5 && r.x + r.width <= width + 0.5 && r.y >= -0.5 && r.y + r.height <= height + 0.5,
                'Camera control outside the viewport',
              )
          },
          reduce: () => page.emulateMedia({ reducedMotion: 'reduce' }),
        }
        const result = await runCameraMatrix(ui, game)
        await writeFile(
          join(folder, 'measurements.json'),
          JSON.stringify({ name, width, height, deviceScaleFactor, ...result }, null, 2),
        )
        await rm(join(folder, 'failure.txt'), { force: true })
        console.log('PASS', name, game, result.sequence.length + ' views')
      } catch (e) {
        await rm(join(folder, 'measurements.json'), { force: true })
        failures.push({ profile: name, game, error: e.message })
        console.error('FAIL', name, game, e.message)
        await writeFile(join(folder, 'failure.txt'), String(e.stack))
      } finally {
        await ctx.close()
      }
    }
  }
} finally {
  await browser.close()
}
console.log(out)
if (failures.length) process.exitCode = 1
