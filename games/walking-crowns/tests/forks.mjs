import assert from 'node:assert/strict';
import { HZ, SPACE } from '../src/model.ts';
import { point } from '../src/geometry.ts';
import { nearest, network, permanent, routesFrom, walkable } from '../src/valley.ts';
import { cloth, direction, threat } from '../src/procession.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { field, line, north, east } from './scenes.ts';

for(let layout=0;layout<3;layout++){
  const w=createWorld(4,1214,layout);
  const fixed=permanent(layout);
  const all=[...fixed,...w.bridges];
  for(const a of all)for(const b of all){
    if(a===b||a.z!==b.z)continue;
    assert(Math.abs(a.x-b.x)>(a.width+b.width)*.5);
  }
  // With either gate's builders missing, each first choice must still lead
  // to a bankable route. Drive through each ford with real acceleration.
  for(const gate of [0,1]) {
    const v=createWorld(4,1214,layout);
    v.phase='run';v.tick=120;v.until=120+280*HZ;
    for(const b of v.bridges.filter(b=>b.gate===gate)){
      b.started=1;b.opens=91;b.authors=[{seat:0,houses:[]}];
    }
    const graph=network(v);
    for(const h of v.free){
      assert(walkable(graph.boxes,h));
      assert(Number.isFinite(nearest(v,h).distance));
      for(const s of v.streets)assert(Number.isFinite(routesFrom(v,s.row[0])(h).distance));
    }
    for(const b of fixed.concat(v.bridges.filter(b=>b.gate===gate))){
      const p=point(b.x,b.z+3.4),end=point(b.x,b.z-3.4);
      const s=line(v,0,p.x,p.z,north,[0]);
      const old=s.row[0];
      assert(walkable(graph.boxes,p)&&walkable(graph.boxes,end));
      for(let j=0;j<2*HZ&&old.z>end.z;j++)step(v,[direction(old,end)]);
      assert(old.z<=end.z,JSON.stringify(b));
      assert(valid(v));
    }
  }
}

{
  // A rival is close to the tail but on the other side of a closed river.
  const w=field();
  const target=line(w,0,-6,3,east,[0,1]);
  const x=cloth(target)[1].x;
  const nearby=line(w,1,x,-3,north,[2]);
  nearby.velocity=point(0,4.8);
  assert.equal(threat(w,0),-1);
  const b=w.bridges[0];
  Object.assign(b,{started:1,opens:91,authors:[{seat:0,houses:[]}]});
  assert.equal(threat(w,0),1);
  target.safeUntil=w.tick+1;
  assert.equal(threat(w,0),-1);
}
{
  const w=field();
  const tail=line(w,0,-8,-10+SPACE,north,[1,0]);
  line(w,1,-7,cloth(tail)[1].z,east,[2]);
  assert.equal(threat(w,0),-1);
  step(w,[{x:0,z:0,flip:true}]);
  assert.equal(w.events.at(-1).opponent,-1);
}
console.log('All 3 valleys, 6 one-sided building patterns, every open crossing, protected gate and false alarm across water passed.');
