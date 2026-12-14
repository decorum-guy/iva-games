// The catalogue cover is rendered from our in-game models and light rig.
// Run against the game's local Vite server. No photos or HUD screenshots.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [port = '42471', choose] = process.argv.slice(2)
if (!/^\d+$/.test(port)) throw new Error('Provide the local Vite port')
const game = fileURLToPath(new URL('../',import.meta.url))
const out = path.resolve(game,'../../.qa/monster-view/art')
await mkdir(out,{recursive:true})
const browser = await chromium.launch({args:['--enable-gpu','--use-angle=d3d11','--disable-background-networking']})
try {
  const page = await browser.newPage({viewport:{width:1080,height:630}})
  await page.goto('http://127.0.0.1:' + port + '/postcard.html', { waitUntil:'networkidle', timeout:120000 })
  await page.waitForSelector('canvas[data-plush=ready]',{timeout:100000})
  const cards = await page.evaluate(async () => {
    const { postcard, original, promenade, shortcut, postcardOffer } = await import('/src/core/postcard.ts')
    const { createStage } = await import('/src/art/stage.ts')
    const { loadPlush } = await import('/src/art/puppet.ts')
    await loadPlush()
    const canvas = document.createElement('canvas'), glints = document.createElement('canvas')
    const stage = createStage(canvas, glints)
    const w=1080,h=630
    const render = (time,scale,cx,cy,hotel,path) => {
      const width=w*scale,height=h*scale
      stage.resize({w,h,box:{width,height,left:cx*w-width/2,top:cy*h-height/2}})
      const city=postcard()
      city.hotels = hotel.map(([tile,owner,floors],id)=>({tile,owner,floors,id}))
      city.festivals=[]
      stage.draw({city,path,offers:[postcardOffer(original)],time,lens:'poster',reduced:false})
      return canvas.toDataURL('image/webp',0.945).split(',')[1]
    }
    await new Promise((ok)=>requestAnimationFrame(ok))
    const row = [[14,0,1],[8,1,2],[6,2,1],[17,0,1]]
    const take = [
      render(-1,1.08,0.5,0.53,[[11,1,2],[17,0,1],[9,2,1]],[]),
      render(2000,1.5,0.5,0.50,row,promenade),
      render(2710,1.46,0.44,0.56,row,shortcut),
      render(5760,1.47,0.53,0.50,[[11,1,2],[18,1,1],[13,0,1],[16,2,2]],promenade),
    ]
    stage.dispose()
    return take
  })
  for (const [i,card] of cards.entries()) {
    if (!card || card.length < 5000) throw new Error('No art')
    const pixels = Buffer.from(card,'base64')
    if (choose === String(i)) await writeFile(path.join(game,'cover.webp'),pixels)
    await writeFile(path.join(out,'take-' + i + '.webp'),pixels)
  }
} finally { await browser.close() }
