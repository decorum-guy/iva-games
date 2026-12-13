import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {chromium}=await import(process.env.VALET_PLAYWRIGHT?pathToFileURL(resolve(process.env.VALET_PLAYWRIGHT)):'playwright-core')
const browser=await chromium.launch()
const name=process.argv[2]||'after'
if(!/^[a-z0-9-]+$/.test(name))throw Error('output')
const root='.qa/valet/'+name+'/'
await mkdir(root,{recursive:true})
try{
 for(const [width,height,dpr] of [[1280,720,1],[375,760,3],[360,640,3]]){
  const mobile=dpr>1
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:mobile,isMobile:mobile})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.clock.install({time:new Date(2026,1,1)})
  await p.goto('http://127.0.0.1:46139/')
  await p.waitForLoadState('networkidle')
  const snap=async label=>{
   await p.screenshot({path:root+width+'-'+label+'.png',scale:'css'})
   if(mobile&&width===375)await p.locator('canvas').screenshot({path:root+width+'-'+label+'-3x.png'})
  }
  await p.locator('#seats button').last().click()
  await p.locator('#robots button').first().click()
  await p.click('#local');await p.waitForTimeout(360);await snap('start')
  await p.click('#home');await p.click('#lesson')
  await p.keyboard.press('e');await p.locator('#force').fill('1290')
  await snap('aim')
  await p.clock.pauseAt(new Date(2026,1,1,0,1))
  await p.keyboard.press('Space')
  for(const [time,label] of [[152,'impact'],[310,'flight'],[125,'bank'],[1300,'stop']]){
   await p.clock.runFor(time)
   await p.screenshot({path:root+width+'-'+label+'.png',scale:'css'})
  }
  console.log(width,await p.locator('#scores strong').allTextContents(),errors)
  await p.context().close()
 }
}finally{await browser.close()}
