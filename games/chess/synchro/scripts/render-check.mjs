import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const url = process.env.SYNCHRO_RENDER_URL ?? 'http://127.0.0.1:5232/synchro/'
const out = fileURLToPath(new URL('../../../../.qa/synchro/', import.meta.url))
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
try {
  for (const [label, viewport, dpr, mobile] of [
    ['regular', { width: 1280, height: 800 }, 1, false],
    ['retina', { width: 1280, height: 800 }, 2, false],
    ['phone', { width: 390, height: 844 }, 3, true],
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile })
    const page = await context.newPage()
    await page.goto(url)
    await page.locator('[data-ready=true] canvas').waitFor()
    await page.screenshot({path:out + label + '-army-3d.png', scale:'css'})
    await page.getByRole('button', { name: '2D', exact:true }).click()
    await page.locator('.ct-grid img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())))
    await page.screenshot({path:out + label + '-army-2d.png', scale:'css'})
    await page.getByRole('button', { name: 'Обучение', exact: true }).click()
    await page.getByRole('button', { name: '2D', exact: true }).click()
    await page.locator('[data-square=b3]').click(); await page.locator('[data-square=a4]').click()
    await page.getByRole('button', { name: 'Подтвердить приказ' }).click()
    await page.getByRole('button', { name: 'Такт 4', exact: true }).click()
    const sources = await page.locator('.ct-grid img').evaluateAll(async images => {
      await Promise.all(images.map(img => img.decode()))
      return images.map(img => [img.naturalWidth, img.naturalHeight])
    })
    assert.deepEqual(sources, [[640, 640], [640, 640], [640, 640]])
    await page.waitForTimeout(420)
    await page.screenshot({path:out + label + '-2d.png'})
    await page.getByRole('button', { name: '3D', exact: true }).click()
    const canvas = page.locator('[data-ready=true] canvas')
    await canvas.waitFor()
    const m = await canvas.evaluate(c => ({ css: [c.clientWidth, c.clientHeight], buffer: [c.width, c.height], samples: c.dataset.samples, dpr: c.dataset.dpr }))
    assert.ok(m.buffer[0] >= dpr * m.css[0] && m.buffer[1] >= dpr * m.css[1])
    assert.equal(Number(m.dpr), dpr)
    await page.screenshot({path:out + label + '-3d.png'})
    console.log(JSON.stringify({ label, ...m }))
    await context.close()
  }
} finally { await browser.close() }
