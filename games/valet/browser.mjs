import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const {chromium}=await import(process.env.VALET_PLAYWRIGHT?pathToFileURL(resolve(process.env.VALET_PLAYWRIGHT)):'playwright-core')
const browser=await chromium.launch()
const dir='.qa/valet/',url='http://127.0.0.1:'+Number(process.env.VALET_PORT||46139)+'/'
await mkdir(dir,{recursive:true})
const errors=[],shots=[],log=[]
async function page(mobile=false){
 const context=await browser.newContext(mobile?{hasTouch:true,isMobile:true,viewport:{width:390,height:700},deviceScaleFactor:3}:{viewport:{width:1280,height:720},permissions:['clipboard-read','clipboard-write']})
 const p=await context.newPage()
 p.setDefaultTimeout(25000)
 p.on('pageerror',err=>errors.push(err.message))
 return p
}
async function snap(p,name){
 const facts=await p.evaluate(()=>{const c=document.querySelector('canvas'),box=c.getBoundingClientRect()
 return [innerWidth,innerHeight,document.body.scrollHeight,box.width,box.height,c.width,c.height,devicePixelRatio]})
 log.push([name,...facts])
 shots.push(writeFile(dir+name+'.png',await p.screenshot()))
}
async function wait(p,id){await p.locator('#'+id+':visible:enabled').waitFor()}
async function press(p,id){await wait(p,id);await p.click('#'+id)}
async function tap(p,x,y){
 const c=await p.locator('canvas').boundingBox()
 const small=c.width<=530,w=small?1040:1200
 await p.touchscreen.tap(c.x+c.width*((small?70:150)+x)/w,
  c.y+c.height*((small?201.595:231.595)+y*.655)/(w*.66))
}
async function offline(){
 const p=await page()
 await p.context().setOffline(true)
 const requests=[]
 p.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())})
 await p.goto(pathToFileURL(resolve(dir+'valet-offline.html')).href)
 assert(await p.isHidden('#create'))
 await p.locator('#robots button').first().click();await p.click('#local')
 await p.keyboard.press('Space');await p.locator('#round').filter({hasText:'◆'}).waitFor()
 await p.keyboard.press('e');await p.keyboard.press('Space')
 await p.locator('#round').filter({hasText:'2/12'}).waitFor()
 await snap(p,'offline');assert.deepEqual(requests,[])
 await p.context().close()
}
async function keys(){
 const p=await page()
 await p.goto(url)
 const key=async(...codes)=>{for(const code of codes)await p.keyboard.press(code)}
 const report=text=>p.locator('#report').filter({hasText:text}).waitFor()
 for(let i=0;i<18&&!(await p.locator('#lesson').evaluate(b=>b===document.activeElement));i++)await key('Tab')
 assert(await p.locator('#lesson').evaluate(b=>b===document.activeElement))
 await key('Enter')
 await wait(p,'retry')
 await key('Space')
 assert(await p.isDisabled('#go'))
 await key('e','Space')
 await report('не докатился')
 await snap(p,'weak')
 await key('r','e','w','w','w')
 assert.equal(await p.innerText('output'),'75%')
 await key('Shift+ArrowUp')
 assert.equal(await p.innerText('output'),'76%')
 await key('Shift+ArrowDown')
 await snap(p,'keyboard')
 await key('Space')
 await report('Центр ваш')
 await key('Enter')
 await p.locator('#round').filter({hasText:'2/2'}).waitFor()
 await key('2','e','w','w','w','w','Space')
 await report('вернулся')
 await snap(p,'too-hard')
 await key('r','2','e','w','w','w','Space')
 await report('Четвёрка ваша')
 await snap(p,'transfer')
 await key('Enter')
 await wait(p,'lesson')
 await p.context().close()
}
async function practice(){
 const p=await page(true)
 await p.goto(url);await p.tap('#lesson');await p.waitForTimeout(300)
 assert(await p.isDisabled('#go'))
 await p.keyboard.press('Space');await p.waitForTimeout(350)
 assert(await p.isDisabled('#go'))
 await tap(p,690,380);await p.tap('#go')
 await p.locator('#report').filter({hasText:'ещё'}).waitFor()
 await p.tap('#retry');await snap(p,'practice')
 await tap(p,450,300)
 const r=await p.locator('#force').boundingBox()
 await p.touchscreen.tap(r.x+8+(r.width-16)*.89,r.y+r.height/2)
 await snap(p,'aim-phone')
 await p.tap('#go');await p.waitForTimeout(420);await snap(p,'bank')
 await p.locator('#report').filter({hasText:'Центр ваш'}).waitFor()
 await snap(p,'tips')
 await p.tap('#skip');await p.tap('#c2');await tap(p,210,220)
 await p.locator('#steps button').nth(2).tap();await p.tap('#go')
 await p.locator('#report').filter({hasText:'Четвёрка ваша'}).waitFor()
 await snap(p,'touch-transfer');await p.tap('#retry');await p.tap('#skip');await p.tap('#lang')
 await p.locator('#seats button').last().tap();await p.locator('#robots button').first().tap()
 await p.tap('#local');await p.setViewportSize({width:740,height:360});await p.waitForTimeout(200)
 await snap(p,'short')
 await tap(p,450,300);await p.tap('#go')
 await p.locator('#round').filter({hasText:'◆'}).waitFor()
 await p.reload();await p.tap('#resume');assert.match(await p.innerText('#round'),/◆/)
 await p.setViewportSize({width:360,height:640});await p.waitForTimeout(200)
 await snap(p,'phone')
 await p.context().close()
}
async function local(){
 const p=await page()
 await p.goto(url);await snap(p,'entry')
 await p.locator('#robots button').first().click();await p.click('#local')
 await p.keyboard.press('2');await p.keyboard.press('ArrowLeft');await p.keyboard.press('ArrowUp')
 assert(await p.locator('#c2').evaluate(b=>b.classList.contains('chosen')))
 await snap(p,'angle');await p.keyboard.press('1');await snap(p,'table')
 await p.keyboard.down('Space');await p.waitForTimeout(290);await snap(p,'rolling')
 await p.waitForTimeout(860);await p.keyboard.down('Space');await p.keyboard.up('Space')
 await p.waitForTimeout(380);assert.match(await p.innerText('#round'),/1\/12.*◆/)
 await snap(p,'occupied')
 await p.click('#home');await p.click('#lesson');await p.click('#skip');await p.click('#resume')
 assert.match(await p.innerText('#round'),/1\/12.*◆/)
 for(let i=1;i<24;i++){
  await wait(p,'go')
  if(i%5===0)await press(p,'pass')
  else{
   await p.keyboard.press(String(1+(i>>1)%2))
   await p.locator('#force').fill(String(i%3?1340:412))
   await p.keyboard.press('Space')
  }
 }
 await wait(p,'again');await snap(p,'result');await p.click('#receipt')
 assert.equal(await p.locator('#content tr').count(),14)
 await snap(p,'ledger');await p.click('#ok');await p.click('#again')
 assert.match(await p.innerText('#round'),/1\/12.*◆/)
 await p.context().close()
}
async function online(){
 const a=await page(),b=await page(),clients=[a,b]
 await a.goto(url);await a.click('#create');await a.click('#copy')
 const link=await a.evaluate(()=>navigator.clipboard.readText())
 assert(link.startsWith(url+'#')&&link===await a.inputValue('#url'))
 await b.goto(link);await b.click('#lang')
 await wait(a,'go')
 assert(await b.isDisabled('#go'))
 await a.keyboard.press('2')
 await b.waitForFunction(()=>document.querySelector('#c2').classList.contains('chosen'))
 await snap(b,'opponent')
 for(let i=0;i<24;i++){
  const index=i%2,p=clients[index]
  await wait(p,'go')
  if(i===3){
   await b.context().setOffline(true);await b.waitForTimeout(800)
   await b.context().setOffline(false);await b.reload()
   await wait(b,'go')
   assert.match(await b.innerText('#round'),/2\/12.*◆/)
   assert.equal(await b.locator('#scores strong').first().innerText(),await a.locator('#scores strong').first().innerText())
  }
  if(i===7||i===15)await press(p,'pass')
  else{
   await p.keyboard.press(i%4<2?'1':'2')
   await p.locator('#force').fill(String([412,1410,690,1300][i%4]))
   await press(p,'go')
  }
  // An enabled control on the same seat must belong to the following revision.
  if(i<23)await p.waitForFunction(([round,symbol])=>{
   const t=document.querySelector('#round').innerText
   return t.includes(round+'/12')&&t.includes(symbol)
  },[Math.floor((i+1)/2)+1,['♥','◆'][(i+1)%2]])
 }
 for(const p of clients)await wait(p,'again')
 const cash=p=>p.locator('#scores strong').allTextContents()
 assert.deepEqual(await cash(a),await cash(b));log.push(['online',await cash(a)])
 await snap(b,'friends')
 await a.click('#again');await b.click('#again');await wait(b,'go')
 assert.deepEqual(await cash(b),['0','0'])
 await b.reload();await wait(b,'go');await b.click('#go');await wait(a,'go')
 await snap(a,'rematch')
 for(const p of clients)await p.context().close()
}
async function bots(){
 const p=await page();await p.goto(url);await p.click('#lang');await p.click('#local')
 for(let i=0;i<12;i++){
  await wait(p,'go')
  await p.keyboard.press(i%2?'2':'1')
  await p.locator('#force').fill(String(i%2?1400:412))
  await p.click('#go')
 }
 await wait(p,'again');await snap(p,'bots');await p.context().close()
}
try{
 for(const fn of [keys,practice,local,online,bots,offline]){
  if(process.argv[2]&&fn.name!==process.argv[2])continue
  console.log('Start',fn.name)
  await fn();console.log('Pass',fn.name)
 }
 assert.deepEqual(errors,[])
}finally{
 console.log(log,errors)
 await browser.close()
 await Promise.all(shots)
 await writeFile(dir+'browser-'+(process.argv[2]||'full')+'.json',JSON.stringify({log,errors}))
}
