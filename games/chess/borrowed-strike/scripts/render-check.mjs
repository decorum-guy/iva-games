import { chromium } from 'playwright'
import { OrthographicCamera, Vector3 } from 'three'
import { defaultCameraSide, fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { inspectCanvas } from '../../../../packages/chess-table/check-render.mjs'

const url = process.env.BORROWED_STRIKE_RENDER_URL ?? 'http://127.0.0.1:5286/borrowed-strike/'
const output = resolve(process.env.BORROWED_STRIKE_RENDER_OUTPUT ?? '.qa/borrowed-strike/render')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
})

const angleControl = page => page.getByRole('combobox', { name: /^(Ракурс доски|Board angle)$/ })

async function select3d(page, at, reversed, touch) {
  const box = await page.locator('[data-ready=true] canvas').boundingBox()
  assert.ok(box)
  const camera = new OrthographicCamera()
  fitChessCamera(camera, box.width, box.height, await angleControl(page).inputValue())
  const sign = reversed ? -1 : 1
  const point = new Vector3(sign * (at.charCodeAt(0) - 100.5), .04, sign * (4.5 - Number(at[1]))).project(camera)
  const x = box.x + (point.x + 1) * box.width / 2
  const y = box.y + (1 - point.y) * box.height / 2
  if (touch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

try {
  for (const [label, viewport, dpr, mobile, side] of [
    ['laptop', { width:1280, height:640 }, 1, false, 'front'],
    ['retina', { width:1280, height:800 }, 2, false, 'right'],
    ['phone', { width:390, height:844 }, 3, true, 'far-right'],
  ]) {
    const context = await browser.newContext({viewport, deviceScaleFactor:dpr, isMobile:mobile, hasTouch:mobile})
    const page = await context.newPage()
    page.setDefaultTimeout(75000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(url)
    const capture = suffix => page.screenshot({path:resolve(output, label + '-' + suffix + '.png')})
    const button = text => page.getByRole('button', {name:text, exact:true})
    const canvas = page.locator('[data-ready=true] canvas')
    await canvas.waitFor()
    const metrics = await inspectCanvas(canvas, dpr)
    assert.equal(await angleControl(page).inputValue(), defaultCameraSide)
    await angleControl(page).selectOption(side)
    await capture('initial-3d')
    await button('2D').click()
    await page.locator('.ct-grid img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())))
    await capture('initial-2d')

    await button('Обучение').click()
    await page.locator('[data-square=d4]').click()
    await page.locator('.ct-capture').waitFor()
    await capture('target-2d')
    await page.locator('[data-square=f6]').click()
    await page.locator('.bs-preview').waitFor()
    await capture('diagonal-2d')
    await button('Отмена').click()
    await button('3D').click()
    await canvas.waitFor()
    await angleControl(page).selectOption(side)
    await select3d(page,'d4',false,mobile)
    await button('Показать угрозы королю').click()
    await capture('king-lines')
    await select3d(page,'f6',false,mobile)
    await page.locator('.bs-preview').waitFor()
    await capture('diagonal-3d')
    await button('Нанести удар').click()
    await button('Следующий этюд').click()
    await select3d(page,'d4',false,mobile)
    await select3d(page,'f6',false,mobile)
    await button('Оставить ладью на d4').click()
    await button('Следующий этюд').click()
    await button('Развернуть доску').click()
    await select3d(page,'b5',true,mobile)
    await select3d(page,'d7',true,mobile)
    await button('Нанести удар').click()
    await select3d(page,'f8',true,mobile)
    await select3d(page,'d7',true,mobile)
    await page.locator('.bs-preview').waitFor()
    await capture('leap-reversed-3d')
    await button('Нанести удар').click()
    await button('Следующий этюд').waitFor()
    await capture('after-move')
    await button('Меню').click()
    await button('С другом').click()
    await button('На одном устройстве').click()
    await select3d(page,'e2',false,mobile)
    await capture('empty-target-3d')
    await select3d(page,'e4',false,mobile)
    await page.getByText('История · 1',{exact:true}).waitFor()
    const bounds = await page.evaluate(() => ({
      w:innerWidth, h:innerHeight, scrollW:document.documentElement.scrollWidth,
      scrollH:document.documentElement.scrollHeight,
    }))
    assert.ok(bounds.scrollW <= bounds.w && bounds.scrollH <= bounds.h, 'The viewport overflows')
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({profile:label,side,...metrics,pageBounds:bounds}))
    await context.close()
  }
} finally { await browser.close() }
