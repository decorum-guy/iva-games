import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { expect, test, type Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
import { createPosition } from '../../src/core'

type PixelRegion = { x:number; y:number; width:number; height:number }

// PNG pixel coverage catches transparent, tiny and piece-occluded markers.
async function pixelCoverage(page: Page, png: Buffer, capture = false, ability = false, region?: PixelRegion) {
  return page.evaluate(async ({ encoded, capture, ability, region }) => {
    const image = new Image(); image.src = 'data:image/png;base64,' + encoded; await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = region ? Math.round(region.width) : image.width
    canvas.height = region ? Math.round(region.height) : image.height
    const context = canvas.getContext('2d')!
    context.drawImage(image, region ? -Math.round(region.x) : 0, region ? -Math.round(region.y) : 0)
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    let light = 0, dark = 0, sideLight = 0, sideArea = 0
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      const bright = ability ? r > 145 && g > 215 && b > 230 && b - r > 40 && g - r > 25 : capture ? r > 230 && g > 140 && g < 205 && b > 100 && b < 190 : r > 220 && g > 190 && b > 110 && b < 210
      if (bright) light++
      if (r < 50 && g < 70 && b < 90) dark++
      const x = (i / 4 % canvas.width) / canvas.width, y = Math.floor(i / 4 / canvas.width) / canvas.height
      if ((x < .24 || x > .76) && y > .38 && y < .62) { sideArea++; if (bright) sideLight++ }
    }
    return { light: light / (data.length / 4), dark: dark / (data.length / 4), side: sideLight / sideArea }
  }, { encoded: png.toString('base64'), capture, ability, region })
}
async function assertInk(page: Page, png: Buffer, capture = false, ability = false, region?: PixelRegion) {
  const coverage = await pixelCoverage(page, png, capture, ability, region)
  expect(coverage.light, 'opaque marker must occupy enough visible pixels').toBeGreaterThan(.035)
  expect(coverage.dark, 'dark marker backing must survive on a light square').toBeGreaterThan(.025)
  if (capture || ability) expect(coverage.side, 'occupied target perimeter must remain beside the model instead of beneath it').toBeGreaterThan(.06)
}
const cell = (page: Page, square: string) => page.locator('.od-board-2d [data-square="' + square + '"]')
async function preferences(page: Page, view: '2d' | '3d', position = false) {
  const root = createPosition({ pieces: [
    { id: 'wk', side: 'white', type: 'king', square: 'a1' }, { id: 'bk', side: 'black', type: 'king', square: 'h7' },
    { id: 'wq', side: 'white', type: 'queen', square: 'd4' },
    { id: 'bp', side: 'black', type: 'pawn', square: 'c5' }, { id: 'bq', side: 'black', type: 'pawn', square: 'e4' },
  ] })
  await page.addInitScript(({ view, position, root }) => {
    localStorage.setItem('overdrive-settings-v1', JSON.stringify({ version: 1, settings: { lang: 'en', mute: true, volume: 0, view, reduced: true } }))
    if (position && !localStorage.getItem('overdrive-local-v1')) localStorage.setItem('overdrive-local-v1', JSON.stringify({ version: 1, root, actions: [], mode: 'local', level: 1, humanSide: 'white', lessonIndex: 0, lessonAck: false }))
  }, { view, position, root })
  await page.goto('/overdrive/')
}
async function rotationPosition(page: Page) {
  const root = createPosition({ energy: { white: 3 }, pieces: [
    { id: 'wk', side: 'white', type: 'king', square: 'a1' }, { id: 'bk', side: 'black', type: 'king', square: 'h7' },
    { id: 'wq', side: 'white', type: 'queen', square: 'd4' },
    { id: 'wp', side: 'white', type: 'pawn', square: 'c5' }, { id: 'wn', side: 'white', type: 'knight', square: 'e4' },
  ] })
  await page.evaluate(root => localStorage.setItem('overdrive-local-v1', JSON.stringify({ version: 1, root, actions: [], mode: 'local', level: 1, humanSide: 'white', lessonIndex: 0, lessonAck: false })), root)
  await page.reload()
}

test('2D destinations and occupied captures have visible distinct markers on light and dark cells', async ({ page }, info) => {
  await preferences(page, '2d', true); await cell(page, 'd4').click()
  for (const square of ['d2', 'd3']) await assertInk(page, await cell(page, square).screenshot())
  for (const square of ['c5', 'e4']) await assertInk(page, await cell(page, square).screenshot(), true)
  await assertInk(page, await cell(page, 'd4').screenshot())
  await page.screenshot({ path: info.outputPath('visible-flat-markers.png') })
  await cell(page, 'd3').click(); await expect(cell(page, 'd3')).toHaveAccessibleName(/Queen/)
})

test('tutorial destination stays visible before action and capture does not cover the victim', async ({ page }, info) => {
  await preferences(page, '2d'); await page.getByRole('button', { name: 'Tutorial', exact: true }).click()
  await page.getByTestId('tutorial-start').click()
  await page.getByRole('button', { name: 'Ordinary chess moves', exact: true }).click()
  await assertInk(page, await cell(page, 'e4').screenshot())
  const rejected = await pixelCoverage(page, await cell(page, 'e3').screenshot())
  expect(rejected.light, 'engine-legal but lesson-rejected e3 must not look actionable').toBeLessThan(.005)
  await cell(page, 'e3').click()
  await expect(page.locator('.od-quick-tutorial')).toHaveAttribute('data-step', 'pawn')
  await expect(page.locator('.od-quick-tutorial')).toHaveAttribute('data-status', 'ready')
  await page.waitForTimeout(1200); await assertInk(page, await cell(page, 'e4').screenshot())
  await cell(page, 'e4').click(); await page.getByRole('button', { name: 'Next', exact: true }).click()
  await assertInk(page, await cell(page, 'f5').screenshot(), true)
  await page.screenshot({ path: info.outputPath('visible-tutorial-capture.png') })
  await cell(page, 'f5').click(); await expect(page.locator('.od-quick-tutorial')).toHaveAttribute('data-status', 'review')
})

test('friendly occupied ability targets use visible non-capture perimeters', async ({ page }, info) => {
  await preferences(page, '2d', true); await rotationPosition(page)
  await cell(page, 'd4').click(); await page.locator('.od-piece-control').getByRole('button', { name: /^Impulse/ }).click()
  for (const square of ['c5', 'e4']) {
    await expect(cell(page, square)).toHaveAccessibleName(/ability target/)
    await assertInk(page, await cell(page, square).screenshot(), false, true)
  }
  await page.screenshot({ path: info.outputPath('visible-ability-targets.png') })
  await cell(page, 'c5').click(); await expect(cell(page, 'c5')).toHaveAccessibleName(/Queen/)
  await expect(cell(page, 'd4')).toHaveAccessibleName(/Pawn/)
})

test('3D markers are visible around occupied models at desktop and 390px', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'One Chromium run renders both viewport sizes without parallel GPU contention')
  await preferences(page, '3d', true)
  const canvas = page.locator('.od-board-host canvas'); await canvas.waitFor({state:'visible'})
  await page.waitForTimeout(1800)
  for (const ability of [false, true]) {
  if (ability) { await rotationPosition(page); await canvas.waitFor({state:'visible'}); await page.waitForTimeout(1000) }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 }); await page.waitForTimeout(350)
    const box = (await canvas.boundingBox())!
    const camera = new OrthographicCamera()
    fitChessCamera(camera, box.width, box.height)
    const point = (square: string, x = 0, z = 0) => {
      const v = new Vector3(square.charCodeAt(0) - 100.5 + x, .07, 4.5 - Number(square[1]) + z).project(camera)
      return { x: box.x + (v.x + 1) * box.width / 2, y: box.y + (1 - v.y) * box.height / 2 }
    }
    if (width === 1440) {
      const p = point('d4')
      await expect.poll(async () => {
        if (await page.locator('.od-piece-control.selected').count()) return true
        await page.mouse.click(p.x, p.y)
        return await page.locator('.od-piece-control.selected').count() > 0
      }, { timeout: 30_000, message: 'real pointer selects the model after asset loading' }).toBe(true)
      if (ability) await page.locator('.od-piece-control').getByRole('button', { name: /^Impulse/ }).click()
    }
    await expect(page.locator('.od-piece-control.selected')).toContainText('d4')
    await page.waitForTimeout(150)
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width / el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(1.95)
    const frame = await page.screenshot({ scale: 'css', path: info.outputPath('visible-models-' + (ability ? 'ability-' : '') + width + '.png') })
    for (const square of ability ? ['c5', 'e4'] : ['d2', 'd3', 'c5', 'e4']) {
      const corners = [-.49, .49].flatMap(x => [-.49, .49].map(z => point(square, x, z)))
      const x = Math.min(...corners.map(p => p.x)), y = Math.min(...corners.map(p => p.y))
      const width = Math.max(...corners.map(p => p.x)) - x, height = Math.max(...corners.map(p => p.y)) - y
      await assertInk(page, frame, !ability && (square === 'c5' || square === 'e4'), ability, {x,y,width,height})
    }
  }
  }
})
