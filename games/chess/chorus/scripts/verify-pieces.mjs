import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, webkit } from 'playwright'
import { OrthographicCamera, Vector3 } from 'three'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'

const origin = process.env.CHORUS_RENDER_URL ?? 'http://127.0.0.1:54681'
const comparison = process.env.CHORUS_COMPARE ?? 'accepted'
const engine = process.env.CHORUS_BROWSER ?? 'chromium'
const output = fileURLToPath(new URL('../../../../.qa/chorus-quality/' + comparison + '-' + engine + '/',import.meta.url))
await mkdir(output,{recursive:true})
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({channel:engine==='chrome'?'chrome':undefined,args:['--mute-audio','--enable-unsafe-swiftshader']})
try {
  for (const [label,width,height,dpr] of [['laptop',1280,720,1],['retina',1280,800,2],['phone',390,844,3]]) {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true,isMobile:label==='phone'})
    try {
      const page=await context.newPage()
      await page.goto(origin+'/chorus/')
      await page.getByRole('button',{name:'Обучение',exact:true}).click()
      const canvas=page.locator('canvas[data-chorus-pieces="32"]')
      await canvas.waitFor()
      const measure = () => canvas.evaluate(node => {
        const gl=node.getContext('webgl2'), b=node.getBoundingClientRect()
        return {css:[b.width,b.height],buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],samples:gl.getParameter(gl.SAMPLES),floatingShadows:!!gl.getExtension('EXT_color_buffer_float')}
      })
      const size=await measure()
      console.log(JSON.stringify({comparison,engine,label,...size}))
      const shot=async part=>{
        if(comparison==='accepted'){
          const current=await measure()
          assert.deepEqual(current.buffer,size.buffer,label+' density during '+part)
          for(const axis of [0,1]) assert(current.buffer[axis]>=Math.floor(current.css[axis]*dpr),label+' native resolution during '+part)
        }
        await canvas.screenshot({path:output+label+'-'+part+'.png',scale:'device'})
      }
      await shot('initial')
      const box=await canvas.boundingBox(), camera=new OrthographicCamera()
      fitChessCamera(camera,box.width,box.height)
      const point=(at,h)=> {
        const v=new Vector3(at.charCodeAt(0)-100.5,h,4.5-Number(at[1])).project(camera)
        return {x:box.x+(v.x+1)*box.width/2,y:box.y+(1-v.y)*box.height/2}
      }
      for(const [army,square] of [['white','e1'],['black','e8']]){
        const {x,y}=point(square,.4),unit=camera.zoom
        await page.screenshot({path:output+label+'-'+army+'.png',scale:'device',clip:{
          x:Math.floor(x-1.6*unit),y:Math.floor(y-.74*unit),width:Math.floor(3.2*unit),height:Math.floor(1.48*unit)}})
      }
      const tap=async(at,h)=>{const pos=point(at,h);await page.touchscreen.tap(pos.x,pos.y)}
      if(comparison==='public') continue
      await tap('a2',.28);await tap('a4',.03)
      const order=page.getByRole('button',{name:'Выполнить приказ',exact:true})
      await order.waitFor()
      await shot('target')
      await order.click()
      await shot('moving')
      await page.getByRole('button',{name:'Дальше',exact:true}).waitFor()
      await page.waitForTimeout(450);await shot('settled')
      await page.getByRole('button',{name:'Вид доски',exact:true}).click()
      await page.locator('.board-grid').screenshot({path:output+label+'-flat.png',scale:'device'})
    } finally { await context.close() }
  }
} finally { await browser.close() }
