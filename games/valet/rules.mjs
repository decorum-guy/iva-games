export const W=900,H=600,R=44,Z=36,MAX=1450,Hz=120
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export const seat=i=>i>>1
export const actor=s=>(s.first+s.turn)%s.n
export const over=s=>s.turn===s.n*s.rounds
export function start(n=2,first=0){
 if(![2,3,4].includes(n))throw Error('roster')
 const sites=[[[210,220],[690,380]],[[200,200],[700,200],[450,490]],[[215,170],[685,430],[215,430],[685,170]]][n-2]
 const spawn=[[[90,100],[90,500]],[[810,500],[810,100]],[[330,540],[570,540]],[[570,60],[330,60]]]
 return {n,turn:0,first,rounds:[12,9,8][n-2],cash:Array(n).fill(0),scoring:2,receipts:[],
  spots:[[450,300],...sites].map(([x,y])=>({x,y,value:Math.min(3,n)})),
  cars:spawn.slice(0,n).flat().map(([x,y],id)=>({x,y,id,a:Math.atan2(300-y,450-x)})),ledger:[]}
}
export const owners=(s,cars=s.cars)=>s.spots.map(p=>cars.findIndex(c=>dist(c,p)<=Z))
export function aim(c,p,extra=0){
 return {id:c.id,a:Math.atan2(p.y-c.y,p.x-c.x),d:Math.min(MAX,Math.max(1,dist(c,p)+extra))}
}
export function legal(s,m){
 return !over(s)&&m&&typeof m==='object'&&!Array.isArray(m)&&(m.pass===true||
 (Number.isInteger(m.id)&&m.id>=0&&m.id<s.cars.length&&seat(m.id)===actor(s)
 &&Number.isFinite(m.a)&&Math.abs(m.a)<=Math.PI&&Number.isFinite(m.d)&&m.d>=1&&m.d<=MAX))
}
// One distance unit per board pixel. Integrate constant braking exactly to rest.
const brake=1080, step=1/Hz
export function run(cars,m,record=false){
 const b=cars.map(c=>({...c,u:0,v:0}))
 const hits=[],frames=[]
 if(!m.pass){
  const c=b[m.id],speed=Math.sqrt(2*brake*m.d)
  c.u=Math.cos(m.a)*speed;c.v=Math.sin(m.a)*speed;c.a=m.a
 }
 let ticks=0
 function hit(i,j,impulse){
  if(record&&impulse>0.01)hits.push({tick:ticks,i,j,impulse,at:{...b[i]},other:j>=0?{...b[j]}:null})
 }
 for(;ticks<480;ticks++){
  let moving=false
  for(const c of b){
   const v=Math.sqrt(c.u*c.u+c.v*c.v)
   if(!v)continue
   moving=true
   const dt=Math.min(step,v/brake),k=Math.max(0,1-brake*step/v)
   c.x+=c.u*dt*(1+k)/2;c.y+=c.v*dt*(1+k)/2
   c.u*=k;c.v*=k
  }
  if(!moving)break
  // Project interpenetration repeatedly, including packs at the rail.
  for(let iter=0;iter<512;iter++){
   let depth=0
   for(const c of b){
    for(let k=0;k<2;k++){
     const axis=k?'y':'x'
     const u=axis==='x'?'u':'v',edge=(axis==='x'?W:H)-R
     const x=Math.min(edge,Math.max(R,c[axis]))
     if(x===c[axis])continue
     depth=Math.max(depth,Math.abs(c[axis]-x))
     if((c[axis]-x)*c[u]>0){c[u]*=-.81;hit(c.id,-1,Math.abs(c[u]))}
     c[axis]=x
    }
    for(let i=0;i<c.id;i++){
     const p=b[i],dx=c.x-p.x,dy=c.y-p.y,l2=dx*dx+dy*dy
     if(l2>=4*R*R)continue
     const l=Math.sqrt(l2),x=dx/l,y=dy/l,d=R-l/2
     depth=Math.max(depth,2*d)
     c.x+=d*x;c.y+=d*y;p.x-=d*x;p.y-=d*y
     const j=((p.u-c.u)*x+(p.v-c.v)*y)*.75
     if(j<=0)continue
     c.u+=j*x;c.v+=j*y;p.u-=j*x;p.v-=j*y
     hit(c.id===m.id?c.id:i,c.id===m.id?i:c.id,j)
    }
   }
   if(depth<.00001)break
  }
  if(record)frames.push(b.map(c=>({...c})))
 }
 if(ticks===480)throw Error('motion exceeded bound')
 return {cars:b.map(({x,y,id,a})=>({x,y,id,a})),hits,frames,ticks}
}
export function forecast(s,m){
 const {frames,hits,cars}=run(s.cars,m,true)
 const ghost=run([{...s.cars[m.id],id:0}],{...m,id:0}).cars[0]
 return {ghost,contact:hits[0],path:frames.slice(0,hits[0]?.tick).map(f=>f[m.id]),cars}
}
export function play(s,m,revision=s.turn,record=false){
 if(revision!==s.turn||!legal(s,m))throw Error('invalid turn')
 const motion=run(s.cars,m,record),turn=s.turn+1
 const next={...s,cars:motion.cars,turn}
 const before=owners(s),after=owners(next)
 // Only the active valet collects. Prices change after payment, never before.
 const player=actor(s),paid=Array(s.n).fill(0),items=[]
 next.spots=s.spots.map((p,i)=>{
  const id=after[i],claimed=id>=0&&seat(id)===player
  if(claimed){
   paid[player]+=p.value
   items.push({spot:i,car:id%2+1,value:p.value})
  }
  return {...p,value:claimed?1:Math.min(5,p.value+1)}
 })
 next.cash=s.cash.map((v,i)=>v+paid[i])
 const index=Math.floor(s.turn/s.n)
 next.ledger=s.ledger.slice()
 const row=next.ledger[index]?.slice()??Array(s.n).fill(null)
 row[player]=paid[player]
 next.ledger[index]=row
 next.receipts=[...s.receipts,{turn,player,items,pass:!!m.pass}]
 return {next,motion,before,after,paid}
}
export function lesson(stage=0){
 const s=start(2,1)
 s.turn=1
 Object.assign(s.cars[2],{x:450,y:300})
 Object.assign(s.cars[0],{x:650,y:328})
 if(stage===1){
  Object.assign(s.cars[1],{x:415,y:485})
  Object.assign(s.cars[2],{x:210,y:220})
 }
 s.spots[0].value=5
 s.spots[1].value=4
 return s
}
export const winners=s=>s.cash.flatMap((v,i)=>v===Math.max(...s.cash)?[i]:[])
export function bot(s,strategy='smart',noise=()=>.5){
 const me=actor(s),mine=s.cars.slice(2*me,2*me+2)
 let best={pass:true},score=-Infinity
 if(strategy==='stay')return best
 if(strategy==='max'){
  const p=s.spots.reduce((a,b)=>a.value>=b.value?a:b)
  return aim(mine.sort((a,b)=>dist(a,p)-dist(b,p))[0],p)
 }
 function consider(m){
  const result=run(s.cars,m)
  let value=m.pass?0:-.02-m.d/50000
  owners(s,result.cars).forEach((id,i)=>{
   if(id<0)return
   const p=s.spots[i],who=seat(id)
   value+=who===me?p.value+.17-.09*dist(result.cars[id],p)/Z:
    -p.value*(.62+Math.min(.33,Math.max(0,s.cash[who]-s.cash[me])*.025))
  })
  value+=noise()*.08
  if(value>score){score=value;best=m}
 }
 consider(best)
 for(const c of mine)for(const p of s.spots){
  if(dist(c,p)<=Z)continue
  for(const extra of [0,100,440,990,1300])consider(aim(c,p,extra))
  for(const side of [-26,26]){
   const a=aim(c,p),angle=a.a+side/dist(c,p);a.a=Math.atan2(Math.sin(angle),Math.cos(angle));a.d=Math.min(MAX,a.d+115)
   consider(a)
  }
 }
 return best
}
