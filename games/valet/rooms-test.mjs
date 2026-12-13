import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {valet} from './portal.mjs'
import {actor,aim} from './rules.mjs'
import {lobby} from './local.mjs'
mkdirSync('.qa/valet',{recursive:true})
const path='.qa/valet/room-test.sqlite'
for(const n of [2,3,4]){
 let app=valet(path),api=app.registration.runtime
 const participants=Array.from({length:n},(_,seatIndex)=>{
  const playerId='local-'+seatIndex
  return {participantId:'p'+seatIndex,playerId,displayName:playerId,seatIndex,controller:{kind:'human',playerId}}
 })
 const {rulesVersion,contentVersion,listed}=app.registration
 assert.equal(listed,true)
 const start={startCommandId:randomUUID(),roomId:randomUUID(),rulesVersion,contentVersion,participants,settings:{}}
 const {matchId:id}=await api.createMatch(start)
 assert.equal(id,(await api.createMatch(start)).matchId)
 await assert.rejects(api.viewForPlayer(id,'intruder'))
 const player=i=>participants[i].playerId
 let view=await api.viewForPlayer(id,player(0))
 assert(!JSON.stringify(view).includes('controller'))
 function command(move){return {actionId:randomUUID(),expectedRevision:view.revision,payload:{match:id,move}}}
 await assert.rejects(api.applyAction(id,player(1),command({pass:true})))
 await assert.rejects(api.applyAction(id,player(0),command({pass:true,cash:100})))
 await assert.rejects(api.applyAction(id,player(0),command({id:0,a:0,d:1800})))
 const m=aim(view.state.cars[0],view.state.spots[0])
 await api.applyAction(id,player(0),command({...m,preview:true}))
 const watch=await api.viewForPlayer(id,player(1))
 assert.deepEqual(watch.aim,m);assert.equal(watch.revision,0)
 while(!(await api.status(id)).finished){
  const who=player(actor(view.state)),c=command(view.revision?{pass:true}:m)
  view=await api.applyAction(id,who,c)
  if(view.revision===n){
   assert.equal(view.state.cash[0],Math.min(3,n))
   app.close();app=valet(path);api=app.registration.runtime
   assert.deepEqual(view,await api.viewForPlayer(id,who))
  }
  assert.deepEqual(await api.applyAction(id,who,c),view)
  await assert.rejects(api.applyAction(id,who,{...c,actionId:randomUUID()}))
  await assert.rejects(api.applyAction(id,who,{...c,payload:{match:id,move:{id:0,a:0,d:55}}}))
 }
 assert.equal(view.state.cash[0],Math.min(n,3)+(view.state.rounds-1)*n)
 assert.deepEqual(view.outcome.winnerParticipantIds,['p0'])
 const next=(await api.createMatch({...start,startCommandId:randomUUID(),roundKey:randomUUID()})).matchId
 assert.notEqual(next,id)
 await assert.rejects(api.applyAction(next,player(0),{...command({pass:true}),expectedRevision:0}))
 assert((await api.status(id)).finished)
 app.close()
 console.log('Room and restart passed',n,view.revision)
}
const host=randomUUID(),friend=randomUUID(),room=lobby(':memory:')
const {code}=room({op:'new',n:4,humans:2,secret:host})
const info=room({code,op:'join',secret:friend})
assert.deepEqual(info.view.bots,[false,false,true,true])
assert.throws(()=>room({code,op:'join',secret:randomUUID()}))
assert.equal(room({code,op:'join',secret:friend}).view.you,1)
console.log('Mixed lobby passed')
