import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { CrownsRuntime } from '../src/runtime.ts';
import { HZ, RULES, WIRE, CONTENT, TURN } from '../src/model.ts';

const dir='.qa/walking-crowns';
mkdirSync(dir,{recursive:true});
const db=join(mkdtempSync(dir+'/check-'),'citadel.sqlite');
const request=(room,n=2,bots=false,cycle=false)=>({
  roomId:room,startCommandId:'command-'+room,rulesVersion:RULES,contentVersion:CONTENT,
  settings:{changeValley:cycle},
  participants:Array.from({length:n},(_,i)=>({
    seatIndex:i,participantId:'seat-'+i,playerId:bots&&i?null:'player-'+i,displayName:'Crown '+i,
    controller:bots&&i?{kind:'bot',difficulty:['easy','normal','hard'][i-1],botProfileId:'own',botVersion:'1'}:
      {kind:'human',playerId:'player-'+i},
  })),
});
const fail=code=>err=>err.code===code;
let runtime=new CrownsRuntime(db,false);
const req=request('west');
req.participants[1].seatIndex=3;
const start=await runtime.createMatch(req), id=start.matchId;
assert.equal(runtime.wireVersion,WIRE);
assert.deepEqual(start,await runtime.createMatch(req));
await assert.rejects(runtime.createMatch({...req,startCommandId:'x'}),fail('START_CONFLICT'));
await assert.rejects(runtime.createMatch({...req,settings:{seed:40}}),fail('INVALID_INPUT'));
for(const n of [0,1,5])await assert.rejects(runtime.createMatch(request('bad',n)),fail('INVALID_INPUT'));
await assert.rejects(runtime.createMatch({...req,participants:[req.participants[0],req.participants[0]]}),fail('INVALID_INPUT'));
await assert.rejects(runtime.viewForPlayer(id,'player-2'),fail('FORBIDDEN'));
await assert.rejects(runtime.liveConnect(id,'player-2','mine'),fail('FORBIDDEN'));
await assert.rejects(runtime.applyAction(id,'player-0',{payload:{x:1}}),fail('INVALID_ACTION'));
const sockets=['one','two'],seqs=[0,0];
const socket=(i=0)=>runtime.liveSnapshot(id,'player-'+i,sockets[i]);
const state=async()=> (await socket()).view.valley;
const base=(w,extra)=>({x:0,z:0,turn:0,ready:false,away:false,round:w.round,phase:w.phase,tick:w.tick,...extra});
const send=(i,w,extra={},seq=++seqs[i],epoch=sockets[i])=>runtime.liveInput(id,'player-'+i,{epoch,seq,payload:base(w,extra)});
const joinGame=async()=>{for(const [i,name] of sockets.entries()) {
  const b=await runtime.liveConnect(id,'player-'+i,name);
  assert.equal(b.view.me,i);assert.equal(b.lastAcceptedSeq,-1);
}};
await joinGame();
const first=await state();
assert.equal(first.phase,'start');
const leak=JSON.stringify((await socket()).view);
for(const value of ['"seed"','"rng"','"bag"','"pending"','"serialHouse"','"citizens"','"player-','"epoch"','"pilots"','"controller"'])
  assert(!leak.includes(value),'private '+value);
first.streets[0].score=1234;
assert.equal((await state()).streets[0].score,0);
for(const extra of [{x:NaN},{z:2},{turn:1.6},{turn:-1},{seat:1},{ready:1},{tick:-1},{phase:'unknown'},{x:'0'},{score:500}])
  assert.throws(()=>send(0,first,extra),fail('INVALID_INPUT'));
function reconnectStale(w) {
  assert.throws(()=>send(0,w,{},999,'one'),fail('STALE_EPOCH'));
  runtime.liveDisconnect(id,'player-0','one');
}
const init=(await state()).streets.map(s=>s.row[0].id);
runtime.advanceTicks(4*HZ);
for(let i=0;i<36;i++) {
 const w=await state();
 send(0,w,{z:-1});
 send(1,w);
 runtime.advanceTicks(3);
}
let current=await state();
assert.equal(current.streets[0].row.length,2);
assert.equal(current.streets[0].score,0);
const trailing=current.streets[0].row.at(-1).id;
send(0,current,{turn:1});
send(0,current,{turn:1,x:1});
send(0,current,{turn:17},seqs[0]-1);
runtime.advanceTicks(1);
current=await state();
assert.equal(current.streets[0].row[0].id,trailing);
assert.equal(current.events.filter(e=>e.kind==='flip').length,1);
for(let t=0;t<TURN+10;t+=5) {
 current=await state();send(0,current,{turn:1});send(1,current);
 runtime.advanceTicks(5);
}
current=await state();
assert.equal(current.streets[0].row[0].id,trailing);
assert.equal(current.streets[0].row[1].id,init[0]);
const ack=(await socket()).lastAcceptedSeq;
send(0,current,{turn:2,tick:current.tick-50});
assert.equal((await socket()).lastAcceptedSeq,ack);
send(0,current,{turn:2,round:2});
assert.equal((await socket()).lastAcceptedSeq,ack);
runtime.advanceTicks(1);assert.equal((await state()).streets[0].row[0].id,trailing);
sockets[0]='new';
assert.equal((await runtime.liveConnect(id,'player-0','new')).lastAcceptedSeq,-1);
reconnectStale(current);
current=await state();
send(0,current,{z:1});
runtime.advanceTicks(15);
assert.deepEqual((await state()).streets[0].velocity,{x:0,z:0});
assert.equal((await socket()).view.visitors[0].relief,false);
runtime.advanceTicks(HZ*2);
assert((await socket()).view.visitors.every(v=>v.relief));
const before=(await state()).streets[0].row;
runtime.liveDisconnect(id,'player-0','new');
sockets[0]='resume';
const recovery=await runtime.liveConnect(id,'player-0','resume');
assert.deepEqual(recovery.view.valley.streets[0].row,before);
send(0,recovery.view.valley,{away:true});
assert((await socket()).view.visitors[0].relief);
send(0,recovery.view.valley);
assert(!(await socket()).view.visitors[0].relief);
runtime.advanceTicks(HZ*172);
const saved=await state();
assert(saved.bridges.some(b=>b.opens>0));
runtime.close();
runtime=new CrownsRuntime(db,false);
await joinGame();
assert.equal(JSON.stringify(await state()),JSON.stringify(saved));
assert.deepEqual((await state()).bridges,saved.bridges);
const four=request('garden',4,true,true);
const full=await runtime.createMatch(four);
const live=await runtime.liveConnect(full.matchId,'player-0','first');
assert.deepEqual(live.view.visitors.map(v=>v.bot),[false,true,true,true]);
await assert.rejects(runtime.liveConnect(full.matchId,'player-1','bot'),fail('FORBIDDEN'));
const begin=Date.now();
// Real voters opt in on the first tick of each intermission. Permanent
// bot slots are automatically ready. Check both complete SQLite matches.
const matches=[{key:id,people:2,epochs:sockets},{key:full.matchId,people:1,epochs:['first']}];
let votes=0;
for(;;){
 let ticks=Infinity;
 for(const {key,people,epochs} of matches){
   const {valley:w}=await runtime.viewForPlayer(key,'player-0');
   if(w.phase==='result')continue;
   if(w.phase==='rest'){
     for(let i=0;i<people;i++){
       runtime.liveInput(key,'player-'+i,{epoch:epochs[i],seq:++seqs[i],payload:base(w,{ready:true})});
       votes++;
     }
     ticks=1;
   }else ticks=Math.min(ticks,w.until-w.tick);
 }
 if(!Number.isFinite(ticks))break;
 assert(ticks>0&&votes<=12);
 runtime.advanceTicks(ticks);
}
assert.equal(votes,12);
for(const [match,w] of [[id,first],[full.matchId,live.view.valley]]){
 const outcome=await runtime.status(match);
 assert(outcome.finished);
 assert(outcome.outcome.scores.every(n=>n>0));
 const end=(await runtime.viewForPlayer(match,'player-0')).valley;
 assert.equal(end.phase,'result');assert.equal(end.tick,42604);
 if(match===id) {
   assert.equal(outcome.outcome.scores[3],end.streets[1].score);
   assert.equal(outcome.outcome.scores[1],undefined);
   assert(outcome.outcome.winners.every(i=>i===0||i===3));
 }
 assert(end.streets.every(s=>s.row.length===1));
 assert.equal(end.streets.reduce((a,s)=>a+s.lost-s.taken,0),0);
 console.log('Finished',end.streets.length,end.tick,'ticks, scores',outcome.outcome.scores,'bridges',end.bridges.filter(b=>b.opens>0).length);
 const next=await runtime.createMatch({...match===id?req:four,startCommandId:'again-'+match});
 assert.notEqual(match,next.matchId);
 const fresh=(await runtime.viewForPlayer(next.matchId,'player-0')).valley;
 if(match===id) {assert.deepEqual(fresh.free,w.free);assert.equal(fresh.layout,w.layout);}
 else assert.equal(fresh.layout,(w.layout+1)%3);
 assert.deepEqual(await runtime.status(match),outcome);
}
console.log('Simulated interval ms',Date.now()-begin);
const canceled=request('canceled');
await runtime.stopRoom(canceled.roomId,canceled.startCommandId,null);
await assert.rejects(runtime.createMatch(canceled),fail('START_CONFLICT'));
const transient=request('temporary');
const temp=await runtime.createMatch(transient);
await runtime.stopRoom('elsewhere',transient.startCommandId,null);
assert.equal((await runtime.status(temp.matchId)).finished,false);
await runtime.stopRoom(transient.roomId,transient.startCommandId,temp.matchId);
await assert.rejects(runtime.liveConnect(temp.matchId,'player-0','old'),fail('MATCH_NOT_FOUND'));
runtime.close();
runtime=new CrownsRuntime(db,false);
await assert.rejects(runtime.createMatch(transient),fail('START_CONFLICT'));
assert((await runtime.status(id)).finished);
runtime.close();
console.log('Roster, views, validation, phase, flood, repeated turn, epoch, idle, restart, relief, shared clock, replay and durable close passed.');
