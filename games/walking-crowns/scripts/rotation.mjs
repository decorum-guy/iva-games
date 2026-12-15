// Paired, seat-balanced comparisons. Inputs, including pursuit, use the actual collision solver.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { HZ, SPEED, champions, price } from '../src/model.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { drive, mind } from '../src/bot.ts';
import { dist2 } from '../src/geometry.ts';
import { nearest, network, sight, routesFrom } from '../src/valley.ts';
import { direction } from '../src/procession.ts';

const dir = '.qa/walking-crowns';
mkdirSync(dir, {recursive:true});
const count = Number(process.argv[2] ?? 12);
const tag = (process.argv[3] ?? 'paired').replace(/[^a-zA-Z0-9_-]/g, '');
const cases = (process.argv[4] ?? 'court,gather|court,gather,hunt|court,gather,hunt,forecast|court,court,gather,gather')
  .split('|').map(s=>s.split(','));
const series=[];
const avg=a=>+(a.reduce((x,y)=>x+y,0)/Math.max(1,a.length)).toFixed(3);
const quant = (a,p) => +(a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)] ?? 0).toFixed(3);
const per = n=>+(n/HZ).toFixed(2);
const roster = new Set(['court','gather','hunt','edge','camp','forecast','dash','carousel','blind','wander','island','loop']);
// Stress the shared road. Both agents prefer the central strip. "Island"
// refuses all other loose houses and waits if empty. "Loop" will leave
// for a free target when its usual pickup strip has run out.
function choose(w,i,brain) {
 const style=brain.tactic;
 if(w.phase!=='run'||(style!=='island'&&style!=='loop'))return drive(w,i,brain);
 const middle=w.free.filter(h=>Math.abs(h.x)<13&&h.z>3&&h.z<15);
 const offers=style==='loop'&&!middle.length?w.free:middle;
 brain.tactic='court';
 const input=drive({...w,free:offers},i,brain);
 brain.tactic=style;
 if(brain.mode!=='patrol')return input;
 const me=w.streets[i],p=me.row[0];
 const route=routesFrom(w,p);
 const goal=me.row.length>1?nearest(w,p,route):route({x:0,z:9});
 return {...direction(p,goal.via),flip:input.flip};
}
function match(k, styles, rotation){
 const n = styles.length;
 const w = createWorld(n,k,Math.floor(k/3)%3);
 assert(w.streets.every(s=>s.row[0].family===k%3));
 const brains = w.streets.map((s,i)=>mind(i,styles[(i+rotation)%n]));
 const metrics=brains.map((b,i)=>{
   assert(roster.has(b.tactic));
   return {style:b.tactic,seat:i,chases:[],changes:0,cashes:[],pickups:[],walks:[],fromField:[],gaps:[],
     steals:0,losses:0,conversions:0,upgrades:0,underThreat:0,saves:0,stolen:new Set(),turned:0,
     last:0,prev:0,home:-1,cut:-1,centre:0,outer:0};
 });
 const absent=[0,0,0], maxWait=[0,0,0], since=[0,0,0];
 let lastMinute=null,changes=0,leader=-1;
 let serial=0;
 // An approach requires a clear local line and a gap of at least two
 // seconds from the previous approach of that pair. Blind corners do not count.
 let visits=[],near=0,closeTicks=0,quiet=0;
 const breaks=[];
 function endQuiet(){if(quiet)breaks.push(quiet);quiet=0;}
 while(w.phase!=='result'){
   const playing=w.phase==='run';
   const inputs=brains.map((m,i)=>choose(w,i,m));
   if(playing){
     let close=false;
     for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
       const a=w.streets[i].row[0],b=w.streets[j].row[0];
       if(dist2(a,b)>64||!sight(network(w).boxes,a,b))continue;
       close=true;
       const k=i*n+j;
       if(!visits[k]||w.tick-visits[k]>2*HZ)near++;
       visits[k]=w.tick;
     }
     if(close){endQuiet();closeTicks++}else quiet++;
     for(const m of metrics){
       const brain=brains[m.seat];
       if(brain.mode==='home'){if(m.home<0)m.home=w.tick;}else m.home=-1;
       if(brain.mode==='cut'){if(m.cut<0)m.cut=w.tick;}else m.cut=-1;
     }
   }
   step(w,inputs);
   if(w.tick%100===0)assert(valid(w));
   if(!playing){
     for(const m of metrics){m.prev=m.last=w.tick;m.home=m.cut=-1;}
     visits=[];endQuiet();
     since.fill(0);
     continue;
   }
   if(w.round===5 && w.until-w.tick===60*HZ)lastMinute=w.streets.map(s=>s.score);
   if(w.phase==='run'){
     for(let f=0;f<3;f++){
       if(!w.free.some(h=>h.family===f&&!h.boat)){
         absent[f]++;since[f]++;maxWait[f]=Math.max(maxWait[f],since[f]);
       }else since[f]=0;
     }
   }
   if(w.serial!==serial){
     for(const e of w.events.filter(e=>e.serial>serial)){
       if(e.seat<0)continue;
       const m=metrics[e.seat];
       if(e.kind==='flip'){
         if(e.value>e.before)m.upgrades++;
         if(e.opponent!==-1)m.underThreat++;
         m.turned=e.value>e.before?w.tick:0;
       }else if(e.kind==='cut'){
         m.steals++;
         m.stolen.add(e.house.id);
         metrics[e.opponent].losses++;
         if(m.cut>=0)m.chases.push(per(w.tick-m.cut));
         if(e.before>=6&&e.after===2)m.saves++;
       }else if(e.kind==='deliver'){
         m.cashes.push(e.value);
         if(m.home>=0)m.walks.push(per(w.tick-m.home));m.home=-1;
         for(const h of e.sold)if(m.stolen.has(h.id))m.conversions++;
         const win=champions(w);
         if(win.length===1){if(leader>=0&&leader!==win[0])changes++;leader=win[0];}
       }else if(e.kind==='take'){
         m.pickups.push(per(w.tick-m.prev));m.prev=w.tick;
         if(Math.abs(e.house.x)<10&&e.house.z>3&&e.house.z<15)m.centre++;
         else if(Math.abs(e.house.x)>=28||e.house.z< -15||e.house.z>=24)m.outer++;
         if(e.house.z>=4)m.fromField.push(nearest(w,e.house).distance/(SPEED*.94));
       }
       if(['take','cut','deliver'].includes(e.kind)){m.gaps.push(per(w.tick-m.last));m.last=w.tick;}
     }
     serial=w.serial;
   }
   if(w.phase!=='run')for(const m of metrics)m.gaps.push(per(w.tick-m.last));
 }
 endQuiet();
 const winners=champions(w);
 assert(w.streets.every(s=>!price(s.row)));
 const margin=[...lastMinute].sort((a,b)=>b-a);
 const data=metrics.map((m,i)=>{
   const s=w.streets[i];assert.equal(m.steals,s.taken);assert.equal(m.losses,s.lost);
   return {seat:i,style:m.style,win:winners.includes(i)?1/winners.length:0,points:s.score,
     returns:s.returns,sets:s.sets,won:s.taken,lost:s.lost,converted:m.conversions,upgrades:m.upgrades,
     picked:m.pickups.length,central:m.centre,outer:m.outer,
     defense:m.underThreat,sixToTwo:m.saves,price:avg(m.cashes),gap95:quant(m.gaps,.95),
     walk50:quant(m.walks,.5),pickup50:quant(m.pickups,.5),route50:quant(m.fromField,.5),
     attack50:m.chases.length?quant(m.chases,.5):null,long:m.gaps.filter(g=>g>15).length};
 });
 series.push({styles:styles.join(','),k,rotation,layout:w.layout,n,changes,absence:absent.map(per),
   near,close:per(closeTicks),longest:per(Math.max(0,...breaks)),over90:breaks.filter(t=>t>90*HZ).length,
   wait:maxWait.map(per),lastMinute,gap60:margin[0]-margin[1],
   recovered:Number(winners.some(i=>lastMinute[i]<margin[0])),steps:w.tick,data});
}
function summaries(){
 return cases.map(values=>{
   const style=values.join(','),games=series.filter(t=>t.styles===style),rows=games.flatMap(g=>g.data);
   const maxWait=Math.max(...games.flatMap(g=>g.wait));
   const score={style,count:games.length,maxWait,absent:avg(games.flatMap(g=>g.absence)),
     changes:avg(games.map(t=>t.changes)),gap60:avg(games.map(t=>t.gap60)),recovered:avg(games.map(t=>t.recovered))};
   for(const k of ['near','close','longest','over90'])score[k]=avg(games.map(t=>t[k]));
   for(const name of new Set(values)){
     const sample=rows.filter(s=>s.style===name);
     score[name]=Object.fromEntries(Object.keys(sample[0]).filter(k=>!['style','seat'].includes(k))
       .map(k=>[k,avg(sample.map(t=>t[k]).filter(n=>n!==null))]));
   }
   return score;
 });
}
for(let k=0;k<count;k++){
 const begin=Date.now();
 for(const arr of cases) for(let r=0;r<arr.length;r++)match(k,arr,r);
 writeFileSync(dir+'/'+tag+'.json',JSON.stringify({speed:SPEED,series,summary:summaries()},null,1));
 console.log({k,speed:SPEED,games:series.length,ms:Date.now()-begin});
}
console.log(summaries().map(r=>[r.style,r.court?.points,r.gather?.points,r.hunt?.points,r.maxWait]));
