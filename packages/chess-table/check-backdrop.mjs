import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { installCameraProbe } from './camera-probe.mjs'
import { screenshotPixels } from './testing/screenshotPixels.ts'

const origin = process.argv[2] ?? 'http://127.0.0.1:5291'
const stages = { signal: '.board-frame.three', wildcard: '.wc-board-3d', chimera: '.board-shell' }
const games = process.argv.slice(3)
if (!games.length) games.push(...Object.keys(stages))
const sizes = [[1440, 900, 1], [1440, 900, 2], [390, 844, 3], [2048, 980, 1]]
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--disable-quic'] })
const errors = []

// Hide the 3D stage without reflow and compare its corners with the same pixels
// underneath. Comparing two real frames also catches opaque CSS wrappers.
async function cornerColors(page, box) {
  const shot = screenshotPixels(await page.screenshot({ scale: 'css' }))
  const colors = []
  for (const x of [box.x + 8, box.x + box.width - 9]) {
    for (const y of [box.y + 8, box.y + box.height - 9]) {
      const row = shot.rows[Math.round(y)]
      const start = Math.round(x) * shot.channels
      colors.push(...row.subarray(start, start + 3))
    }
  }
  return colors
}

try {
  for (const game of games) {
    for (const [width, height, density] of sizes) {
      const context = await browser.newContext({
        viewport: { width, height }, deviceScaleFactor: density, hasTouch: width < 500, locale: 'ru-RU',
      })
      try {
        const page = await context.newPage()
        page.setDefaultTimeout(45000)
        await page.addInitScript(installCameraProbe, true)
        await page.goto(new URL('/' + game + '/', origin).href)
        const button = name => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
        await button(/^С другом/).click()
        await button('На одном устройстве').click()
        if (game === 'signal') await button('Начать партию').click()
        if (game === 'wildcard') await button('Показать мою руку').click()
        if (game === 'signal') await page.locator('.play-layout:not([data-menu])').waitFor()
        await page.mouse.move(0, 0)
        const stage = page.locator(stages[game])
        const canvas = stage.locator('canvas')
        await canvas.waitFor()
        await page.waitForFunction(() => {
          const frame = window.chessProbe?.history.at(-1)
          return window.chessProbe?.canvas?.isConnected && frame &&
            Math.abs(frame.yaw - 8) < .02 && Math.abs(frame.pitch - 48) < .02
        })
        if (game === 'signal') {
          await page.locator('.three-loading').waitFor({ state: 'hidden' })
          // Fiber's ResizeObserver applies the full playing size after the menu layout changes.
          await page.waitForFunction(() => {
            const stage = document.querySelector('.play-layout:not([data-menu]) .board-frame.three')
            const canvas = stage?.querySelector('canvas')
            const projected = window.chessProbe?.history.at(-1)?.canvas
            if (!stage || !canvas || !projected) return false
            const frame = stage.getBoundingClientRect()
            const rect = canvas.getBoundingClientRect()
            return Math.abs(rect.width - frame.width) < 1 && Math.abs(rect.height - frame.height) < 1 &&
              Math.abs(projected[2] - rect.right) < 1 && Math.abs(projected[3] - rect.bottom) < 1
          })
        }
        await page.evaluate(() => document.fonts.ready)
        const margin = await page.evaluate(() => window.chessProbe.history.at(-1).margin)
        assert.ok(margin >= -.5, 'Playing square clipped by ' + -margin)
        const box = await canvas.boundingBox()
        assert.ok(box && box.x >= -1 && box.x + box.width <= width + 1, 'Canvas outside visible screen')
        const actual = await cornerColors(page, box)
        await stage.evaluate(el => { el.style.visibility = 'hidden' })
        const underneath = await cornerColors(page, box)
        await stage.evaluate(el => { el.style.removeProperty('visibility') })
        const delta = Math.max(...actual.map((channel, i) => Math.abs(channel - underneath[i])))
        assert.ok(delta <= 2, 'Canvas corner differs from the page by ' + delta + ' RGB levels')
        await button(/2D$/i).click()
        await canvas.waitFor({ state: 'hidden' })
        if (game === 'chimera') {
          const fullBackdrop = await page.evaluate(() => [...document.querySelectorAll('html,body,#root,.chimera-app')].some(el => {
            const rect = el.getBoundingClientRect()
            return rect.left === 0 && rect.width === innerWidth && rect.height >= innerHeight &&
              getComputedStyle(el).backgroundImage.includes('radial-gradient')
          }))
          assert.ok(fullBackdrop, 'Page lighting stops before the viewport edge')
        }
        console.log(game, width + '×' + height + '@' + density, 'corner delta', delta, 'board margin', margin.toFixed(1))
      } catch (error) {
        errors.push(game + ' ' + width + '×' + height + '@' + density + ': ' + error.message)
      } finally {
        await context.close()
      }
    }
  }
} finally {
  await browser.close()
}
assert.deepEqual(errors, [])
