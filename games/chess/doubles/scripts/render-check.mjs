import { chromium } from 'playwright'
import { defaultCameraSide } from '@iva-games/chess-table/camera-geometry'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { installCameraProbe } from '../../../../packages/chess-table/camera-probe.mjs'
import { inspectCanvas } from '../../../../packages/chess-table/check-render.mjs'

const url = process.env.DOUBLES_RENDER_URL ?? 'http://127.0.0.1:5232/doubles/'
const output = resolve(process.env.DOUBLES_RENDER_OUTPUT ?? '.qa/doubles/render')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  args: ['--enable-unsafe-swiftshader'],
})

const angleControl = page => page.getByRole('combobox', { name: /^(Ракурс доски|Board angle)$/ })

async function checkPortraitScale(page) {
  const heights = await page.locator('.ct-grid').evaluate(grid => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const ctx = canvas.getContext('2d', {willReadFrequently:true})
    return ['a2','c1','a7','c8'].map(square => {
      ctx.clearRect(0,0,96,96)
      ctx.drawImage(grid.querySelector('[data-square="' + square + '"] img'),0,0,96,96)
      const {data} = ctx.getImageData(0,0,96,96)
      let first = 96, last = -1
      for (let i=3;i<data.length;i+=4) if (data[i]>90) {
        const row = Math.floor(i/(4*96))
        first = Math.min(first,row)
        last = Math.max(last,row)
      }
      return last-first+1
    })
  })
  for (const [pawn,bishop] of [heights.slice(0,2),heights.slice(2)]) {
    assert.ok(pawn/bishop>.35 && pawn/bishop<.62,
      'The open-hand pawn must stay visible and distinctly shorter than the mitre in the shipped portraits')
  }
}

async function select3d(page, at, reversed, touch) {
  const targetYaw = {front:0,right:8,'far-right':16}[await angleControl(page).inputValue()]
  await page.waitForFunction(([yaw,flip]) => {
    const probe=window.chessProbe, frame=probe?.history.at(-1)
    return probe?.canvas.isConnected && frame && Math.abs(frame.yaw-yaw)<.02 && (Math.abs(frame.rawYaw)>90)===flip
  }, [targetYaw,reversed])
  const [x,y] = await page.evaluate(square =>
    window.chessProbe.project(square.charCodeAt(0)-100.5,.04,4.5-Number(square[1])),at)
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
    await page.addInitScript(installCameraProbe,true)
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
    await checkPortraitScale(page)
    await capture('initial-2d')

    await button('Обучение').click()
    await page.getByTestId('tutorial-start').click()
    await page.locator('[data-square=c6]').click()
    await page.locator('.ct-capture').waitFor()
    await capture('target-2d')
    const preview = page.locator('.db-preview')
    await preview.getByText(/У соперника исчезнет.*Пешка a4/).waitFor()
    await preview.getByText(/У вас исчезнет.*Ферзь h5/).waitFor()
    await capture('linked-losses-2d')
    await button('Отмена').click()
    await preview.waitFor({state:'hidden'})
    await page.locator('[data-square=h5] img').waitFor()
    await button('3D').click()
    await canvas.waitFor()
    await angleControl(page).selectOption(side)
    await select3d(page,'c6',false,mobile)
    await page.locator('.db-preview').waitFor()
    await capture('linked-losses-3d')
    await select3d(page,'a4',false,mobile)
    await page.getByText(/Пешка a4 и чёрный ферзь h5 исчезли\. Слон выжил/).waitFor()
    await button('Следующий этюд').click()
    await button('Развернуть доску').click()
    await select3d(page,'c3',true,mobile)
    await page.locator('.db-preview').waitFor()
    await capture('capture-reversed-3d')
    await select3d(page,'d5',true,mobile)
    await page.getByText(/Белый конь выжил на d5/).waitFor()
    await capture('after-move')
    await button('Меню').click()
    await button('С другом').click()
    await button('На одном устройстве').click()
    await button('К доске').click()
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
