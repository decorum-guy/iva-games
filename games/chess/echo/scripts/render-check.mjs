import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'

const url = process.env.ECHO_BROWSER_URL ?? 'http://127.0.0.1:5212/echo/'
const baseline = process.env.ECHO_BASELINE === '1'
const output = fileURLToPath(
  new URL('../../../../.qa/echo/quality/' + (baseline ? 'before' : 'after') + '/', import.meta.url),
)
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  headless: true,
  args: ['--mute-audio', '--enable-unsafe-swiftshader'],
})
const readings = []
async function framebuffer(page) {
  return page.locator('.echo-three canvas').evaluate((canvas) => {
    const gl = canvas.getContext('webgl2'),
      r = canvas.getBoundingClientRect()
    return {
      css: [r.width, r.height],
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      density: gl.drawingBufferWidth / r.width,
      display: devicePixelRatio,
      antialias: gl.getContextAttributes().antialias,
      samples: gl.getParameter(gl.SAMPLES),
    }
  })
}
try {
  for (const [id, width, height, dpr] of [
    ['ordinary', 1220, 820, 1],
    ['retina', 1220, 820, 2],
    ['phone', 390, 844, 3],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      hasTouch: id === 'phone',
      reducedMotion: 'reduce',
    })
    await page.goto(url)
    await expect(page.locator('[data-ready=true]')).toBeVisible({ timeout: 15000 })
    const canvas = page.locator('.echo-three canvas'),
      r = await canvas.boundingBox(),
      data = await framebuffer(page)
    const camera = new OrthographicCamera()
    fitChessCamera(camera, r.width, r.height)
    const at = new Vector3(-1, 0.38, 3.5).project(camera)
    const tile = camera.zoom,
      cx = r.x + ((at.x + 1) * r.width) / 2,
      cy = r.y + ((1 - at.y) * r.height) / 2
    const clip = {
      x: Math.round(cx - tile * 2),
      y: Math.round(cy - tile * 0.79),
      width: Math.round(tile * 4),
      height: Math.round(tile * 1.35),
    }
    await page.screenshot({ path: output + id + '-pieces-3d.png', clip, scale: 'device' })
    await page.screenshot({ path: output + id + '-board-3d.png', scale: 'device' })
    await page.getByRole('button', { name: '2D', exact: true }).click()
    const img = page.locator('[data-square=b1] img')
    await img.waitFor()
    await img.evaluate((node) => node.decode())
    const flat = await img.evaluate((node) => ({
      source: node.naturalWidth,
      shown: node.getBoundingClientRect().width,
      display: devicePixelRatio,
    }))
    const board = await page.locator('.flat-frame').evaluate((frame) => {
      const area = (element) => {
        const { left, top, right, bottom, width, height } = element.getBoundingClientRect()
        return { left, top, right, bottom, width, height }
      }
      const grid = frame.querySelector('.flat-grid')
      const frameRect = area(frame), gridRect = area(grid)
      const squares = [...grid.querySelectorAll('[data-square]')].map(area)
      return {
        frame: frameRect, grid: gridRect, count: squares.length,
        squareError: Math.max(...squares.map((r) => Math.abs(r.width - r.height))),
        overflow: Math.max(...squares.map((r) =>
          Math.max(gridRect.left - r.left, r.right - gridRect.right, gridRect.top - r.top, r.bottom - gridRect.bottom))),
      }
    })
    const knight = await img.boundingBox()
    await page.screenshot({ path: output + id + '-piece-2d.png', clip: knight, scale: 'device' })
    readings.push({ profile: id, ...data, flat, board })
    if (!baseline) {
      assert.ok(data.antialias && data.samples >= 2, JSON.stringify(data))
      assert.ok(data.density >= Math.min(Math.max(2, dpr * 1.5), 4) - 0.015, JSON.stringify(data))
      assert.ok(flat.source >= flat.shown * dpr, JSON.stringify(flat))
      assert.equal(board.count, 64)
      assert.ok(Math.abs(board.frame.width - board.frame.height) < 1, JSON.stringify(board))
      assert.ok(Math.abs(board.grid.width - board.grid.height) < 1, JSON.stringify(board))
      assert.ok(board.squareError < 1 && board.overflow < 1, JSON.stringify(board))
    }
    if (!baseline && id === 'ordinary') {
      await page.getByRole('button', { name: '3D', exact: true }).click()
      await expect(page.locator('[data-ready=true]')).toBeVisible()
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: false,
      })
      await expect.poll(async () => (await framebuffer(page)).density).toBeGreaterThan(2.98)
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      })
      await expect.poll(async () => (await framebuffer(page)).density).toBeLessThan(2.01)
      await session.detach()
    }
    await page.close()
  }
} finally {
  await browser.close()
}
await writeFile(output + 'metrics.json', JSON.stringify(readings, null, 2))
console.log(JSON.stringify(readings))
