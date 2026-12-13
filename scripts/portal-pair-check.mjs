import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

export async function checkPair(portal, chess) {
  for (const url of [portal + '/api/platform/v1/session', chess + '/api/fms/health']) {
    let n = 0
    while (!(await fetch(url).then(r => r.ok).catch(() => false))) {
      if (++n > 80) throw Error('Local server did not start')
      await delay(250)
    }
  }
  const browser = await chromium.launch({ channel: process.env.IVA_BROWSER || 'chromium', headless: true })
  try {
    for (const [width, height, dpr, mobile] of [[1280, 800, 1, false], [1280, 800, 2, false], [375, 590, 2, true]]) {
      const context = await browser.newContext({ viewport: {width, height}, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: dpr })
      try {
        const page = await context.newPage()
        page.setDefaultTimeout(18000)
        const errors = []
        page.on('pageerror', e => errors.push(e.name))
        await page.route('**/*', route => [portal, chess].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
        const button = name => page.getByRole('button', {name, exact:true})
        const press = locator => mobile ? locator.tap() : locator.click()
        const cell = square => page.locator('.ct-cell[data-square="' + square + '"]')
        const snap = async name => {
          if (process.env.IVA_ROOM_INSPECT) await page.locator('.ct-stage').screenshot({path: '.qa/fms-' + width + '-' + dpr + '-' + name + '.png'})
        }
        await page.goto(portal + '/chess')
        const link = page.locator('article').filter({has:page.getByRole('heading', {name:'ФМС', exact:true})}).getByRole('link',{name:'Играть'})
        assert.equal(await link.getAttribute('href'), chess + '/fms/')
        await press(link)
        await press(button('С другом'))
        await press(button('На одном устройстве'))
        const board = page.locator('.ct-canvas[data-sculptures="12"] canvas')
        await board.waitFor()
        const size = await board.evaluate(el => [el.clientWidth, el.clientHeight, el.width, el.height, devicePixelRatio])
        console.log('FMS', width, 'CSS, buffer, DPR', size)
        assert(size[2] >= size[0] && size[3] >= size[1])
        await snap('3d')
        await press(button('2D'))
        await page.waitForFunction(() => {
          const images = Array.from(document.querySelectorAll('.ct-cell img'))
          return images.length === 32 && images.every(i => i.complete && i.naturalWidth)
        })
        await snap('2d')
        for (const sq of ['e2','e4','d7','d5','e4']) await press(cell(sq))
        await page.locator('[data-testid="match-status"][data-ply="2"]').waitFor()
        await snap('target-2d')
        await press(button('3D'))
        await board.waitFor()
        await snap('target-3d')
        await press(button('2D'))
        await press(button('Развернуть доску'))
        if (!await cell('e4').evaluate(el => el.classList.contains('ct-selected'))) await press(cell('e4'))
        await press(cell('d5'))
        await page.locator('[data-testid="match-status"][data-ply="3"]').waitFor()
        assert.deepEqual(errors, [])
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
