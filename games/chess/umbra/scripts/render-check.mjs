import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {inspectCanvas} from '../../../../packages/chess-table/check-render.mjs'
const address=process.env.UMBRA_RENDER_URL??'http://127.0.0.1:5252/umbra/'
const out=fileURLToPath(new URL('../../../../.qa/umbra/',import.meta.url))
await mkdir(out,{recursive:true})
for(const engine of ['chrome','webkit']){
 const browser=engine==='chrome'?await chromium.launch({channel:'chrome',args:['--mute-audio']}):await webkit.launch()
 try{
  for(const [label,width,height,dpr] of [['notebook',1280,720,1],['retina',1280,800,2],['phone',390,844,3]]){
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:dpr===3,isMobile:dpr===3})
   try{
    const p=await ctx.newPage(), button=name=>p.getByRole('button',{name,exact:true})
    await p.goto(address);await button('Обучение').click();await button('2D').click()
    await p.locator('[data-square=a1]').click();await p.locator('[data-square=a4]').click();await p.getByRole('button',{name:/Подтвердить ход/}).click()
    await button('Выбрать слой').click();await p.locator('[data-square=a4]').click()
    await button('Тень · Чёрные, ладья').waitFor()
    const pair=p.locator('[data-square=a4]')
    assert.equal(await pair.locator('img').count(),2)
    await pair.screenshot({path:out+engine+'-'+label+'-two-rooks.png',scale:'device'})
    await p.screenshot({path:out+engine+'-'+label+'-layers-2d.png',scale:'device'})
    await button('3D').click();const canvas=p.locator('[data-ready=true] canvas');await canvas.waitFor()
    const resolution=await inspectCanvas(canvas,dpr);console.log(engine,label,resolution.buffer)
    await p.screenshot({path:out+engine+'-'+label+'-layers-3d.png',scale:'device'})
    await button('Тень').click();await canvas.waitFor();await p.screenshot({path:out+engine+'-'+label+'-shadow.png',scale:'device'})
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
}
