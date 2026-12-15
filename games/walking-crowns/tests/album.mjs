import assert from 'node:assert/strict';
import { Album } from '../src/album.ts';
import { Recorder } from '../src/film.ts';
import { landmarks } from '../src/panorama.ts';
import { bridgeName } from '../src/story.ts';
import { step } from '../src/rules.ts';
import { open } from '../src/valley.ts';
import { bridgeStory, builder, guest, spectators, LENGTH } from './bridge.ts';
import { snapshot } from '../src/wire.ts';

for(const crowd of [false,true])for(const interval of [1,2,4]){
  const w=bridgeStory(false,crowd),archive=new Recorder(),album=new Album();
  const visitors=w.streets.map((_,i)=>({bot:i>1,name:'Seat '+i}));
  const collect=()=>album.frame(interval===1?w:snapshot(w,0,visitors).valley);
  collect();
  for(let t=0;t<LENGTH;t++){
    step(w,[builder(t),guest(t,'cut'),...crowd?spectators(t):[]]);
    archive.frame(w);
    if(w.tick%interval===0){collect();collect();}
  }
  const span=w.bridges[0],entry=span.authors[0];
  const stamp=JSON.stringify(w);
  const rest={...w,phase:'rest'},final={...w,phase:'result'};
  assert.equal(landmarks(final,1)[0].index,w.episode.span);
  assert.match(bridgeName(span,'ru'),/№1/);
  assert.notEqual(bridgeName(span,'en'),bridgeName(w.bridges[2],'en'));
  const first=album.show(rest,0);
  assert(first);
  assert.equal(first.seat,entry.seat);
  const from=first.moment.tick;
  assert(from<span.started);
  assert(entry.houses.every(h=>first.moment.streets[first.seat].row.some(b=>b.id===h.id)));
  const seen=t=>album.show(final,(t-from)/30,span);
  const funded=seen(span.started+interval);
  assert.equal(funded.moment.streets[first.seat].score,6);
  assert.equal(funded.moment.streets[first.seat].row.length,1);
  assert.deepEqual(funded.moment.districts[0].counts,[1,1,1]);
  assert.deepEqual(funded.moment.bridges[0].authors[0],entry);
  assert(!open(seen(span.opens-1).moment,span));
  const paid=seen(span.opens);
  assert(open(paid.moment,span));
  assert.equal(paid.centre.x,span.x);assert.equal(paid.centre.z,span.z);
  assert.equal(seen(span.opens+50),undefined);
  assert.equal(album.show(final,.2,w.bridges[1]),undefined);
  assert.equal(new Album().show(final,.2,span),undefined);
  assert.equal(stamp,JSON.stringify(w));
}
console.log('Public snapshots and solo history show the actual founding street, payment and opening without a second score.');
