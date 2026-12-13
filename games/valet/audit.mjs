import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
import {start,actor,aim,seat,dist,over,run,play,forecast,bot,winners,R,W,H,MAX} from './rules.mjs'
import {lesson} from './rules.mjs'
const t=lesson(),trick=play(t,{...aim(t.cars[0],t.cars[2]),d:1290},1,true)
assert.deepEqual(trick.paid,[5,0])
assert.deepEqual(trick.motion.hits.map(h=>[h.i,h.j]),[[0,2],[2,-1]])
let seed=109,rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function bounds(cars){
 for(const c of cars){
  assert(c.x>=R-.01&&c.x<=W-R+.01&&c.y>=R-.01&&c.y<=H-R+.01)
  for(const p of cars.slice(0,c.id))assert(dist(c,p)>=2*R-.01)
 }
}
const sample=start(),shot=aim(sample.cars[0],sample.spots[0])
assert.deepEqual(play(sample,shot).next.cash,[2,0])
const parked=play(sample,shot).next
assert.throws(()=>play(parked,shot,0))
assert.throws(()=>play(parked,{id:2,d:Infinity,a:0}))
const paid=play(parked,{pass:true}).next
assert.deepEqual(paid.cash,[2,0])
assert.deepEqual(paid.spots.map(p=>p.value),[2,4,4])
assert.throws(()=>play(paid,{pass:true},1))
let tie=start()
while(!over(tie))tie=play(tie,{pass:true}).next
assert.deepEqual(winners(tie),[0,1])
assert.throws(()=>play(tie,{pass:true}))
let maxTicks=0,banks=0,contacts=0,all=[],reports=[],examples=[]
for(let n=2;n<=4;n++){
 let s=start(n)
 for(let i=0;i<400;i++){
  const m={id:actor(s)*2+(i%2),a:rand()*6.28-3.14,d:1+rand()*(MAX-1)}
  const f=forecast(s,m),{next,motion}=play(s,m,s.turn,true)
  assert.deepEqual(f.cars,next.cars)
  assert.deepEqual(f.contact,motion.hits[0])
  if(!f.contact)assert(dist(f.ghost,next.cars[m.id])<1e-6)
  assert.deepEqual(run(JSON.parse(JSON.stringify(s.cars)),m).cars,next.cars)
  if(motion.hits.some(h=>h.j===-1))banks++
  if(motion.hits.some(h=>h.j>=0))contacts++
  maxTicks=Math.max(maxTicks,motion.ticks)
  bounds(next.cars)
  s=over(next)?start(n):next
 }
 for(const strategy of ['stay','max','smart']){
  const report={n,strategy,games:0,wins:0,draws:0,points:0,rivalMean:0,last:0,other:0,passes:0,changes:0}
  for(let trial=0;trial<4;trial++)for(let first=0;first<n;first++)for(let test=0;test<n;test++){
   let s=start(n,first)
   const log={n,first,trial,test,strategy,moves:[]}
   while(!over(s)){
    const who=actor(s),m=bot(s,who===test?strategy:'smart',rand)
    const {next,paid,before,after}=play(s,m)
    log.moves.push(m)
    if(m.pass)report.passes++
    report.changes+=before.filter((id,i)=>id!==after[i]).length
    bounds(next.cars)
    if(paid){
     report.last+=paid[who]
     report.other+=(paid.reduce((a,b)=>a+b)-paid[who])/(n-1)
     assert.equal(paid.reduce((a,b)=>a+b),s.spots.reduce((a,p,i)=>a+(seat(after[i])===who?p.value:0),0))
    }
    s=next
   }
   assert.equal(s.ledger.length,s.rounds)
   const win=winners(s)
   report.games++
   if(win.includes(test))report[win.length===1?'wins':'draws']++
   report.points+=s.cash[test];report.rivalMean+=(s.cash.reduce((a,b)=>a+b)-s.cash[test])/(n-1)
   all.push({...log,cash:s.cash,ledger:s.ledger})
  }
  reports.push(report)
 }
}
for(const [x,y] of [[450,300],[270,200],[600,450],[450,410]]){
 const s=start()
 Object.assign(s.cars[2],{x,y})
 const m=bot(s),r=play(s,m)
 examples.push({x,y,m,after:r.after})
}
// Chain against a corner with both teams.
const pack=start(4).cars.map((c,id)=>({...c,x:44+88*id,y:44}))
bounds(run(pack,{id:7,a:Math.PI,d:MAX}).cars)
const out={maxTicks,banks,contacts,reports,examples}
console.table(reports);console.log({...out,reports:undefined})
mkdirSync('.qa/valet',{recursive:true})
writeFileSync('.qa/valet/matches.json',JSON.stringify({out,all}))
