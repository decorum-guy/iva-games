import assert from 'node:assert/strict'
import {start, play, seat, actor, bot, over, winners, aim, owners, lesson} from './rules.mjs'

// Reproduce a paid centre followed by a direct knock-out. The displaced
// car's owner keeps all previously earned points, even after a bank shot.
const clash=lesson()
clash.cash[1]=5
const shot={...aim(clash.cars[0],clash.cars[2]),d:1290}
const hit=play(clash,shot)
assert.deepEqual(hit.paid,[5,0])
assert.deepEqual(hit.next.cash,[5,5])
assert.equal(owners(hit.next)[0],0)
assert.equal(owners(hit.next)[1],2)
assert.deepEqual(hit.next.receipts.at(-1).items,[{spot:0,car:1,value:5}])
const parked=start()
Object.assign(parked.cars[0],{x:450,y:300})
Object.assign(parked.cars[1],{x:210,y:220})
parked.spots[1].value=3
assert.deepEqual(play(parked,{pass:true}).paid,[5,0])
assert.deepEqual(play(start(),{pass:true}).paid,[0,0])

for (const n of [2,3,4]) {
 let seed=109
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const points=Array(n).fill(0),win=points.slice()
 let games=0,parkedTurns=0,turns=0,ties=0
 for(let trial=0;trial<Math.ceil((n===2?80:36)/n);trial++)for(let first=0;first<n;first++){
  let s=start(n,first)
  while(!over(s)){
   const who=actor(s),m=bot(s,'smart',random)
   assert.equal(who,(first+s.turn)%n)
   const {next,after,paid}=play(s,m)
   const sum=after.reduce((v,id,i)=>v+(seat(id)===who?s.spots[i].value:0),0)
   if(sum)parkedTurns++
   turns++
   for(let p=0;p<n;p++){
    assert.equal(paid[p],p===who?sum:0)
    assert.equal(next.cash[p],s.cash[p]+paid[p])
    assert.equal(next.ledger.reduce((x,row)=>x+(row[p]??0),0),next.cash[p])
   }
   assert.equal(next.receipts.length,next.turn)
   assert.equal(next.receipts.at(-1).items.reduce((a,item)=>a+item.value,0),sum)
   assert.notEqual(actor(next),who)
   s=next
  }
  assert(s.ledger.every(line=>line.every(Number.isSafeInteger)))
  const leaders=winners(s)
  if(leaders.length>1)ties++
  for(let i=0;i<n;i++){
   const position=(i+n-first)%n
   points[position]+=s.cash[i]
   if(leaders.includes(i))win[position]+=1/leaders.length
  }
  games++
 }
 const average=column=>column.map(v=>Number((v/games).toFixed(4)))
 console.log(JSON.stringify({n,games,turns,parkedTurns,ties,score:average(points),winShare:average(win)}))
}
