import assert from 'node:assert/strict';
import { HZ, stop, price } from '../src/model.ts';
import { lesson, coach, taskPoint, lessonText } from '../src/lesson.ts';
import { valid } from '../src/rules.ts';
import { direction } from '../src/procession.ts';

for(const attempt of [0,1]){
 const stage=lesson(1,attempt);
 function progress(until,move=()=>stop,max=400) {
   for(let i=0;i<max;i++){
     if(until())return;
     coach(stage,move(i));
     assert(valid(stage.w));
   }
   throw Error('stuck '+JSON.stringify([stage.stage,stage.phase,stage.w.tick,stage.w.streets.map(x=>x.row),stage.w.events]));
 }
 function run(){
   const p=stage.w.streets[0].row[0],goal=taskPoint(stage);
   if(!goal)return stop;
   return direction(p,goal);
 }
 progress(()=>stage.phase==='won',run);
 assert.equal(stage.w.streets[0].score,1);
 progress(()=>stage.stage===2);
 if(attempt)Object.assign(stage,lesson(2,attempt,stage.active));
 const mine=stage.w.streets[0].row.at(-1).id;
 progress(()=>stage.phase==='return');
 assert.equal(stage.w.streets[1].row.at(-1).id,mine);
 progress(()=>stage.phase==='won',run,500);
 assert.equal(stage.w.streets[0].row.at(-1).id,mine);
 assert.equal(stage.w.streets[0].score,0);
 progress(()=>stage.stage===3);
 progress(()=>stage.phase==='miss',run);
 assert.equal(stage.w.streets[0].score,3);
 const played=stage.active;
 Object.assign(stage,lesson(3,attempt,played));
 assert.equal(price(stage.w.streets[0].row),3);
 coach(stage,{...stop,flip:true});
 assert.equal(price(stage.w.streets[0].row),6);
 progress(()=>stage.phase==='done',run);
 assert.equal(stage.w.streets[0].score,6);
 assert(stage.w.bridges.some(b=>b.opens>0&&b.opens<=stage.w.tick));
 assert(stage.active<90*HZ);
 console.log('Intro on side',attempt, 'active seconds',stage.active/HZ,'first sale, loss, same mill recovered, 3 before, 6 after and open bridge');
}
// A delayed lift on a small landscape screen landed on the blue house,
// just beyond the end of the ribbon. The same mill must remain available.
for(const sign of [-1,1]){
 for(const duration of [98,99,101]){
   const attempt=lesson(2,Number(sign<0));
   const mill=attempt.w.streets[0].row[1].id;
   while(attempt.phase==='chase')coach(attempt,stop);
   function hold(x,z,ticks){
     for(let i=0;i<ticks&&attempt.phase==='return';i++)coach(attempt,{x:x*sign,z});
   }
   hold(1,0,duration);hold(0,0,166-duration);hold(0,-1,26);hold(0,0,16);
   if(duration===98)assert(!attempt.wide);
   else {
     assert(attempt.wide);
     assert.equal(attempt.phase,'return');
     assert.equal(attempt.w.streets[1].row[1].id,mill);
     assert.match(lessonText(attempt,'ru'),/мимо/);
     assert.match(lessonText(attempt,'en'),/wide/);
     hold(-1,0,duration-94);hold(0,0,12);hold(0,1,39);
   }
   assert.equal(attempt.phase,'won');
   assert.equal(attempt.w.streets[0].row[1].id,mill);
   assert.equal(attempt.w.streets[0].score,0);
 }
}
const l=lesson(2);
for(let t=0;t<3*HZ;t++)coach(l,{...stop,flip:t===51});
assert(l.rescued);assert.equal(l.w.streets[0].lost,0);assert.equal(l.phase,'won');
const idle=lesson();
for(let i=0;i<HZ*90;i++)coach(idle,stop);
assert.equal(idle.phase,'miss');
