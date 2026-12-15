// Hold a direction across a silent but still open transport. Use an
// in-memory endpoint so elapsed time and arrival order are reproducible.
import assert from 'node:assert/strict';
import { Live } from '../src/live.ts';
import { Pose } from '../src/pose.ts';
import { step } from '../src/rules.ts';
import { east, field, line } from './scenes.ts';
import { CONTENT, GAME, RULES, WIRE } from '../src/model.ts';
let clock=0,pulse;
const sockets=[];
class Channel {
  readyState=1;
  bufferedAmount=0;
  sent=[];
  constructor(){sockets.push(this);}
  send(raw){this.sent.push(JSON.parse(raw));}
  close(){this.readyState=3;}
  frame(tick,relief=false,valley={tick,phase:'run',round:1,streets:[{turnAt:0,row:[]}]}){
    this.onmessage({data:JSON.stringify({type:'snapshot',protocol:'iva-live@1',wireVersion:WIRE,gameId:GAME,
      roomId:'local',matchId:'m',rulesVersion:RULES,contentVersion:CONTENT,epoch:'e',tick,
      lastAcceptedSeq:this.sent.at(-1)?.seq??-1,view:{me:0,visitors:[{relief}],valley}})});
  }
}
const restore=[];
function replace(target,key,value){
  const was=Object.getOwnPropertyDescriptor(target,key);
  restore.unshift(()=>{if(was)Object.defineProperty(target,key,was);else delete target[key];});
  Object.defineProperty(target,key,{value,configurable:true});
}
replace(performance,'now',()=>clock);
replace(globalThis,'location',new URL('http://127.0.0.1/'));
replace(globalThis,'window',{setInterval(fn){pulse=fn;},setTimeout(){}});
replace(globalThis,'WebSocket',Channel);
const room={roomId:'local',matchId:'m',finished:false};
const wake=ms=>{clock+=ms;pulse();};
const moving={x:1,z:0};
try{
  const log=[];
  const live=new Live(room,()=>log.push(live.link));
  const channel=sockets.at(-1);
  channel.frame(120);
  live.set(moving);
  wake(480);
  assert.equal(live.link,'playing');
  assert.equal(channel.sent.at(-1).payload.x,1);
  wake(1600);
  assert.equal(live.link,'signal','stale steering persisted past the relief deadline');
  const sent=channel.sent.length;
  live.set({...moving,flip:true});
  wake(1610);
  assert.equal(channel.sent.length,sent);
  assert.equal(channel.readyState,1);
  channel.frame(231);
  assert.equal(live.link,'playing');
  assert.equal(channel.sent.at(-1).payload.x,0);
  assert.equal(channel.sent.at(-1).payload.turn,0);
  assert.deepEqual(log,['playing','signal','playing']);
  live.set(moving);
  assert.equal(channel.sent.at(-1).payload.x,1);
  // A rendering pause can postpone the interval callback until after
  // the first frame from the resumed server.
  clock+=2250;
  channel.frame(299);
  assert.equal(channel.sent.at(-1).payload.x,0);
  assert.equal(log.filter(t=>t==='signal').length,2);
  live.set(moving);
  // With a dead uplink the server may have sent relief status even while
  // incoming frames kept arriving.
  clock+=65;channel.frame(301,true);
  assert.equal(channel.sent.at(-1).payload.x,0);
  assert.equal(log.filter(t=>t==='signal').length,3);
  assert.equal(live.link,'signal','server is still driving the street');
  const probes=channel.sent.length;
  live.set({...moving,flip:true,ready:true});
  for(let i=0;i<5;i++){wake(67);channel.frame(303+i*2,true);}
  assert(channel.sent.length>probes,'a quiet client still has to reclaim its seat');
  for(const {payload} of channel.sent.slice(probes)){
    assert.equal(payload.x,0);assert.equal(payload.turn,0);assert(!payload.ready);
  }
  assert.equal(live.link,'signal');
  channel.frame(313);
  assert.equal(live.link,'playing');
  assert.equal(channel.sent.at(-1).payload.x,0);
  assert.equal(channel.sent.at(-1).payload.turn,0);
  live.set(moving);
  assert.equal(channel.sent.at(-1).payload.x,1);
  wake(6100);
  assert.equal(channel.readyState,3);
  assert.equal(live.link,'signal');
  live.close();

  const pending=new Live(room,()=>{});
  const old=sockets.at(-1);
  old.frame(500);
  pending.set({...moving,flip:true});
  assert.equal(old.sent.at(-1).payload.turn,1);
  wake(2350);
  assert.equal(old.readyState,3,'never resend an unacknowledged edge on a stale epoch');
  assert(!pending.predictingTurn);
  old.frame(572);
  assert.equal(pending.latest.valley.tick,500);
  pending.close();
  // A real portal receipt acknowledged the input at 248. At that time the
  // next simulation tick (249) had not applied the transfer yet. Do not
  // paint the old king again, or restart the flight on the next snapshot.
  const w=field();
  const street=line(w,0,-12,9,east,[0,2,1,2]);
  const ids=street.row.map(h=>h.id);
  const local=new Live(room,()=>{}),feed=sockets.at(-1),pose=new Pose();
  const receive=()=>feed.frame(w.tick,false,w);
  const draw=age=>{
    const real=local.latest.valley;
    const before=JSON.stringify(real);
    const frame=pose.show(real,0,{x:0,z:0,flip:local.predictingTurn},age,true,1/60);
    assert.equal(JSON.stringify(real),before,'predicted a change in the actual game');
    const event=frame.events.findLast(e=>e.kind==='flip');
    return [frame.streets[0].row[0].id,event?w.tick+age-event.tick:-1];
  };
  receive();
  assert.equal(draw(.23)[0],ids[0]);
  local.set({x:0,z:0,flip:true});
  const track=[draw(.41),draw(.91),draw(1.41),draw(1.91)];
  step(w,[]);step(w,[]);receive();
  assert(local.predictingTurn,'a transport receipt alone put the old king back in front');
  track.push(draw(.12),draw(.62),draw(1.13),draw(1.63));
  step(w,[{x:0,z:0,flip:true}]);step(w,[]);receive();
  assert(!local.predictingTurn);
  for(let i=0;i<18;i++){
    if(i>0&&i%4===0){step(w,[]);step(w,[]);receive();}
    track.push(draw((i%4)*.5));
  }
  assert.deepEqual(street.row.map(h=>h.id),ids.slice().reverse());
  for(const [i,[king,age]] of track.entries()){
    assert.equal(king,ids.at(-1));
    assert(age>=0&&(!i||age>=track[i-1][1]),'flight went backwards '+JSON.stringify(track));
  }
  assert(Math.abs(track[21][1]-10.5)<.2,'the local arc should last 0.35 seconds');
  assert.equal(street.score,0);
  // A press that could not be previewed must not grow into a phantom
  // turn when a later snapshot happens to make the crown available.
  while(w.tick<street.turnAt-4)step(w,[]);
  receive();
  local.set({x:0,z:0,flip:true});
  assert(!local.predictingTurn,'do not predict a transfer on an empty charge');
  step(w,[{x:0,z:0,flip:true}]);
  step(w,[]);step(w,[]);receive();
  assert.equal(w.tick,street.turnAt-1);
  assert.equal(draw(.26)[0],ids.at(-1),'the expired input turned the king at recharge');
  step(w,[]);receive();
  assert.equal(draw(.12)[0],ids.at(-1));
  assert(!local.predictingTurn);

  // The head is ready, but the next authoritative step rejects the
  // command. Drop the local prediction, including its event.
  local.set({x:0,z:0,flip:true});
  assert(local.predictingTurn);
  assert.equal(draw(.26)[0],ids[0]);
  receive();
  assert.equal(draw(.44)[0],ids[0]);
  step(w,[]);receive();
  assert(!local.predictingTurn);
  assert.equal(draw(.12)[0],ids.at(-1));
  assert.equal(street.score,0);
  local.close();
  console.log('Interruption, takeover, fresh steering and uninterrupted acknowledgement of a crown transfer passed.');
}finally{
  for(const reset of restore)reset();
}
