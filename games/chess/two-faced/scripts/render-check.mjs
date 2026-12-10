import { chromium } from 'playwright'
import { OrthographicCamera, Vector3 } from 'three'
import { defaultCameraSide, fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { inspectCanvas } from '../../../../packages/chess-table/check-render.mjs'

const url = process.env.TWO_FACED_RENDER_URL ?? 'http://127.0.0.1:5284/two-faced/'
const output = resolve(process.env.TWO_FACED_RENDER_OUTPUT ?? '.qa/two-faced/render')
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
    await page.getByTestId('tutorial-start').click()
    await page.locator('[data-square=e3]').click()
    await page.locator('.ct-capture').waitFor()
    await capture('target-2d')
    await button('3D').click()
    await canvas.waitFor()
    await angleControl(page).selectOption(side)
    await capture('target-3d')
    await select3d(page, 'e4', false, mobile)
    await page.getByText(/Сделайте ответ чёрных/).waitFor()
    await button('Развернуть доску').click()
    await select3d(page, 'g8', true, mobile)
    await page.getByText('Король · g8').waitFor()
    await capture('empty-target-reversed-3d')
    await select3d(page, 'h8', true, mobile)
    await page.getByText(/Сыграйте e4×d5/).waitFor()
    await select3d(page, 'e4', true, mobile)
    await capture('capture-reversed-3d')
    await select3d(page,'d5',true,mobile)
    await page.getByText(/Пешка взяла сначала прямо/).waitFor()
    await capture('after-move')
    const bounds = await page.evaluate(() => ({
      w:innerWidth, h:innerHeight, scrollW:document.documentElement.scrollWidth,
      scrollH:document.documentElement.scrollHeight,
    }))
    assert.ok(bounds.scrollW <= bounds.w && bounds.scrollH <= bounds.h, 'The viewport overflows')
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({profile:label,side,...metrics,viewport:bounds}))
    await context.close()
  }
} finally { await browser.close() }
