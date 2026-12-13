import {createServer} from 'node:http'
import {once} from 'node:events'
import {valetPreview} from './dev.ts'
import {valet} from './portal.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.VALET_PLAYWRIGHT?pathToFileURL(resolve(process.env.VALET_PLAYWRIGHT)):'playwright-core')
const browser=await chromium.launch()
const app=valet(':memory:'),{runtime,rulesVersion,contentVersion}=app.registration
const {matchId}=await runtime.createMatch({startCommandId:'bridge01',roomId:'bridge',rulesVersion,contentVersion,settings:{},
 participants:['mira','alex'].map((playerId,seatIndex)=>({participantId:'p'+seatIndex,playerId,displayName:playerId,seatIndex,controller:{kind:'human',playerId}}))})
let handler
valetPreview().configureServer({middlewares:{use(path,fn){assert.equal(path,'/__valet');handler=fn}}})
const server=createServer((req,res)=>{
 if(req.url==='/')return res.end('<!doctype html><iframe width="1240" height="730"></iframe>')
 if(!req.url.startsWith('/__valet/'))return res.writeHead(404).end()
 req.url=req.url.slice(8)
 handler(req,res)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try{
 const clients=[]
 for(const user of ['mira','alex']){
  const page=await browser.newPage()
  await page.exposeFunction('exchange',command=>command?
   runtime.applyAction(matchId,user,{...command,payload:{match:matchId,move:command.payload}}):runtime.viewForPlayer(matchId,user))
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.evaluate(()=>{
   const frame=document.querySelector('iframe')
   frame.valetPortal={call:window.exchange,lang:'en',exit:()=>{}}
   frame.src='/__valet/index.html'
  })
  const frame=page.frameLocator('iframe')
  await frame.locator('#round').filter({hasText:'Round 1/12'}).waitFor({timeout:15000})
  clients.push(frame)
 }
 await clients[0].locator('#go').click()
 await clients[1].locator('#pass').click()
 for(const f of clients){
  await f.locator('#round').filter({hasText:'Round 2/12'}).waitFor()
  assert.deepEqual(await f.locator('#scores strong').allTextContents(),['2','0'])
 }
 console.log('Development middleware + iframe + room runtime passed')
}finally{await browser.close();server.close();app.close()}
