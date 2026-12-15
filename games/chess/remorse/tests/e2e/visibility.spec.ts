import { marbleProjection } from './marbleProjection'
import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'
import { createPosition } from '../../src/core'
import { createMatch } from '../../src/session/match'
import { exportMatch } from '../../src/session/save'

// Measure the browser's rendered PNG, not DOM classes or target metadata. The
// fixture has quiet destinations and occupied victims on both square colours.
async function ink(page: Page, png: Buffer, capture = false) {
  return page.evaluate(async ({ encoded, capture }) => {
    const image = new Image(); image.src = 'data:image/png;base64,' + encoded; await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
    const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, image.width, image.height).data
    let light = 0, dark = 0, sideLight = 0, sideArea = 0
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      const bright = capture ? r > 230 && g > 140 && g < 205 && b > 100 && b < 190 : r > 220 && g > 190 && b > 110 && b < 210
      if (bright) light++
      if (r < 50 && g < 70 && b < 90) dark++
      const x = (i / 4 % image.width) / image.width, y = Math.floor(i / 4 / image.width) / image.height
      if ((x < .24 || x > .76) && y > .38 && y < .62) { sideArea++; if (bright) sideLight++ }
    }
    return { light: light / (data.length / 4), dark: dark / (data.length / 4), side: sideLight / sideArea }
  }, { encoded: png.toString('base64'), capture })
}
async function openPosition(page: Page, flat: boolean) {
  await page.addInitScript(flat => {
    localStorage.setItem('remorse-settings-v1', JSON.stringify({ board: flat ? '2d' : '3d', locale: 'en', sound: false, reducedMotion: true }))
  }, flat)
  await page.goto('/remorse/')
  const root = createPosition({ pieces: [
    { side: 'white', type: 'king', square: 'a1' }, { side: 'black', type: 'king', square: 'h7' },
    { side: 'white', type: 'queen', square: 'd4' },
    { side: 'black', type: 'pawn', square: 'c5' }, { side: 'black', type: 'pawn', square: 'e4' },
  ] })
  const match = createMatch({ mode: 'hotseat', human: null, level: null, provenance: 'import' }, { root })
  await page.getByTestId('settings').click()
  await page.getByTestId('import-file').setInputFiles({ name: 'visibility.json', mimeType: 'application/json', buffer: Buffer.from(exportMatch(match)) })
  await expect(page.getByTestId('playfield')).toHaveAttribute('data-mode', 'hotseat')
}
function cell(page: Page, square: string) { return page.locator('.flat-board [data-square="' + square + '"]') }
async function assertInk(page: Page, png: Buffer, capture = false, minimum = .035) {
  const coverage = await ink(page, png, capture)
  expect(coverage.light, 'solid marker must cover enough rendered pixels').toBeGreaterThan(minimum)
  expect(coverage.dark, 'marker backing must remain visible on a light square').toBeGreaterThan(.025)
  if (capture) expect(coverage.side, 'capture perimeter must reach beside the victim, unlike selection corners or a covered centre dot').toBeGreaterThan(.06)
}

test('2D move and capture markers remain visible on both square colours', async ({ page }, info) => {
  await openPosition(page, true)
  await cell(page, 'd4').click()
  for (const square of ['d2', 'd3']) await assertInk(page, await cell(page, square).screenshot())
  for (const square of ['c5', 'e4']) await assertInk(page, await cell(page, square).screenshot(), true)
  await assertInk(page, await cell(page, 'd4').screenshot())
  await page.screenshot({ path: info.outputPath('visible-flat-markers.png') })
  await cell(page, 'd3').click()
  await expect(cell(page, 'd3')).toHaveAccessibleName(/Queen/)
})

test('tutorial draws a persistent visible route and capture perimeter in 2D', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('remorse-settings-v1', JSON.stringify({ board: '2d', locale: 'en', sound: false, reducedMotion: true })))
  await page.goto('/remorse/'); await page.getByTestId('mode-learn').click()
  await page.getByTestId('tutorial-start').click()
  await assertInk(page, await cell(page, 'e3').screenshot(), false, .01)
  await page.waitForTimeout(1200)
  await assertInk(page, await cell(page, 'e3').screenshot(), false, .01)
  await cell(page, 'e2').click(); await cell(page, 'e4').click()
  await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step', 'black-pawn-d5')
  await expect(cell(page, 'd7')).toHaveAccessibleName(/Black.*Pawn/i)
  await page.getByTestId('lesson-next').click()
  await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step', 'capture-and-roll')
  await expect(cell(page, 'd5')).toHaveAccessibleName(/Black.*Pawn/i)
  await expect(page.getByTestId('playfield')).toHaveAttribute('data-animating', 'false')
  await expect(page.getByTestId('playfield')).toHaveAttribute('data-teaching-returning', 'false')
  await assertInk(page, await cell(page, 'd5').screenshot(), true)
  await page.screenshot({ path: info.outputPath('visible-tutorial-target.png') })
  await cell(page, 'd5').click()
  await expect(cell(page, 'd5')).toHaveAccessibleName(/White.*Pawn/i)
})

test('3D disks and capture rings survive real rendering at desktop and 390px', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'The real WebGL matrix uses desktop Chromium at both viewport sizes')
  await openPosition(page, false)
  const scene = page.locator('[data-renderer="3d"][data-scene-ready="true"]')
  await expect(scene).toBeVisible({ timeout: 30_000 })
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.waitForTimeout(350)
    const box = (await scene.boundingBox())!
    const point = marbleProjection(box)
    if (width === 1440) { const from = point('d4'); await page.mouse.click(from.x, from.y) }
    await expect(page.getByTestId('inspector')).toHaveAttribute('data-selected', 'd4')
    await page.waitForTimeout(150)
    for (const square of ['d2', 'd3', 'c5', 'e4']) {
      const corners = [-.48, .48].flatMap(x => [-.48, .48].map(z => point(square, x, z)))
      const xs = corners.map(p => p.x), ys = corners.map(p => p.y)
      const clip = {x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys)}
      await assertInk(page, await page.screenshot({ clip }), square === 'c5' || square === 'e4')
    }
    await page.screenshot({ path: info.outputPath('visible-marble-' + width + '.png') })
  }
})
