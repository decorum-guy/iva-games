import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const url = process.env.VEIL_RENDER_URL ?? 'http://127.0.0.1:5222/veil/'
const output = fileURLToPath(new URL('../../../../.qa/veil/', import.meta.url))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--mute-audio'] })
try {
  for (const [label, viewport, dpr, mobile] of [
    ['regular', { width: 1280, height: 800 }, 1, false],
    ['retina', { width: 1280, height: 800 }, 2, false],
    ['phone', { width: 390, height: 844 }, 3, true],
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile })
    const page = await context.newPage()
    await page.goto(url)
    await page.locator('[data-ready=true] canvas').waitFor()
    await page.screenshot({path:output + label + '-army-3d.png', scale:'css'})
    await page.getByRole('button', { name: '2D', exact:true }).click()
    await page.locator('.ct-grid img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())))
    await page.screenshot({path:output + label + '-army-2d.png', scale:'css'})
    await page.getByRole('button', { name: 'Обучение', exact: true }).click()
    await page.getByRole('button', { name: '2D', exact: true }).click()
    await page.getByRole('button', { name: /^Разведка/ }).click()
    await page.locator('[data-square=e4]').click()
    await page.locator('[data-square=e2]').click()
    const sources = await page.locator('.ct-grid img').evaluateAll(async images => {
      await Promise.all(images.map(img => img.decode()))
      return images.map(img => [img.naturalWidth, img.naturalHeight])
    })
    assert.deepEqual(sources, [[640, 640], [640, 640], [640, 640]])
    await page.waitForTimeout(420)
    await page.screenshot({ path: output + label + '-comparison-2d.png' })
    await page.getByRole('button', { name: '3D', exact: true }).click()
    const canvas = page.locator('[data-ready=true] canvas')
    await canvas.waitFor()
    const metrics = await canvas.evaluate(c => ({ css: [c.clientWidth, c.clientHeight], buffer: [c.width, c.height], samples: c.dataset.samples, dpr: c.dataset.dpr }))
    assert.ok(metrics.buffer[0] >= dpr * metrics.css[0] && metrics.buffer[1] >= dpr * metrics.css[1])
    assert.equal(Number(metrics.dpr), dpr)
    await page.screenshot({ path: output + label + '-comparison-3d.png' })
    console.log(JSON.stringify({ label, ...metrics }))
    await context.close()
  }
} finally { await browser.close() }
