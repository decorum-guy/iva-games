import assert from 'node:assert/strict';
import { permanent, spans, WATER } from '../src/valley.ts';
import { pier } from '../src/piers.ts';

for(const layout of [0,1,2]){
  const built=spans(layout),decks=[...built,...permanent(layout)];
  const piers=[];
  for(const b of built){
    const p=pier(layout,b),x=b.x+p.x,z=b.z+p.z;
    const width=p.scale*(1.191*Math.abs(Math.cos(p.yaw))+.46*Math.abs(Math.sin(p.yaw)));
    const depth=p.scale*(.46*Math.abs(Math.cos(p.yaw))+1.191*Math.abs(Math.sin(p.yaw)));
    assert(p.scale>=.5);
    assert(Math.abs(p.z)+depth<WATER);
    for(const road of decks)if(road.z===b.z)
      assert(Math.abs(road.x-x)>road.width/2+width+.13,'founder on deck '+layout+'/'+b.index);
    for(const a of piers)
      assert(Math.abs(a.x-x)>a.width+width||Math.abs(a.z-z)>a.depth+depth);
    piers.push({x,z,width,depth});
  }
  console.log('Clear decks and distinct monuments',layout,piers.length);
}
