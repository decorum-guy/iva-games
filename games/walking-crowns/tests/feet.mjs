import assert from 'node:assert/strict';
import { Stride } from '../src/stride.ts';
import { HZ } from '../src/model.ts';
import { step } from '../src/rules.ts';
import { bridgeStory, builder, guest, spectators, LENGTH } from './bridge.ts';

for (const crowd of [false,true]) for (const reduced of [false,true]) {
  const feet=new Map();
  const w=bridgeStory(false,crowd);
  let fixed=0,moving=0;
  for(let t=0;t<LENGTH;t++){
    step(w,[builder(t),guest(t,'cut'),...crowd?spectators(t):[]]);
    for(const s of w.streets) for(const h of s.row) {
      let stride=feet.get(h.id);
      if(!stride){stride=new Stride();feet.set(h.id,stride)}
      const prev=stride.feet.map(f=>({...f,pos:f.pos.clone()}));
      stride.advance(h,h.yaw,h.family,w.tick/HZ,1/HZ,reduced);
      for(let j=0;j<2;j++){
        const f=stride.feet[j];
        if(f.planted) {
          fixed++;
          assert(Math.abs(f.pos.y)<1e-8);
          if(prev[j].planted) assert(f.pos.distanceTo(prev[j].pos)<1e-7,'slipped on tick '+w.tick);
        } else moving++;
      }
    }
  }
  assert(fixed>200&&moving>200);
  console.log({crowd,reduced,fixed,moving});
}
