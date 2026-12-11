import { cameraYaw } from '@iva-games/chess-table/camera-geometry'
import { installCameraProbe } from '../../chess-table/camera-probe.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, webkit } from 'playwright'
import { inspectCanvas } from '../../chess-table/check-render.mjs'

const origin = process.env.MATCH_RENDER_URL ?? 'http://127.0.0.1:54678'
const engine = process.env.MATCH_RENDER_BROWSER ?? 'chromium'
assert(['chromium', 'chrome', 'webkit'].includes(engine))
const output = engine === 'chromium' ? 'frames' : engine
const directory = fileURLToPath(new URL('../../../.qa/three-chess/' + output + '/', import.meta.url))
await mkdir(directory, { recursive: true })
const browser = engine === 'webkit'
  ? await webkit.launch()
  : await chromium.launch(engine === 'chrome'
    ? { channel: 'chrome', args: ['--disable-quic', '--mute-audio'] }
    : { args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
console.log(engine, browser.version(), origin)
const digest = data => createHash('sha256').update(data).digest('hex')
const games = ['market', 'seam', 'impostor']
const editions = {market:'assay-house',seam:'travelling-loom',impostor:'two-faced-theatre'}
function waitForModel(page, id) {
  return page.waitForResponse(response => {
    const name = new URL(response.url()).pathname.split('/').pop()
    return name.startsWith(id + '-set-') && name.endsWith('.glb')
  })
}
async function checkModel(response, game) {
  assert.equal(response.status(), 200)
  const hash = digest(await response.body())
  assert.equal(hash, expected.get(game), game + ' must load its own published artwork')
  return hash
}
const expected = new Map(await Promise.all(games.map(async id => {
  const file = new URL(`../../../games/chess/${id}/art/${id}-set.glb`, import.meta.url)
  return [id, digest(await readFile(file))]
})))
const button = (p,name) => p.getByRole('button',{name,exact:true})
async function settle(page, side, flipped) {
  const target = cameraYaw(side) * 180 / Math.PI + (flipped ? 180 : 0)
  await page.waitForFunction(yaw => {
    const probe = window.chessProbe
    const pose = probe?.history.at(-1)
    return probe?.canvas?.isConnected && pose && Math.abs(((pose.rawYaw-yaw+540)%360)-180)<.02
  }, target)
}
async function choose3DSquare(page, at, height, touch) {
  const xy=await page.evaluate(([square,y])=>window.chessProbe.project(
    square.charCodeAt(0)-100.5, y, 4.5-Number(square[1]),
  ), [at,height])
  if (touch) await page.touchscreen.tap(...xy)
  else await page.mouse.click(...xy)
}

try {
  for (const [label,width,height,dpr] of [['laptop',1280,720,1],['retina',1280,800,2],['phone',390,844,3]]) {
    for(const game of games) {
      const touch = label === 'phone'
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:touch,isMobile:touch})
      const p=await context.newPage()
      await p.addInitScript(installCameraProbe,true)
      const [resource] = await Promise.all([
        waitForModel(p, game),
        p.goto(origin + '/' + game + '/'),
      ])
      const canvas=p.locator('[data-ready=true] canvas')
      await canvas.waitFor()
      assert.equal(await canvas.locator('..').getAttribute('data-sculpture'), editions[game])
      const modelHash = await checkModel(resource, game)
      console.log(JSON.stringify({game,label,modelHash,...await inspectCanvas(canvas,dpr)}))
      const shot=part=>p.screenshot({path:directory+game+'-'+label+'-'+part+'.png'})
      const angle=p.getByRole('combobox',{name:'Ракурс доски'})
      assert.equal(await angle.inputValue(),'right')
      const flip=()=>button(p,'Развернуть доску').click()
      for(const [side,white,black] of [['right','army3d','army-right-opposite'],['front','army-front','army-front-opposite'],['far-right','army-far-right','army-opposite']]) {
        await angle.selectOption(side); await settle(p,side,false); await shot(white)
        await flip(); await settle(p,side,true); await shot(black); await flip(); await settle(p,side,false)
      }
      await button(p,'2D').click()
      await p.locator('.ct-grid img').evaluateAll(async images=>{await Promise.all(images.map(i=>i.decode())); if(images.length!==32)throw Error('army')})
      await shot('army2d')
      await button(p,'Обучение').click()
      await p.getByTestId('tutorial-start').click()
      if(game==='impostor'){
        await p.locator('[data-square=b8]').click();await button(p,'Подтвердить').click();await button(p,'Дальше').click()
      }
      const from=game==='market'?'a4':'e3'
      const to=game==='market'?'a6':game==='seam'?'e4':'g5'
      const fromCell = p.locator('[data-square='+from+']')
      if (touch) await fromCell.tap()
      else await fromCell.click()
      await p.locator('[data-square='+to+'] i').waitFor()
      await shot('target2d')
      await button(p,'3D').click();await canvas.waitFor()
      const targetSide={laptop:'front',retina:'right',phone:'far-right'}[label]
      await angle.selectOption(targetSide)
      await settle(p,targetSide,game==='impostor')
      await shot('target3d')
      await button(p,'Развернуть доску').click()
      const flipped=game!=='impostor'
      await settle(p,targetSide,flipped)
      await choose3DSquare(p,to,game==='market'?.26:.02,touch)
      if (game === 'impostor') await button(p,'Подтвердить').click()
      await button(p,'Дальше').waitFor()
      assert.equal(await button(p,'Подтвердить').count(),0)
      await shot('outcome')
      await p.waitForTimeout(380)
      await shot('settled')
      assert(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight<=innerHeight+1))
      await context.close()
    }
  }
  for (const game of games) {
    const context = await browser.newContext()
    try {
      const page = await context.newPage()
      await page.route('**/' + game + '-set-*.glb', route => route.abort('internetdisconnected'), { times: 1 })
      await page.goto(origin + '/' + game + '/')
      await page.locator('.ct-grid img').first().waitFor()
      const [restored] = await Promise.all([waitForModel(page, game), button(page, '3D').click()])
      await page.locator('[data-sculpture="' + editions[game] + '"][data-ready=true] canvas').waitFor()
      await checkModel(restored, game)
      console.log(game, 'restored its own set after an interrupted GLB request')
    } finally { await context.close() }
  }
} finally { await browser.close() }
