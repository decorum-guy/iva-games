// Deliver a command after the server's timer was unable to run. The two
// schedules must agree down to every house even if the socket callback wins
// the race against the timer callback. No sleep and no clock outside this test.
import assert from 'node:assert/strict';
import { CrownsRuntime } from '../src/runtime.ts';
import { HZ, RULES, CONTENT } from '../src/model.ts';
import { STALE } from '../src/wire.ts';

const rawNow=Object.getOwnPropertyDescriptor(performance,'now');
const rawInterval=globalThis.setInterval;
let time=0,timer;
Object.defineProperty(performance,'now',{configurable:true,value:()=>time});
globalThis.setInterval=fn=>{timer=fn;return {unref(){}};};
const server=new CrownsRuntime(':memory:');
globalThis.setInterval=rawInterval;
try {
  const request={roomId:'cadence',startCommandId:'cadence',rulesVersion:RULES,contentVersion:CONTENT,
    participants:[0,1].map(i=>({seatIndex:i,participantId:'seat'+i,playerId:'user'+i,displayName:'Test '+i,
      controller:{kind:'human',playerId:'user'+i}}))};
  const {matchId:id}=await server.createMatch(request);
  const connect=i=>server.liveConnect(id,'user'+i,'epoch'+i);
  const view=async()=> (await server.liveSnapshot(id,'user0','epoch0')).view.valley;
  const seq=[0,0];
  const send=(i,w,x,z,turn=0)=>server.liveInput(id,'user'+i,{epoch:'epoch'+i,seq:++seq[i],
    payload:{tick:w.tick,round:w.round,phase:w.phase,ready:false,away:false,turn,x,z}});
  const pulse=tick=>{time=tick*1000/HZ+.001;timer();};
  pulse(60);pulse(120);
  await connect(0);await connect(1);
  let frame=await view();
  assert.equal(frame.tick,120);
  const origin=frame.streets.map(s=>s.row[0].x);
  send(0,frame, 1,0);send(1,frame,-1,0);
  // A socket processes a stop just before the overdue timer wakes.
  // The right-hand runner has no such stop. Its old steering expires.
  time=138*1000/HZ+.001;
  send(0,frame,0,0);
  timer();
  frame=await view();
  assert.equal(frame.tick,138);
  const distance=frame.streets.map((s,i)=>Math.abs(s.row[0].x-origin[i]));
  console.log('After a 600 ms stall, metres covered',distance);
  assert(distance[1]>1&&distance[1]<STALE*4.8/HZ+.01);
  assert.equal(distance[0],distance[1],'a late stop rewrote the steps taken before it arrived');
  // Next, neither runner was moving. A new direction must not cover ground
  // before the command arrived, even when both seats change in one turn.
  time=156*1000/HZ+.001;
  send(0,frame,0,-1);
  timer();send(1,frame,0,-1);
  const still=await view();
  assert.equal(still.tick,156);
  assert.deepEqual(still.streets.map(s=>s.row[0]),frame.streets.map(s=>s.row[0]));
  pulse(162);frame=await view();
  assert.equal(frame.streets[0].row[0].z,frame.streets[1].row[0].z);
  assert(frame.streets[0].row[0].z<still.streets[0].row[0].z);
  // Keep the same wall clock through a pick-up and delay a Space press.
  // The pending edge belongs to the next tick, never to the missing ones.
  for(let tick=162;tick<282;tick+=3){
    for(let i=0;i<2;i++)send(i,frame,tick<174?i?1:-1:0,-1);
    pulse(tick+3);
    frame=await view();
  }
  assert(frame.streets.every(s=>s.row.length===2));
  for(let i=0;i<2;i++)send(i,frame,0,0);
  pulse(288);
  frame=await view();
  const ids=frame.streets[0].row.map(h=>h.id);
  time=306*1000/HZ+.001;
  send(0,frame,0,0,1);
  timer();
  frame=await view();
  assert.equal(frame.tick,306);
  assert.deepEqual(frame.streets[0].row.map(h=>h.id),ids);
  pulse(307);
  frame=await view();
  assert.deepEqual(frame.streets[0].row.map(h=>h.id),ids.slice().reverse());
  send(0,frame,0,0,1);
  pulse(310);
  assert.deepEqual((await view()).events.filter(e=>e.kind==='flip').map(e=>e.tick),[307]);
  console.log('The delayed turn occurred once on tick 307.');

  // A rejoin racing an 11.8s timer stall must not claim any of the
  // substitute's elapsed ticks. The first snapshot belongs to the new
  // driver, after both seats were under automatic control.
  time=664*1000/HZ+.001;
  const back=await server.liveConnect(id,'user1','rejoin');
  assert.equal(back.tick,664,'return from a long stall started in the past');
  assert.equal(back.view.visitors[0].relief,true);
  assert.equal(back.view.visitors[1].relief,false);
  const position=back.view.valley.streets[1].row[0];
  server.liveDisconnect(id,'user1','epoch1');
  pulse(670);
  assert.equal((await server.liveSnapshot(id,'user1','rejoin')).view.visitors[1].relief,false);
  frame=await view();
  assert(Math.hypot(position.x-frame.streets[1].row[0].x,position.z-frame.streets[1].row[0].z)<.5);
  console.log('After 11.8 s the returning driver resumed on tick 664 with neutral steering.');

  // A real disconnect at a festival bell left both participant seats
  // on relief. Both the absent and silent seat must retain their vote.
  server.liveDisconnect(id,'user1','rejoin');
  server.advanceTicks(frame.until-670);
  const rest=await view();
  assert.equal(rest.phase,'rest');
  assert.equal(rest.until-rest.tick,25*HZ);
  server.advanceTicks(51);
  const idle=await view();
  assert.equal(idle.phase,'rest','substitute voted during a connection gap');
  assert(idle.streets.every(s=>!s.ready));
  server.liveInput(id,'user0',{epoch:'epoch0',seq:++seq[0],payload:{
    tick:idle.tick,round:idle.round,phase:'rest',ready:true,away:false,x:0,z:0,turn:1}});
  server.advanceTicks(idle.until-idle.tick-1);
  const last=await view();
  assert.equal(last.phase,'rest');
  assert.deepEqual(last.streets.map(s=>s.ready),[true,false]);
  server.advanceTicks(1);
  assert.equal((await view()).phase,'start');
  console.log('One vote and one substitute kept all 750 ticks of the break.');
} finally {
  server.close();
  if(rawNow)Object.defineProperty(performance,'now',rawNow);
  else delete performance.now;
}
