// Fork real moving streets, with no placement or edit of the game state.
// Use the original policies for all other seats. Only the test driver
// chooses between a chase and a visible free house, then heads home.
// Search decisions on the way to a bridge in a continuous full match.
// These conditional comparisons are not win probabilities. We require
// both options to reach the gate with the chosen third house and no
// further capture or loss that could mask the original decision.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { drive, mind } from '../src/bot.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { HZ, price } from '../src/model.ts';
import { direction } from '../src/procession.ts';
import { dist } from '../src/geometry.ts';
import { bridgeAt, open, nearest, routesFrom } from '../src/valley.ts';

const dir='.qa/walking-crowns';
mkdirSync(dir,{recursive:true});
const tag=process.argv[2]??'crossroads';
assert(/^[a-zA-Z0-9_-]+$/.test(tag));
const first=Number(process.argv[3]??1227);
const count=Number(process.argv[4]??1);
const size=Number(process.argv[5]??4);
assert(Number.isSafeInteger(first)&&first>=0&&Number.isSafeInteger(count)&&count>0);
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const cards=xs=>xs.map(h=>[h.id,h.family]);
const controls=(w,brains)=>brains.map((brain,i)=>drive(w,i,brain));
const money=w=>w.streets.map(s=>s.score);

function trial(base,seat,loose) {
  const {w,brains}=structuredClone(base);
  const s=w.streets[seat],start=w.tick;
  const inputs=[];
  let got,steer=0,u;
  let id=loose?.id;
  if(!loose)brains[seat]=mind(seat,'hunt');
  // Give the hunter at most 4 s to catch a real moving tail on a deck.
  // For pickup and return drive at six steering updates per second.
  while (w.phase==='run'&&w.tick-start<20*HZ) {
    if(!got&&!loose&&w.tick-start>=4*HZ)return;
    const input=controls(w,brains);
    if(!got&&!loose&&brains[seat].mode!=='cut')return;
    if(got||loose) {
      const p=s.row[0];
      if(w.tick>=steer) {
        steer=w.tick+5;
        if(!got) {
          const target=w.free.find(h=>h.id===id);
          if(!target)return;
          u=direction(p,routesFrom(w,p)(target).via);
        } else u=direction(p,nearest(w,p).via);
      }
      input[seat]=u;
    }
    const serial=w.serial;
    inputs.push(input);
    step(w,input);
    if(w.serial===serial)continue;
    for(const e of w.events) {
      if(e.serial<=serial)continue;
      if(e.kind==='cut'&&e.opponent===seat)return;
      if(e.seat!==seat)continue;
      if(e.kind==='flip')return;
      if(e.kind==='take'||e.kind==='cut') {
        if(got||e.kind!==(loose?'take':'cut')||s.row.length!==4)return;
        if(loose?e.house.id!==id:!bridgeAt(w,e.at))return;
        if(!loose&&e.tick-start<15)return;
        id=e.house.id;got=e;steer=0;
      }
      if(e.kind==='deliver') {
        if(!got||e.sold.length!==3||!e.sold.some(h=>h.id===id))return;
        if(price([e.king,...e.sold],true)>e.value)return;
        assert.equal(e.value,s.score-base.w.streets[seat].score);
        return {id,family:got.house.family,obtained:got.tick,at:got.at??got.house,
          opponent:got.opponent,gate:e.gate,paid:e.tick,
          value:e.value,kept:e.king.id,sold:cards(e.sold),after:w.streets.map(s=>s.score),inputs};
      }
    }
  }
}

function replay(base,leg,seat) {
  const w=structuredClone(base.w);
  for(const frame of leg.inputs)step(w,frame);
  assert(valid(w));
  assert.deepEqual(w.streets.map(s=>s.score),leg.after);
  assert.equal(w.tick,leg.paid);
  const ticket=w.events.find(e=>e.tick===leg.paid&&e.seat===seat&&e.kind==='deliver');
  assert.equal(ticket.value,leg.value);
  assert.equal(ticket.king.id,leg.kept);
  assert.deepEqual(cards(ticket.sold),leg.sold);
}
// Give both routes the same time. Immediately after banking, the same
// collection-and-defense policy takes over the tested seat. The other
// seats retain their own memory and respond to the diverging simulation.
function compare(base,leg,seat,until) {
  const {w,brains}=structuredClone(base);
  const extra=[];
  for(const frame of leg.inputs){
    const peers=controls(w,brains);
    for(let i=0;i<peers.length;i++)if(i!==seat)assert.deepEqual(peers[i],frame[i]);
    step(w,frame);
  }
  assert.deepEqual(money(w),leg.after);
  brains[seat]=mind(seat);
  const advance=()=>{
    const input=controls(w,brains);
    step(w,input);
    extra.push(input);
  };
  while(w.tick<until)advance();
  const balance=money(w);
  const at=w.tick;
  while(w.tick<at+5*HZ&&w.phase==='run')advance();
  leg.common={tick:at,balance,after5s:money(w),end:w.tick};
  leg.extra=extra;
  const check=structuredClone(base.w);
  for(const input of [...leg.inputs,...leg.extra])step(check,input);
  assert(valid(check));
  assert.deepEqual(check,w);
}

const rows=[];
for(let seed=first;seed<first+count;seed++) {
  const w=createWorld(size,seed),brains=w.streets.map((_,i)=>mind(i));
  const offers=[],held=new Set();
  let eligible=0,chases=0;
  let previous,lead={world:structuredClone(w),inputs:[]};
  while(w.phase!=='result') {
    if(w.tick>0&&w.tick%(3*HZ)===0) {
      previous=lead;lead={world:structuredClone(w),inputs:[]};
    }
    const input=controls(w,brains);
    lead.inputs.push(input);
    previous?.inputs.push(input);
    step(w,input);
    if(w.phase!=='run'||w.tick%15!==0)continue;
    for(const [seat,src] of w.streets.entries()) {
      if(src.row.length!==3||src.row[1].family===src.row[2].family)continue;
      if(!w.bridges.some(b=>open(w,b)&&dist(b,src.row[0])<13))continue;
      if(!w.streets.some((o,j)=>seat!==j&&o.row.length>1&&o.safeUntil<w.tick+3*HZ&&
        dist(o.row.at(-1),src.row[0])<13&&!held.has(o.row.at(-1).id)))continue;
      eligible++;
      const base={w,brains};
      const chase=trial(base,seat,null);
      if(!chase||held.has(chase.id))continue;
      const deck=bridgeAt(w,chase.at),other=w.streets[chase.opponent];
      if(!deck||other.row.at(-1).id!==chase.id)continue;
      chases++;
      const path=routesFrom(w,src.row[0]);
      const nearby=w.free.filter(h=>!h.boat&&path(h).distance<=22)
        .sort((a,b)=>path(a).distance-path(b).distance);
      const targets=nearby.filter(h=>price([...src.row,h])!==chase.value);
      let field;
      for(const h of targets){
        field=trial(base,seat,h);
        if(field)break;
      }
      if(!field||field.value===chase.value)continue;
      replay(base,chase,seat);replay(base,field,seat);
      const until=Math.max(chase.paid,field.paid);
      for(const leg of [chase,field])compare(base,leg,seat,until);
      held.add(chase.id);
      const info={seed,layout:w.layout,seat,rival:chase.opponent,bridge:deck.index,
        builder:deck.authors.map(a=>[a.seat,cards(a.houses)]),founded:deck.started,open:deck.opens,
        round:w.round,from:w.tick,key:hash(base),street:cards(src.row),
        before:money(w),turnReady:src.turnAt<=w.tick,
        nearby:nearby.map(h=>[h.id,h.family,+path(h).distance.toFixed(2)]),
        advantage:chase.value>field.value?'cut':'field',chase,field};
      const name=tag+'-'+seed+'-'+w.tick+'-'+seat;
      // Verify the exact data passed to an independent viewer, including
      // the approach over the previous three seconds and JSON roundtrip.
      const record=JSON.stringify({lead:previous??lead,base,info});
      const copy=JSON.parse(record);
      const entry=copy.lead.world;
      for(const input of copy.lead.inputs)step(entry,input);
      assert.equal(hash(entry),hash(base.w));
      for(const leg of [copy.info.chase,copy.info.field])replay(copy.base,leg,seat);
      writeFileSync(dir+'/'+name+'.json.gz',gzipSync(record));
      const omit=o=>{const out={...o};delete out.inputs;delete out.extra;return out;};
      offers.push({...info,name,chase:omit(chase),field:omit(field)});
    }
  }
  const both=new Set(offers.map(o=>o.advantage)).size===2;
  console.log(seed,'near',eligible,'chases',chases,'pairs',offers.map(o=>[o.bridge,o.seat,o.from,o.advantage]),'both',both);
  rows.push({seed,size,eligible,chases,both,offers});
  writeFileSync(dir+'/'+tag+'.json',JSON.stringify(rows,null,2));
}
