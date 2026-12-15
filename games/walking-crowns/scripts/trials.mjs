// Usage: node --import ./games/walking-crowns/scripts/source.mjs games/walking-crowns/scripts/trials.mjs [seeds] [tactics] [counts]
import { mkdirSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { createWorld, step, valid } from '../src/rules.ts';
import { HZ, champions, price } from '../src/model.ts';
import { drive, mind } from '../src/bot.ts';
import { dist } from '../src/geometry.ts';
import { nearest } from '../src/valley.ts';

const dir = '.qa/walking-crowns';
mkdirSync(dir, {recursive:true});
const count = Number(process.argv[2] ?? 8);
const tactics = (process.argv[3] ?? 'court,gather,hunt,forecast,dash,camp,edge,wander,blind,carousel').split(',');
const seats = (process.argv[4] ?? '2,3,4').split(',').map(Number);
const tag = (process.argv[5] ?? 'trials').replace(/[^a-zA-Z0-9_-]/g, '');
const mean = a => a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
const quant = (a,p) => a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)] ?? 0;
const perSecond = n => +(n/HZ).toFixed(2);
const series = [];
function play(n,k,style) {
  const subject = style === 'carousel' ? 0 : k % n;
  const w = createWorld(n,k,(Math.floor(k/3)+k)%3);
  assert(w.streets.every(s=>s.row[0].family===k%3));
  const brains = w.streets.map((_,i)=>mind(i,i===subject || (i===1 && style==='carousel') ? style : 'court'));
  const player = w.streets[subject];
  let serial=0, flips=0, upgrade=0, threatened=0, save6=0, meetings=0, close=0, cashFlipped=0;
  let previous=-1, changes=0, lastMinute=null, lastActivity=0, first=0, stolenDelivered=0;
  const stolen = new Set(), gaps=[], picks=[], income=[], legs=[], routeTimes=[];
  let goalSince=-1, recentFlip=0;
  while (w.phase !== 'result') {
    const input=brains.map((b,i)=>drive(w,i,b));
    const wasPlaying = w.phase==='run';
    step(w,input);
    if(w.tick%100===0) assert.ok(valid(w),'invalid world '+JSON.stringify({n,k,style,tick:w.tick}));
    if(!wasPlaying){
      if (w.phase==='run') {
        lastActivity=first=w.tick;close=0;goalSince=-1;recentFlip=0;
      }
      continue;
    }
    if(w.tick%6===0){
      const inReach = w.streets.some((s,i)=>i!==subject && dist(s.row[0],player.row[0])<8);
      if(inReach && !close) meetings++;
      if(inReach) close=2*HZ;else close=Math.max(0,close-6);
    }
    if(w.phase==='run' && w.round===5 && w.until-w.tick===60*HZ) {
      lastMinute=w.streets.map(s=>s.score);
    }
    if(brains[subject].mode==='home' && goalSince===-1) goalSince=w.tick;
    if(brains[subject].mode!=='home') goalSince=-1;
    if(serial!==w.serial){
      const fresh=w.events.filter(e=>e.serial>serial);serial=w.serial;
      for(const e of fresh){
        if(e.kind==='deliver'){
          const win=champions(w);
          if(win.length===1){
            if(previous!==-1 && previous!==win[0]) changes++;
            previous=win[0];
          }
        }
        if(e.seat!==subject)continue;
        if(e.kind==='flip'){
          flips++;if(e.value>e.before) upgrade++;if(e.opponent>=0) threatened++;
          recentFlip=e.value>e.before?w.tick:0;
        }
        if(e.kind==='cut') {
          if(e.before>=6&&e.after===2)save6++;
          stolen.add(e.house.id);
        }
        if(e.kind==='deliver'){
          income.push(e.value);
          for(const h of e.sold) if(stolen.has(h.id))stolenDelivered++;
          if(recentFlip && e.value>=6)cashFlipped++;
          if(goalSince>0)legs.push(perSecond(w.tick-goalSince));
          recentFlip=0;goalSince=-1;
        }
        if(e.kind==='take') {
          picks.push(perSecond(w.tick-first));
          first=w.tick;
          if(e.house.z>=4)routeTimes.push(nearest(w,e.house).distance/(4.8*0.94));
        }
        if(['deliver','take','cut'].includes(e.kind)){
          gaps.push(perSecond(w.tick-lastActivity));
          lastActivity=w.tick;
        }
      }
    }
    if(w.phase!=='run')gaps.push(perSecond(w.tick-lastActivity));
  }
  assert(w.streets.every(s=>price(s.row)===0));
  assert.equal(w.streets.reduce((n,s)=>n+s.taken-s.lost,0),0);
  assert.equal(w.streets.reduce((n,s)=>n+s.score,0),
    w.districts.reduce((n,d)=>n+d.counts.reduce((a,b)=>a+b,0),0)+3*w.streets.reduce((n,s)=>n+s.sets,0));
  const winners=champions(w);
  const win=winners.includes(subject) ? 1/winners.length : 0;
  const late=[...lastMinute].sort((a,b)=>b-a);
  return {n,k,style,seat:subject,layout:w.layout,win,points:player.score,scores:w.streets.map(s=>s.score),
    paired:n>2&&style==='carousel'?player.score+w.streets[1].score:0,
    finalGap:Math.max(...w.streets.map(s=>s.score))-player.score,turns:flips,upgrade,threatened,cashFlipped,save6,
    returns:player.returns,sets:player.sets,won:player.taken,lost:player.lost,stolenDelivered,
    meetings,changes,lastMinute,gap60:late[0]-late[1],recovered:Number(winners.some(i=>lastMinute[i]<late[0])),
    bridges:w.bridges.filter(b=>b.opens>0).length,
    passages:w.bridges.reduce((v,b)=>v+b.passages.reduce((u,m)=>u+(m??0),0),0),
    others:w.bridges.reduce((v,b)=>v+b.passages.reduce((u,m,i)=>u+(b.authors.some(x=>x.seat===i)?0:m??0),0),0),
    calls:brains[subject].changes,steps:w.tick,meanPrice:mean(income),gap95:quant(gaps,.95),long:gaps.filter(d=>d>15).length,
    longest:Math.max(...gaps),pickup50:quant(picks,.5),home50:quant(legs,.5),return50:quant(routeTimes,.5)};
}
const summary = () => {
  const out=[];
  for(const n of seats) for(const style of tactics){
    const sample=series.filter(t=>t.style===style && t.n===n);
    if(!sample.length)continue;
    const avg=key=>+mean(sample.map(t=>t[key])).toFixed(3);
    const entry={n,style,nGames:sample.length};
    for (const k of Object.keys(sample[0])) {
      if(['n','style','k','layout','seat','scores','lastMinute'].includes(k))continue;
      entry[k]=avg(k);
    }
    out.push(entry);
  }
  return out;
};
for(let k=0;k<count;k++){
  const started=Date.now();
  for(const n of seats) for(const style of tactics)series.push(play(n,k,style));
  const data=summary();
  writeFileSync(dir+'/'+tag+'.json',JSON.stringify({series,summary:data},null,1));
  console.log('seed',k,'games',series.length,'ms',Date.now()-started);
}
console.table(summary().map(({n,style,win,points,returns,sets,won,lost,upgrade,changes,long})=>
  ({n,style,win,points,returns,sets,won,lost,upgrade,changes,long})));
