import assert from 'node:assert/strict';
import { HZ } from '../src/model.ts';
import { dist } from '../src/geometry.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { direction } from '../src/procession.ts';
import { market } from '../src/market.ts';
import { routesFrom } from '../src/valley.ts';
import { autopilot, pilot } from '../src/pilot.ts';
import { canSteer, firstRoad } from '../scripts/opening.mjs';

for(const layout of [0,1,2])for(const n of [2,3,4]){
  const w=createWorld(n,1214,layout);
  w.round=4;
  market(w);
  const first=w.next.map(h=>({...h})),second=[];
  for(let i=0;i<174*HZ;i++) {
    step(w,[]);
    if(i===159*HZ-1)second.push(...w.next);
  }
  assert.equal(first.length,6);
  assert.equal(second.length,6);
  for(const h of [...first,...second]){
    const actual=w.free.find(s=>s.id===h.id);
    assert(actual&&actual.family===h.family&&dist(actual,h)===0);
  }
  const doubles=w.free.filter((a,i)=>w.free.slice(i+1).some(b=>dist(a,b)<3.35));
  assert.equal(doubles.length,0,'unclaimed houses must not stack when the second night market opens');
  assert(valid(w));
}
for(const layout of [0,1,2])for(const n of [2,3,4])for(let seed=0;seed<12;seed++){
  const w=createWorld(n,seed,layout);
  w.round=5;
  market(w);
  const northern=w.free.filter(h=>h.z===-8);
  assert.equal(northern.length,2);
  assert.notEqual(northern[0].family,northern[1].family);
  for(const family of [0,1,2]){
    const group=w.free.filter(h=>h.family===family);
    assert.equal(group.length,n+1);
    const lengths=w.streets.map(s=>Math.min(...group.map(h=>routesFrom(w,s.row[0])(h).distance)));
    assert(Math.max(...lengths)-Math.min(...lengths)<.16);
  }
  assert(valid(w));
}
// A distance-only check misses a loaded starting lane. Race the actual
// king against the clock with wind, paving and full pickup geometry.
for (const layout of [0,1,2]) for (const n of [2,3,4]) for (let round=1;round<=5;round++) {
  const opening=createWorld(n,7,layout);
  opening.round=round;
  market(opening);
  for (let i=0;i<4*HZ;i++) step(opening,[]);
  for (const family of [0,1,2]) {
    const ticks=opening.streets.map((_,seat)=>{
      const w=structuredClone(opening),s=w.streets[seat],path=routesFrom(w,s.row[0]);
      const h=w.free.filter(h=>h.family===family).sort((a,b)=>path(a).distance-path(b).distance)[0];
      const input=[];
      for (let i=0;i<4*HZ&&s.row.length===1;i++) {
        input[seat]=direction(s.row[0],routesFrom(w,s.row[0])(h).via);
        step(w,input);
      }
      assert.equal(s.row[1]?.id,h.id);
      return w.tick-opening.tick;
    });
    assert(Math.max(...ticks)-Math.min(...ticks)<=1,JSON.stringify({layout,n,round,family,ticks}));
  }
}
// The browser invitation check starts the guest slightly after the host.
// Use the actual pair of bot levels from that check on all four roads.
for (const n of [2,4]) for(let seed=0;seed<36;seed++) {
  const w=createWorld(n,seed);
  const bots=[pilot(2,'normal'),pilot(3,'hard')];
  while(w.phase==='start')step(w,[]);
  const pair=[firstRoad(w,0),firstRoad(w,1)];
  const together=()=>w.streets.slice(0,2).every(s=>s.row.length>1);
  for(let i=0;i<5*HZ&&!together();i++){
    const commands=pair.map((c,index)=>i>=14+index*2?c:{x:0,z:0});
    if(n===4)commands.push(...bots.map((b,j)=>autopilot(w,j+2,b)));
    step(w,commands);
  }
  assert(together(),JSON.stringify({seed,n,pair}));
}
console.log('Two waves, 108 opposite streams, 405 timed first pickups and 72 invitation starts passed.');

// At one real four-seat opening both views reported 'run' at 125 but
// the browsers only regained their seats at 133. Cover may also have
// left the original lane by then. Exercise both banks and the ford.
assert(!canSteer(undefined));
for(const n of [2,4])for(let seed=0;seed<36;seed++){
  const w=createWorld(n,seed);
  const pilots=w.streets.map((_,i)=>pilot(i,i===3?'hard':'normal'));
  const runBots=()=>step(w,pilots.map((bot,i)=>autopilot(w,i,bot)));
  const views=[0,1].map(me=>({me,valley:w,visitors:w.streets.map((_,i)=>({
    connected:i<2,bot:i>=2,relief:false,
  }))}));
  assert(views.every(v=>!canSteer(v)));
  while(w.tick<125)runBots();
  for(const view of views){
    const mine=view.visitors[view.me];
    mine.connected=false;
    assert(!canSteer(view));
    mine.relief=true;
    assert(!canSteer(view));
  }
  while(w.tick<133)runBots();
  for(const view of views){
    const mine=view.visitors[view.me];
    mine.connected=true;
    assert(!canSteer(view));
    mine.relief=false;
    assert(canSteer(view));
  }
  const pair=views.map(v=>firstRoad(w,v.me));
  for(let i=0;i<5*HZ&&w.streets.slice(0,2).some(s=>s.row.length===1);i++){
    step(w,pilots.map((bot,j)=>j>1?autopilot(w,j,bot):i<j*2?{x:0,z:0}:pair[j]));
  }
  for(let i=0;i<2;i++)assert.equal(w.streets[i].row.length,2,JSON.stringify({seed,n,i,pair}));
}
console.log('72 invitation starts after temporary cover passed.');

// Two tails need not be available on a single snapshot. On an inner road
// the fourth seat can cross the first ribbon before the guest picks up.
// Acting on the owner's earlier snapshot changes *which* house is lost.
for(const defend of [false,true]){
  const w=createWorld(4,33);
  const bots=w.streets.map((_,i)=>pilot(i,i===3?'hard':'normal'));
  const idle={x:0,z:0};
  for(let t=1;t<=210;t++){
    step(w,bots.map((bot,i)=>i===1&&t===210?idle:autopilot(w,i,bot)));
  }
  const host=firstRoad(w,0),guest=firstRoad(w,1);
  for(let t=211;t<=281;t++){
    const steer=t<214?idle:defend&&t>=229?{...idle,flip:t===229}:host;
    step(w,[steer,t<255?idle:guest,autopilot(w,2,bots[2]),autopilot(w,3,bots[3])]);
  }
  const pickups=w.events.filter(e=>e.kind==='take'&&e.seat<2);
  assert.deepEqual(pickups.map(e=>[e.tick,e.seat,e.house.id]),[[220,0,12],[263,1,7]]);
  const loss=w.events.find(e=>e.kind==='cut'&&e.opponent===0);
  assert.equal(loss?.seat,3);
  assert.equal(loss.house.id,defend?1:12);
  assert.equal(w.streets[0].row[0].id,defend?12:1);
}
