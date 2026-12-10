import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { inspectCanvas } from '../../../../packages/chess-table/check-render.mjs'

const url = process.env.PARADOX_RENDER_URL ?? 'http://127.0.0.1:5242/paradox/'
const out = fileURLToPath(new URL('../../../../.qa/paradox/', import.meta.url))
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
try {
  for (const [label, width, height, dpr] of [['notebook',1280,720,1], ['retina',1280,800,2], ['phone',390,844,3]]) {
    const context = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:dpr, hasTouch:dpr===3, isMobile:dpr===3 })
    try {
      const page = await context.newPage()
      const button = name => page.getByRole('button', { name, exact:true })
      await page.goto(url)
      await button('Обучение').click()
      await button('2D').click()
      const pick = at => page.locator('[data-square='+at+']').click()
      await pick('e4')
      await button('Расщепить').click()
      await pick('d6')
      await pick('f6')
      await page.getByRole('button',{name:/Подтвердить ход/}).click()
      assert.equal(await page.locator('.ct-fragment').count(),2)
      const guide = page.locator('.ct-links')
      await guide.waitFor()
      await page.screenshot({path:out+label+'-pair-2d.png',scale:'device'})
      await button('3D').click()
      const canvas = page.locator('[data-ready=true] canvas')
      await canvas.waitFor()
      const metrics = await inspectCanvas(canvas,dpr)
      await page.screenshot({path:out+label+'-pair-3d.png',scale:'device'})
      await button('Проба пары').click()
      await button('2D').click()
      await pick('c3')
      await pick('d5')
      await page.getByRole('button',{name:/Подтвердить ход/}).click()
      assert.equal(await page.locator('.px-coins li').count(),2)
      await page.screenshot({path:out+label+'-coins.png',scale:'device',animations:'disabled'})
      console.log(label, metrics)
    } finally { await context.close() }
  }
} finally { await browser.close() }
