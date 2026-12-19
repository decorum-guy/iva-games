// SI units. s is chainage on the quay baseline. x is positive to the right.
export const H=1/120, RAMP=1100, HALF=2.12, LIMIT=42, WIDTH=3.9
export const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const bend=60+84*Math.PI/2, loop=490+90*Math.PI
export function frame(s:number) {
 const a=clamp((s-60)/84,0,Math.PI/2), b=clamp((s-490)/90,0,Math.PI)
 return {X:84*(1-Math.cos(a))+clamp(s-bend,0,490-bend)+90*Math.sin(b)-Math.max(0,s-loop),
 Z:-Math.min(s,60)-84*Math.sin(a)-90*(1-Math.cos(b)),yaw:a-b,
 k:s>60&&s<bend?1/84:s>490&&s<loop?-1/90:0}
}
export function height(s:number,x:number) {
 const bank=.035*Math.sin(s*.031)*(1-smooth((s-780)/130))
 return 2+5*(1-smooth(s/185))+.85*Math.sin((s-160)*.018)*smooth((s-160)/90)*(1-smooth((s-760)/165))+bank*x*(1-zone(s,210,490,28))+.32*clamp((s-RAMP)/12)
}
export function point(s:number,x:number,y=0){
 const f=frame(s)
 return {x:f.X+x*Math.cos(f.yaw),z:f.Z+x*Math.sin(f.yaw),y:height(s,x)+y}
}
export const zone=(s:number,a:number,b:number,w:number)=>smooth((s-a+w)/w)*smooth((b+w-s)/w)
export const fork=(s:number)=>Math.sin(clamp((s-220)/260)*Math.PI)**2
export const middle=(s:number,dry:boolean)=>(dry?54:-18)*fork(s)
export const width=(s:number)=>7-3.1*smooth((s-985)/100)
export const tunnel=(s:number)=>zone(s,552,644,18)
export function water(s:number,x:number){
 const d=x-middle(s,false)
 const wet=zone(s,287,421,17)*smooth((7-Math.abs(d))/.6)
 const pool=zone(s,91,122,6)*smooth((2.7-Math.abs(x+2.8))/.35)
 const patch=zone(s,893,948,7)*smooth((1.9-Math.abs(x-2.4))/.35)
 return Math.max(pool,patch,wet*(.68+.32*Math.sin(s*.31+x)*Math.sin(s*.24-x)))
}
export const axles=[ [1.31,-.8],[1.31,.8],[-1.31,-.8],[-1.31,.8] ]
export function wheel(s:number,x:number,angle:number,[l,d]:number[]){
 const at=s+l*Math.cos(angle)-d*Math.sin(angle), side=x+l*Math.sin(angle)+d*Math.cos(angle)
 return {s:at,x:side,h:height(at,side),wet:water(at,side)}
}
export function start(){
 return {s:0,x:0,t:0,v:0,side:0,yaw:0,steer:0,rpm:950,gear:1,nextGear:1,shift:0,load:0,spin:0,slip:0,
  brake:false,roll:0,pitch:0,hit:0,touch:0,impacts:0,joints:0,left:0,right:0,wet:[0,0,0,0],
  fork:0,split:0,result:0,finish:0,metal:0,warning:false}
}
export type State=ReturnType<typeof start>
export type Input={gas:boolean,brake:boolean,turn:number}
// Safety interlock. A stopped car straddling the lip keeps the actuator off.
export const rampAngle=(q:State,elapsed:number)=>q.result<0&&q.s<RAMP-2.4?smooth((elapsed-.23)/2.55):0
export const crossing=(a:number,b:number,mark:number)=>a<mark&&b>=mark?(mark-a)/(b-a):null
export const rear=(s:number,yaw:number)=>s-(HALF*Math.cos(yaw)+.99*Math.abs(Math.sin(yaw)))
export function finishTime(prev:number,next:number,t:number,x:number,yaw:number,prevX=x,prevYaw=yaw){
 const f=crossing(rear(prev,prevYaw),rear(next,yaw),RAMP)
 if(f===null||next<=prev)return 0
 const angle=mix(prevYaw,yaw,f)
 const edge=Math.abs(mix(prevX,x,f))+.99*Math.cos(angle)+HALF*Math.abs(Math.sin(angle))
 if(edge>WIDTH+1e-8||Math.abs(angle)>.24)return 0
 const when=t+H*f
 return when<=LIMIT+1e-9?Math.min(when,LIMIT):0
}
const gears=[0,517,346,248,193,157]
export function step(q:State,i:Input){
 if(q.result)return
 const {s,x,yaw,v}=q, k=frame(s).k
 const supports=axles.map(a=>wheel(s,x,yaw,a))
 q.wet=supports.map(w=>w.wet)
 q.left=(q.wet[0]+q.wet[2])/2;q.right=(q.wet[1]+q.wet[3])/2
 const wet=(q.left+q.right)/2
 q.steer=mix(q.steer,clamp(i.turn,-1,1),H*(i.turn?8:11))
 q.brake=i.brake
 q.shift=Math.max(0,q.shift-H)
 if(!q.shift&&((q.rpm>6350&&q.gear<5)||(q.rpm<3350&&q.gear>1))){
   q.nextGear=q.gear+(q.rpm>6350?1:-1)
   q.shift=.24
 }
 if(q.shift>.13&&q.shift-H<=.13)q.gear=q.nextGear
 const clutch=q.shift?clamp(1-q.shift/.13):1
 q.load=mix(q.load,Number(i.gas&&!i.brake)*clutch,H*24)
 const slip=q.load*(.04+.26*wet)*clamp((18-v)/9+Math.abs(q.steer)*wet)
 q.rpm=mix(q.rpm,clamp(Math.max(950+q.load*1400,v*(1+slip)*gears[q.gear]),950,7050),H*19)
 const torque=1-.22*((q.rpm-4150)/3300)**2
 const acc=q.load*torque*(7.1-.072*v)*(1-.26*wet)-.83-.00355*v*v-(i.brake?11-4*wet:0)
 q.v=clamp(v+H*acc,0,34)
 q.spin+=H*v*(1+slip)/.34
 // Arcade heading assistance follows some curvature, never selects a branch.
 const dry=q.fork===1||(!q.fork&&x>1)
 const slope=(middle(s+1,dry)-middle(s-1,dry))*.5
 const curve=middle(s+1,dry)+middle(s-1,dry)-2*middle(s,dry)
 const steer=q.steer*Math.min(.64*v,10.8)
 const grip=1-wet*(.39+.36*q.load)
 const drift=(k+curve)*v*v*(.22+.47*wet*q.load)
 const target=steer+slope*v*.88-drift+(q.left-q.right)*q.load
 q.side+=clamp((target-q.side)*H*5*grip,-H*25*grip,H*25*grip)
 q.side=clamp(q.side,-v*.85,v*.85)
 const moving=Math.atan2(q.side,Math.max(2,v))
 q.slip=clamp(Math.abs(q.side-target)*.095+slip)
 q.yaw=mix(yaw,moving+clamp((target-q.side)*.027,-.24,.24)*clamp(v/8),H*10)
 q.pitch=mix(q.pitch,acc*.004,H*8)
 q.roll=mix(q.roll,-clamp((k+curve)*v*v*.003+q.steer*.046,-.085,.085),H*7)
 q.hit=Math.max(0,q.hit-H*3)
 q.s+=H*Math.sqrt(Math.max(0,v*v-q.side*q.side))/(1-k*x)
 q.x+=H*q.side
 if(!q.fork&&q.s>=255)q.fork=q.x>3?1:-1
 const w=width(q.s), a=middle(q.s,false), b=middle(q.s,true)
 const gap=b-a>2*w
 const branch=q.fork===1
 const low=gap&&branch?b-w:a-w,high=gap&&!branch?a+w:b+w
 const extent=.99*Math.cos(q.yaw)+HALF*Math.abs(Math.sin(q.yaw))
 const touch=q.x<low+extent?-1:q.x>high-extent?1:0
 if(touch){
   q.x=touch<0?low+extent:high-extent
   if(q.touch!==touch){
     q.impacts++;q.hit=1;q.v*=.56
   }
   q.side=slope*q.v-touch*1.3
   q.yaw=Math.atan(slope)*.8
   q.v*=1-H*.82
 }else if(q.x>low+extent+.32&&q.x<high-extent-.32)q.touch=0
 if(touch)q.touch=touch
 if(!q.split&&q.s>=480)q.split=q.t
 for(const mark of [210,490,797,982,RAMP,RAMP+6]){
   for(const axle of [1.31,-1.31]){
     if(crossing(s+axle*Math.cos(yaw),q.s+axle*Math.cos(q.yaw),mark)!==null)q.joints++
   }
 }
 // The metal lip is a forward-only gate. A skewed car stops outside it.
 if(s<RAMP-HALF&&q.s>=RAMP-HALF&&Math.abs(q.yaw)>.24){
   q.s=RAMP-HALF-.001;q.v=0;q.side=0;q.yaw=0;q.hit=1;q.impacts++
 }
 q.metal=clamp((q.s-RAMP+1.31)/2.62)
 q.warning=q.t+H>=LIMIT-5
 q.finish=finishTime(s,q.s,q.t,q.x,q.yaw,x,yaw)
 q.t+=H
 if(q.finish)q.result=1
 else if(q.t>=LIMIT-1e-9||rear(q.s,q.yaw)>=RAMP)q.result=-1
}
