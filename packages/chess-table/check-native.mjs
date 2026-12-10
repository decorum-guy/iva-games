import { OrthographicCamera, Vector3 } from 'three'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectCanvas } from './check-render.mjs'

const [game, address] = process.argv.slice(2)
if (!game || !/^[a-z]+(?:-[a-z]+)*$/.test(game) || !address) throw Error('Pass the game ID and its running address.')
const output = fileURLToPath(new URL('../../.qa/' + game + '/native/', import.meta.url))
await mkdir(output, { recursive:true })

// An isolated bright or dark pixel is a useful indicator of grain. Compare the
// same game, position, renderer and scale. Different artwork has a different baseline.
async function measureRows(page, png, box, unit, dpr) {
  return page.evaluate(async ({ bytes, box, unit, dpr }) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + bytes
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width; canvas.height = img.height
    const context = canvas.getContext('2d')
    context.drawImage(img, 0, 0)
    const rgba = context.getImageData(0, 0, img.width, img.height).data
    function light(x, y) {
      const i = (y * img.width + x) * 4
      return .213 * rgba[i] + .715 * rgba[i + 1] + .072 * rgba[i + 2]
    }
    let pixels = 0, outliers = 0
    const left = Math.max(1, Math.round((box.width / 2 - 3.85 * unit) * dpr))
    const right = Math.min(img.width - 1, (box.width / 2 + 3.85 * unit) * dpr)
    for (const side of [-1, 1]) {
      const center = box.height / 2 + side * 2.7 * unit
      const top = Math.max(1, Math.round((center - .65 * unit) * dpr))
      const bottom = Math.min(img.height - 1, (center + .65 * unit) * dpr)
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const value = light(x, y)
        const neighbours = [light(x - 1, y), light(x + 1, y), light(x, y - 1), light(x, y + 1)]
        if (value - Math.max(...neighbours) > 10 || Math.min(...neighbours) - value > 10) outliers++
        pixels++
      }
    }
    return { pixels, outliers, outliersPerMillion:Math.round(1_000_000 * outliers / pixels) }
  }, { bytes:png.toString('base64'), box, unit, dpr })
}
const echo = game === 'echo'
const reports = []
for (const name of ['chrome','webkit']) {
  const browser = name === 'chrome' ? await chromium.launch({channel:'chrome', args:['--mute-audio']}) : await webkit.launch()
  try {
    for (const [label, width, height, dpr] of [['notebook',1280,720,1], ['retina',1280,800,2], ['phone',390,844,3]]) {
      const ctx = await browser.newContext({viewport:{width,height}, deviceScaleFactor:dpr, isMobile:label === 'phone', hasTouch:label === 'phone'})
      try {
        const page = await ctx.newPage()
        await page.goto(address)
        const stage = page.locator('[data-ready=true] canvas')
        await stage.waitFor()
        assert.equal(await stage.locator('..').getAttribute('data-sculptures'), '12', 'Both commissioned armies loaded')
        const size = await inspectCanvas(stage, dpr)
        const box = await stage.boundingBox()
        const camera = new OrthographicCamera()
        fitChessCamera(camera, box.width, box.height)
        const unit = camera.zoom
        const path = suffix => join(output, name + '-' + label + '-' + suffix + '.png')
        const frame = await stage.screenshot({path:path('3d'), scale:'device'})
        const grain = await measureRows(page, frame, box, unit, dpr)
        const knight = new Vector3(-2.5, .42, 3.5).project(camera)
        const x = box.x + (knight.x + 1) * box.width / 2
        const y = box.y + (1 - knight.y) * box.height / 2
        await page.screenshot({path:path('knight'),scale:'device',clip:{
          x:Math.floor(x - .58 * unit), y:Math.floor(y - .7 * unit),
          width:Math.ceil(1.35 * unit), height:Math.ceil(1.45 * unit),
        }})
        await page.getByRole('button',{name:echo ? 'Повернуть доску' : 'Развернуть доску'}).click()
        await stage.screenshot({path:path('reverse'),scale:'device'})
        await page.getByRole('button',{name:'2D',exact:true}).click()
        const portraits = await page.locator(echo ? '.flat-grid img' : '.ct-grid img').evaluateAll(async imgs => {
          await Promise.all(imgs.map(img => img.decode()))
          return imgs.map(img => ({ width: img.naturalWidth, url: new URL(img.currentSrc).pathname }))
        })
        assert.ok(portraits.length >= 16)
        assert.ok(portraits.every(img => img.width >= 512 && img.url.includes('/sculpted-v1/')), 'Full-size matching portraits')
        await page.locator(echo ? '.flat-frame' : '.ct-flat').screenshot({path:path('2d'),scale:'device'})
        reports.push({name,label,...size,...grain})
      } finally { await ctx.close() }
    }
    if (name === 'chrome') {
      const guest = await browser.newContext()
      try {
        const page = await guest.newPage()
        await page.route(/\.glb(?:$|\?)/, route => route.abort('internetdisconnected'), { times: 1 })
        await page.goto(address)
        await page.locator(echo ? '.flat-grid img' : '.ct-grid img').first().waitFor()
        await page.getByRole('button', { name: '2D', exact: true, pressed: true }).waitFor()
        await page.getByRole('button', { name: '3D', exact: true }).click()
        await page.locator('[data-sculptures="12"] canvas').waitFor()
        console.log('Recovered all twelve sculptures after an interrupted GLB request.')
      } finally { await guest.close() }
    }
  } finally { await browser.close() }
}
await writeFile(join(output,'measurements.json'),JSON.stringify(reports,null,2))
console.table(reports.map(({name,label,samples,outliersPerMillion}) => ({name,label,samples,outliersPerMillion})))
