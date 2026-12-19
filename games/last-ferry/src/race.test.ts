import {describe, expect, it} from 'vitest'
import {H, HALF, LIMIT, RAMP, WIDTH, crossing, finishTime, frame, middle, rampAngle, start, step, wheel, axles, type State} from './race'
import {Motor,signal} from './sound'

// Steering samples every 100 ms. No portal, renderer, storage or audio device.
const gas={gas:true,brake:false,turn:0}
function attempt(route='wet',fps=60,drop=false,delay=0){
 const q=start()
 let tick=0,elapsed=0,controls=gas
 while(!q.result && tick<5300){
   elapsed+=drop&&tick===720?.2:1/fps
   while(elapsed>=H-1e-10&&!q.result){
     if(tick%12===0){
       const {s,v,x,side}=q
       const aim=(middle(s+10,route==='dry')-x)*1.5+frame(s+4).k*v*v*.23-side*.5
       let turn=aim>1?1:aim< -1?-1:0
       if(s<=47||tick<delay*120||route==='blind')turn=0
       if(route==='miss'&&s>=294&&s<323)turn=1
       controls={...gas,turn}
     }
     step(q,controls)
     elapsed-=H;tick++
   }
 }
 return q
}

describe('The quay',()=>{
 it('rewards a clean shortcut, but the outside beats a mistake',()=>{
   const wet=attempt(),dry=attempt('dry'),miss=attempt('miss'),blind=attempt('blind')
   expect([wet.fork,dry.fork,miss.fork]).toEqual([-1,1,-1])
   expect([wet.result,dry.result,miss.result,blind.result]).toEqual([1,1,1,-1])
   expect(wet.finish).toBeLessThan(dry.finish)
   expect(dry.finish).toBeLessThan(miss.finish)
   expect([wet.impacts,dry.impacts,miss.impacts]).toEqual([0,0,1])
   expect(wet.joints).toBe(10)
 })
 it('keeps controls, collisions, axle strikes and finish identical over a dropped frame',()=>{
   const expected=attempt('miss',120)
   for(const fps of [30,60,120])for(const drop of [true,false]){
     expect(attempt('miss',fps,drop)).toEqual(expected)
   }
 })
 it('brackets the last clean first turn at 100 ms resolution',()=>{
   expect(attempt('wet',60,false,7.4).impacts).toBe(0)
   expect(attempt('wet',60,false,7.5).impacts).toBeGreaterThan(0)
 })
 it('sweeps a thin seam once even if no frame lands on it',()=>{
   for(let i=1;i<=100;i++)expect(crossing(-i/400,(100-i)/400,0)).toBeCloseTo(i/100)
   expect(crossing(0,.2,0)).toBeNull()
   expect(crossing(.2,-.1,0)).toBeNull()
 })
 it('separates the two shoulders, the wheel heights and dry contact',()=>{
   for(const [s,x,left,right] of [[102,0,1,0],[905,.3,0,1],[905,-2,0,0]]){
     const q={...start(),s,x,v:16}
     step(q,gas)
     expect([q.left,q.right]).toEqual([left,right])
     expect(q.wet).toEqual([left,right,left,right])
     expect([signal(q).left,signal(q).right]).toEqual([left,right])
   }
   expect(wheel(45,0,0,axles[0]).h).toBeLessThan(wheel(45,0,0,axles[1]).h)
   expect(wheel(RAMP,0,0,axles[0]).h).toBeGreaterThan(wheel(RAMP,0,0,axles[2]).h)
 })
 it('counts one oblique impact until separation, then rearms',()=>{
   const q={...start(),s:10,v:22,x:5.98,yaw:.14,side:3}
   const push=()=>step(q,{...gas,turn:1})
   push()
   expect(q.impacts).toBe(1)
   for(let n=0;n<20;n++)push()
   expect(q.impacts).toBe(1)
   for(let n=0;n<60;n++)step(q,{...gas,turn:-1})
   expect(q.touch).toBe(0)
   for(let n=0;n<180&&q.impacts<2;n++)push()
   expect(q.impacts).toBe(2)
   expect(start().touch).toBe(0)
 })
 it('allows the last instant with full clearance and forward travel only',()=>{
   const lip=RAMP+HALF
   for(const shift of [-1,0,1]){
     const t=LIMIT+(shift-1)*H
     expect(finishTime(lip-.1,lip,t,0,0)).toBeCloseTo(shift===1?0:LIMIT+shift*H,8)
   }
   expect(finishTime(lip+.1,lip-.1,10,0,0)).toBe(0)
   expect(finishTime(lip-.1,lip+.1,10,WIDTH-.98,0)).toBe(0)
   expect(finishTime(lip-.1,lip+.4,10,0,.26)).toBe(0)
   expect(finishTime(lip-.1,lip+.1,10,0,0)).toBeCloseTo(10+H/2)
 })
 it('interlocks the ramp when a late car straddles the lip',()=>{
   const q={...start(),s:RAMP,v:19,t:LIMIT-H}
   step(q,gas)
   expect(q.result).toBe(-1)
   expect(rampAngle(q,3)).toBe(0)
   expect(rampAngle({...q,s:RAMP-5},3)).toBe(1)
   const last={...q}
   step(q,gas)
   expect(q).toEqual(last)
 })
 it('waits for the rear corner on an oblique approach, then admits the car',()=>{
   const q={...start(),s:1102.05,v:24,side:4.5,yaw:.18,gear:4,rpm:4600,t:40}
   step(q,gas)
   expect(q.result).toBe(0)
   step(q,gas)
   expect(q.result).toBe(1)
   expect(q.finish).toBeGreaterThan(40+H)
   expect(q.finish).toBeLessThan(40+2*H)
 })
 it('rejects a last-second swerve at the rear crossing even with time left',()=>{
   const q={...start(),s:1102.28,v:24,side:7,yaw:.3,gear:4,rpm:4600,t:40}
   step(q,gas)
   expect(q.result).toBe(-1)
   expect(q.finish).toBe(0)
   expect(rampAngle(q,3)).toBe(0)
 })
})

describe('Inline four, 720 degrees',()=>{
 it.each([44100,48000,96000])('preserves exact counts and order at %i Hz',sr=>{
   for(const rpm of [3000,6000]){
     const m=new Motor(),q=signal({...start(),rpm,load:1}),order:number[]=[]
     const a=new Float32Array(sr),b=a.slice()
     for(let j=0;j<sr;j+=128){
       const old=m.fires
       m.render(a.subarray(j,j+128),b.subarray(j,j+128),sr,q)
       if(m.fires>old)order.push(m.cylinder)
     }
     expect(m.fires).toBe(rpm/30)
     expect(m.exhausts).toBe(m.fires)
     expect(order.slice(0,4)).toEqual([3,4,2,1])
     expect(a.every(x=>Number.isFinite(x)&&Math.abs(x)<1)).toBe(true)
   }
 })
 it('integrates a changing RPM across the audio block',()=>{
   const m=new Motor(),a=new Float32Array(128)
   m.previous=signal({...start(),rpm:3000})
   m.render(a,a.slice(),48000,signal({...start(),rpm:6000}))
   expect(m.phase).toBeCloseTo(6*4500*128/48000)
 })
 it('moves the spray to the contacting side and releases the gallery tail',()=>{
   const m=new Motor()
   function level(changes:Partial<State>){
     const a=new Float32Array(24000),b=a.slice()
     m.render(a,b,48000,signal({...start(),v:28,rpm:3000,...changes}))
     return a.reduce((sum,x,i)=>sum+x*x-b[i]*b[i],0)
   }
   expect(level({left:1})).toBeGreaterThan(0)
   expect(level({right:1})).toBeLessThan(0)
   level({s:610});expect(m.room).toBeGreaterThan(.95)
   level({s:732});expect(m.room).toBeLessThan(.05)
 })
})
