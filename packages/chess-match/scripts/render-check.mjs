import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, webkit } from 'playwright'
import { OrthographicCamera, Vector3 } from 'three'
import { inspectCanvas } from '../../chess-table/check-render.mjs'

const origin = process.env.MATCH_RENDER_URL ?? 'http://127.0.0.1:54678'
const engine = process.env.MATCH_RENDER_BROWSER ?? 'chromium'
assert(['chromium', 'webkit'].includes(engine))
const directory = fileURLToPath(new URL('../../../.qa/three-chess/' + (engine === 'webkit' ? 'webkit' : 'frames') + '/', import.meta.url))
await mkdir(directory,{recursive:true})
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({args:['--mute-audio','--enable-unsafe-swiftshader']})
const button = (p,name) => p.getByRole('button',{name,exact:true})
async function tap(p, at, flipped, height) {
  const box=await p.locator('[data-ready=true] canvas').boundingBox()
  const camera=new OrthographicCamera()
  const side=await p.getByRole('combobox',{name:'Ракурс доски'}).inputValue()
  fitChessCamera(camera,box.width,box.height,side)
  const d=flipped?-1:1, v=new Vector3(d*(at.charCodeAt(0)-100.5),height,d*(4.5-Number(at[1]))).project(camera)
  await p.touchscreen.tap(box.x+(v.x+1)*box.width/2,box.y+(1-v.y)*box.height/2)
}
try {
  for (const [label,width,height,dpr] of [['laptop',1280,720,1],['retina',1280,800,2],['phone',390,844,3]]) {
    for(const game of ['market','seam','impostor']) {
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true,isMobile:label==='phone'})
      const p=await context.newPage()
      await p.goto(origin+'/'+game+'/')
      const canvas=p.locator('[data-ready=true] canvas')
      await canvas.waitFor()
      const edition = {market:'assay-house',seam:'travelling-loom',impostor:'two-faced-theatre'}[game]
      assert.equal(await canvas.locator('..').getAttribute('data-sculpture'),edition)
      assert(await p.evaluate(id=>performance.getEntriesByType('resource').some(r=>r.name.includes(id+'-set-') && r.name.endsWith('.glb')),game))
      console.log(JSON.stringify({game,label,...await inspectCanvas(canvas,dpr)}))
      const shot=part=>p.screenshot({path:directory+game+'-'+label+'-'+part+'.png'})
      const angle=p.getByRole('combobox',{name:'Ракурс доски'})
      assert.equal(await angle.inputValue(),'right')
      const flip=()=>button(p,'Развернуть доску').click()
      for(const [side,white,black] of [['right','army3d','army-right-opposite'],['front','army-front','army-front-opposite'],['far-right','army-far-right','army-opposite']]) {
        await angle.selectOption(side); await shot(white)
        await flip(); await shot(black); await flip()
      }
      await button(p,'2D').click()
      await p.locator('.ct-grid img').evaluateAll(async images=>{await Promise.all(images.map(i=>i.decode())); if(images.length!==32)throw Error('army')})
      await shot('army2d')
      await button(p,'Обучение').click()
      if(game==='impostor'){
        await p.locator('[data-square=b8]').click();await button(p,'Подтвердить').click();await button(p,'Дальше').click()
      }
      const from=game==='market'?'a4':'e3'
      const to=game==='market'?'a6':game==='seam'?'e4':'g5'
      await p.locator('[data-square='+from+']').click()
      await p.locator('[data-square='+to+'] i').waitFor()
      await shot('target2d')
      await button(p,'3D').click();await canvas.waitFor()
      await angle.selectOption({laptop:'front',retina:'right',phone:'far-right'}[label])
      await shot('target3d')
      await button(p,'Развернуть доску').click()
      const flipped=game!=='impostor'
      await tap(p,to,flipped,game==='market'?.26:.02)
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
  for (const game of ['market', 'seam', 'impostor']) {
    const context = await browser.newContext()
    try {
      const page = await context.newPage()
      await page.route('**/' + game + '-set-*.glb', route => route.abort('internetdisconnected'), { times: 1 })
      await page.goto(origin + '/' + game + '/')
      await page.locator('.ct-grid img').first().waitFor()
      await button(page, '3D').click()
      await page.locator('[data-sculpture][data-ready=true] canvas').waitFor()
      console.log(game, 'restored its own set after an interrupted GLB request')
    } finally { await context.close() }
  }
} finally { await browser.close() }
