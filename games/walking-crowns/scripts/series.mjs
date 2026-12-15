// A controlled counterfactual, not a human learning study. One eight-way
// keyboard driver tries three strategies at the same input cadence, against
// the same opponents. Replay those key edges on two new road networks.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { HZ, champions, stop } from '../src/model.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { drive, mind } from '../src/bot.ts';
import { autopilot, pilot } from '../src/pilot.ts';
import { keys, dirs, steering, direction } from './keys.mjs';
import { Recorder } from '../src/film.ts';
import { dist } from '../src/geometry.ts';
const dir='.qa/walking-crowns';
mkdirSync(dir,{recursive:true});
const tag=(process.argv[2]??'series').replace(/[^a-z0-9_-]/gi,'');
const rounds=Number(process.argv[3]??3);
function attempt(n,seed,layout,style,replay){
  const w=createWorld(n,seed,layout),me=w.streets[0];
  const bot=w.streets.map((_,i)=>pilot(i,'normal'));
  const brain=mind(0,style),frames=new Recorder();
  const edges=[],sales=[],trips=[],bridges=new Set(),income=new Set(),purchases=new Set();
  let i=0,strokes=0,upgrades=0,guards=0,pass=0,previous=-1,last=0;
  let changes=0,leader=-1,bell,claim=-1,idle=0,longest=0,contact=0,nextMeeting=-1,converted=0,first;
  const hash=createHash('sha256');
  while(w.phase!=='result'){
    const active=w.phase==='run';
    if(active&&previous!==w.round){
      previous=w.round;last=w.tick;pass=0;claim=-1;
    }
    const input=bot.map((b,j)=>j?autopilot(w,j,b):stop);
    if(w.phase==='rest')input[0]={...stop,ready:true};
    if(active){
      let flip=false;
      if(replay) {
        const edge=replay[i];
        if(edge&&edge[0]===w.tick){
          pass=edge[1];flip=!!edge[2];i++;
        }
      } else if((w.tick-last)%5===0){
        const c=drive(w,0,brain);
        const dir=direction(c,w,0);
        flip=!!c.flip;
        if(pass!==dir||flip)edges.push([w.tick,dir,Number(flip)]);
        pass=dir;
      }
      input[0]={...steering[pass],flip};
      if(w.streets.slice(1).some(s=>dist(me.row[0],s.row[0])<8)) {
        if(w.tick>=nextMeeting)contact++;
        nextMeeting=w.tick+HZ*2;
      }
    }
    const serial=w.serial;
    step(w,input);
    frames.frame(w);
    if(w.tick%100===0)assert(valid(w));
    if(!active)continue;
    if(w.round===5&&w.until-w.tick===HZ*60)bell=w.streets.map(p=>p.score);
    if(w.serial!==serial)for(const e of w.events.filter(e=>e.serial>serial)){
      hash.update(JSON.stringify(e));
      if(e.kind==='deliver'){
        const win=champions(w);
        if(win.length===1){if(leader>=0&&leader!==win[0])changes++;leader=win[0];}
      }
      if(e.seat!==0)continue;
      if(!first&&e.kind==='take')first={tick:e.tick,id:e.house.id,family:e.house.family};
      if(e.kind==='flip'){
        strokes++;if(e.opponent>=0)guards++;if(e.value>e.before)upgrades++;
      }
      if(e.kind==='cut')purchases.add(e.house.id);
      if(e.kind==='cross')bridges.add(e.span);
      if(e.kind==='deliver'){
        sales.push([e.tick,e.value,e.gate,e.sold.map(h=>h.id)]);
        for(const h of e.sold) {
          assert(!income.has(h.id));income.add(h.id);
          if(purchases.has(h.id))converted++;
        }
      }
      if(['deliver','take','cut'].includes(e.kind)){
        const length=w.tick-(claim<0?last:claim);
        idle+=Number(length>15*HZ);longest=Math.max(longest,length);claim=w.tick;
      }
    }
    if(w.phase!=='run'){
      const length=w.tick-(claim<0?last:claim);
      idle+=Number(length>15*HZ);longest=Math.max(longest,length);
      trips.push({score:me.score,king:me.row[0].id,night:me.night});
    }
  }
  assert.equal(me.score,sales.reduce((s,row)=>s+row[1],0));
  if(replay)assert.equal(i,replay.length);
  const data={n,seed,layout,style:replay?'tape':style,points:me.score,scores:w.streets.map(s=>s.score),
    wins:champions(w),returns:me.returns,sets:me.sets,strokes,guards,upgrades,earned:me.taken,
    lost:me.lost,converted,changes,bell,contact,idle,longest:Math.round(longest/HZ*10)/10,first,bridges:[...bridges],trips,
    eventHash:hash.digest('hex'),sales,film:w.episode&&{index:w.episode.span,encounter:w.episode.encounter}};
  return {data,edges,episode:w.episode};
}
const rows=[];
for(let j=0;j<rounds;j++)for(const n of [2,4]) {
  const seed=1214+j;
  const run=(l,style,edges)=>attempt(n,seed,l,style,edges);
  const novice=run(0,'forecast'),picker=run(0,'gather'),chaser=run(0,'court');
  const same=run(0,'court',chaser.edges);
  assert.equal(chaser.data.eventHash,same.data.eventHash);
  assert.deepEqual(chaser.episode,same.episode);
  const set=[novice,picker,chaser,run(1,'court',chaser.edges),run(1,'court'),run(2,'court',chaser.edges),run(2,'court')];
  for(const sample of set)rows.push(sample.data);
  if(!j)writeFileSync(dir+'/'+tag+'-'+n+'.json.gz',gzipSync(JSON.stringify({version:1,directions:dirs,keys,samples:set})));
  writeFileSync(dir+'/'+tag+'.json',JSON.stringify(rows));
  console.log(n,seed,set.map(({data:d})=>d.points).join(' / '),'same replay',chaser.data.eventHash.slice(0,12));
}
