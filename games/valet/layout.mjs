// Regression check for the bilingual title, last button and shot controls on real layouts.
// From the repository root, run build.mjs once. No running server or account required.
import {strict as assert} from 'node:assert'
import {start,play} from './rules.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {chromium,webkit}=await import(process.env.VALET_PLAYWRIGHT?pathToFileURL(resolve(process.env.VALET_PLAYWRIGHT)):'playwright-core')
const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch()
const profiles=[[360,640],[390,700],[375,812],[740,360],[844,390],[768,1024],[1024,768],[1280,720],[1440,900]]
const file=new URL('../../.qa/valet/valet-offline.html',import.meta.url)
const errors=[]
async function verify(page,state,controls){
 const trace=await page.evaluate(ids=>{
  return ids.filter(id=>{
   const el=document.querySelector(id),b=el.getBoundingClientRect()
   return !b.width||b.left < -1||b.right > innerWidth+1||b.bottom>innerHeight+1||b.top< -1
  })
 },controls)
 if(trace.length)errors.push([page.viewportSize(),state,trace])
}
try{
 for(const [width,height] of profiles){
  const mobile=width<=900
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'ru-RU',reducedMotion:'reduce'})
  p.setDefaultTimeout(5000)
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('External dependency')})
  await p.context().setOffline(true)
  await p.goto(file.href)
  await p.waitForFunction(()=>document.querySelector('#robots button')!==null)
  await verify(p,'entry',['#local','#friends','#lesson','#how','#lang','.wordmark'])
  assert(await p.locator('#coast').evaluate(img=>img.complete&&img.naturalWidth>1000))
  await p.click('#lesson')
  await verify(p,'practice',['canvas','#go','#retry','#skip'])
  assert.match(await p.innerText('#report'),/центр/)
  await p.keyboard.press('e')
  assert.match(await p.innerText('#report'),/75%/)
  await p.locator('#steps button').nth(2).click()
  assert.match(await p.innerText('#report'),/Давай/)
  await p.click('#home')
  await p.keyboard.press('ArrowDown')
  assert(await p.locator('#local').evaluate(el=>el===document.activeElement))
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('ArrowLeft')
  assert(await p.locator('#robots button').first().evaluate(el=>el===document.activeElement&&el.classList.contains('chosen')))
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('ArrowDown')
  assert(await p.locator('#friends').evaluate(el=>el===document.activeElement))
  await p.keyboard.press('Enter')
  assert.deepEqual(await p.locator('#scores .row').allTextContents().then(text=>text.map(line=>line.includes('Игрок'))),[true,true])
  await p.click('#home')
  await p.click('#lang')
  p.once('dialog',popup=>popup.accept())
  await p.locator('#seats button').last().click()
  await p.locator('#robots button').first().click()
  await verify(p,'four players',['#local','#lesson','#robots button:last-child','.wordmark'])
  await p.click('#local')
  await verify(p,'table',['canvas','#go','#pass','#receipt'])
  await p.click('#home')
  await verify(p,'resume',['#resume','#local','#lesson','.wordmark'])
  if(width===375||width===1280){
   // A real tied ledger before the last turn. The award must not leak into the rematch.
   let s=start(4)
   while(s.turn<s.n*s.rounds-1)s=play(s,{pass:true}).next
   await p.evaluate(s=>localStorage.setItem('riviera.match.1',JSON.stringify({s,config:{human:s.n},last:null})),s)
   await p.reload()
   await p.click('#resume')
   await p.click('#pass')
   await p.waitForSelector('#again')
   assert.equal(await p.locator('#winner .badge').count(),4)
   await verify(p,'shared win',['#again','#receipt','#winner'])
   await p.click('#again')
   assert(await p.locator('#prize').isHidden())
   assert.equal(await p.locator('#scores strong').first().innerText(),'0')
  }
  await p.context().close()
 }
 assert.deepEqual(errors,[])
 console.log(browser.browserType().name(),profiles.length,'layouts passed')
}finally{await browser.close()}
