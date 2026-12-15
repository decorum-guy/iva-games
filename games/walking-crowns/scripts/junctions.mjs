// Compare the actual turns a player would take. Same origins, same input
// rule, one follower. Fixtures choose the set of already built bridges.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { HZ, ROUND } from '../src/model.ts';
import { point, pos, dist } from '../src/geometry.ts';
import { direction, street } from '../src/procession.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { gatePoint, nearest, network, permanent, walkable, WATER } from '../src/valley.ts';

const dir='.qa/walking-crowns';
const tag=(process.argv[2]??'forks').replace(/[^a-z0-9_-]/gi,'');
const measure=(arr,q)=>+arr.slice().sort((a,b)=>a-b)[Math.floor((arr.length-1)*q)].toFixed(3);
const rows=[], summary=[];
function walk(start,layout,pairs,centre) {
  const w=createWorld(2,0,layout);
  w.training=true;
  w.tick=120;
  w.phase='run';
  w.until=w.tick+(centre ? HZ*45 : ROUND);
  w.round=centre?5:1;
  for(const b of w.bridges.slice(0,pairs*2)){
    b.started=1;b.opens=91;
    b.authors=[{seat:1,houses:[]}];
  }
  const graph=network(w);
  if(!walkable(graph.boxes,start,.18))return;
  const decks=[...permanent(w.layout).map((b,i)=>({...b,name:'f'+i})),
    ...w.bridges.slice(0,pairs*2).map(b=>({...b,name:'b'+b.index}))];
  const p=w.streets[0]=street({id:1,family:0},pos(start),0);
  w.streets[1]=street({id:2,family:0},point(-45,32),0);
  w.free=[{id:++w.serialHouse,family:1,...pos(start)}];
  assert(valid(w));
  const goal=nearest(w,start),path=[];
  for(let t=0;t<27*HZ;t++) {
    const route=nearest(w,p.row[0]);
    const v=direction(p.row[0],route.via);
    step(w,[v]);
    const h=p.row[0];
    const k=decks.findIndex(d=>Math.abs(h.z-d.z)<WATER&&Math.abs(h.x-d.x)<d.width/2+.001);
    if(k>=0&&path.at(-1)!==decks[k].name)path.push(decks[k].name);
    if(p.score>0) {
      assert.equal(p.score,1);
      const e=w.events.find(e=>e.kind==='deliver');
      assert(e);
      return {time:(t+1)/HZ,route:path.join('.')+'>'+e.gate,planned:goal.gate,
        walk:h.travel,ideal:goal.distance,straight:dist(start,gatePoint(e.gate))};
    }
  }
  throw Error('unreachable '+JSON.stringify({start,layout,pairs,centre,p:p.row[0]}));
}
for(const [pairs,centre] of [[0,false],[1,false],[2,false],[4,false],[5,true]]){
  const crowd=[];
  // Mirror the same points across both banks. Exclude an origin if inside
  // an orchard on ANY layout, rather than counting it as a different choice.
  for(const z of [5,8,12,14,22,25,29,32])for(let x=-42;x<=42;x+=3) {
    const runs=[0,1,2].map(layout=>walk(point(x,z),layout,pairs,centre));
    if(runs.some(r=>!r))continue;
    const times=runs.map(r=>r.time);
    const line={x,z,pairs,centre,runs,changed:new Set(runs.map(r=>r.route)).size>1,
      span:Math.max(...times)-Math.min(...times)};
    rows.push(line);crowd.push(line);
  }
  const times=crowd.flatMap(t=>t.runs.map(r=>r.time));
  summary.push({pairs,centre,n:crowd.length,different:crowd.filter(c=>c.changed).length,
    oneSecond:crowd.filter(c=>c.span>=1).length,
    p10:measure(times,.1),p50:measure(times,.5),p90:measure(times,.9),max:measure(times,1),
    p90spread:measure(crowd.map(c=>c.span),.9)});
}
mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/'+tag+'.json',JSON.stringify({summary,rows}));
console.table(summary);
