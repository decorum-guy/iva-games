import assert from 'node:assert/strict';
import { HZ, ROUND, parade, SPACE, body } from '../src/model.ts';
import { point, dist } from '../src/geometry.ts';
import { network, terrain, nearest, walkable, roadZ, directions, open, LINE } from '../src/valley.ts';
import { field, line, north, south, east } from './scenes.ts';
import { step, valid } from '../src/rules.ts';
import { market } from '../src/market.ts';
import { cloth, turn } from '../src/procession.ts';

function run(round, seconds=0, n=2){
  const w=field(n);
  w.round=round;
  w.tick+=seconds*HZ;
  return w;
}
{
  const w=run(2,9);
  const a=point(-31,5),b=point(-31,roadZ(-31));
  assert.equal(terrain(w,a,north),1);
  for(let i=0;i<30;i++)step(w,[]);
  assert.equal(terrain(w,a,north),.75);
  assert.equal(terrain(w,b,north),1);
  assert.equal(terrain(w,point(-22,8),north),1);
}
{
  const w=run(3);
  assert.equal(terrain(w,point(7,-8),east),1);
  w.tick+=4*HZ-1;
  assert.equal(terrain(w,point(7,8),east),1);
  w.tick++;
  assert.equal(terrain(w,point(7,-8),east),1.34);
  assert.equal(terrain(w,point(7,8),east),.86);
  w.tick-=4*HZ;
  const p=line(w,0,-22,0,east,[1]);
  for(let i=0;i<11*HZ;i++)step(w,[]);
  assert.equal(w.free[0].boat,1);
  const id=w.free[0].id;
  for(let i=0;i<8*HZ;i++)step(w,[]);
  assert.equal(p.row[1].id,id);
  assert.ok(valid(w));assert.equal(w.next.length,0);
}
{
  const w=run(4);
  w.tick-=4*HZ;
  market(w);
  w.tick+=4*HZ;
  const first=w.next.map(h=>h.id);
  assert.equal(first.length,6);
  for(let i=0;i<130*HZ;i++)step(w,[]);
  assert.equal(w.events.at(-1).kind,'bell');
  assert.equal(directions(w),1);
  assert(first.every(id=>w.free.some(h=>h.id===id)));
  for(let i=0;i<10*HZ;i++)step(w,[]);
  assert.equal(w.events.at(-1).kind,'turnWind');
  assert.equal(directions(w),-1);
  for(let i=0;i<15*HZ;i++)step(w,[]);
  assert.equal(w.next.length,6);
  for(let i=0;i<15*HZ;i++)step(w,[]);
  assert.equal(w.free.length,9+12);
}
{
  const w=run(5,219);
  const p=line(w,0,0,LINE+.02,east,[0,0,1,2]);
  assert(!parade(w));
  assert(!walkable(network(w).boxes,point(0,LINE-.5)));
  for(let i=0;i<HZ-1;i++)step(w,[north]);
  assert.equal(p.score,0);
  step(w,[north]);
  assert(parade(w));assert.equal(p.score,6);assert.equal(w.events.at(-1).gate,2);
  assert.equal(w.bridges.filter(b=>open(w,b)).length,0);
  assert.equal(nearest(w,point(0,-6)).gate,2);
}
{
  const w=run(1);const s=line(w,0,-22,-9,south,[2,0,1,2,1,1,2]);
  for(let i=0;i<210;i++){
    const input=i<75?south:i<130?east:north;
    step(w,[input]);
    assert(valid(w));
    if(i===90){
      const ids=s.row.map(h=>h.id);
      const old=structuredClone(s.row);
      assert(turn(w,0));
      assert.deepEqual(ids.reverse(),s.row.map(h=>h.id));
      for(let j=0;j<ids.length;j++)assert.equal(dist(s.row[j],old[ids.length-1-j]),0);
      assert.equal(cloth(s).length,4);
    }
  }
}
{
  const w=run(1);
  const s=line(w,0,-22,-6,east,[2]);
  s.row.push(body({id:++w.serialHouse,family:1},point(-22-SPACE,-6)));s.bends.push([]);
  const trace=[];
  for(let i=0;i<90;i++){
    step(w,[i<45?east:{x:-1,z:0}]);
    trace.push(dist(s.row[0],s.row[1]));
  }
  assert(Math.min(...trace)<0.2);assert(Math.abs(trace.at(-1)-SPACE)<1e-6);
  assert.equal(s.row.length,2);
  assert.equal(w.until,4*HZ+ROUND);
}
console.log('Jam and paving, fair wind and boat, timed trios and bell, parade, six-house bend and folding all passed.');
