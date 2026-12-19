import {clamp,tunnel,LIMIT,rampAngle,type State} from './race'
export function signal(q:State,exit=0){
 const actuator=rampAngle(q,exit)
 const stopped=q.result!==0
 return {rpm:stopped?950:q.rpm,load:stopped?0:q.load,actuator:4*actuator*(1-actuator),wind:Math.hypot(q.v+2,q.side-3)/36,speed:stopped?0:q.v/34,skid:q.slip,
 left:q.left,right:q.right,metal:q.metal,tunnel:tunnel(q.s),rub:Number(!!q.touch),hits:q.impacts,
 joints:q.joints,horn:!stopped&&q.warning&&q.t<LIMIT-3.1?clamp((q.s-700)/420,.28):0,result:q.result}
}
export type Signal=ReturnType<typeof signal>
const order=[1,3,4,2], branches=[.92,.73,.79,.89]
const tau=Math.PI*2
// One stateful kernel for the audio thread and offline rendering. Four unequal
// runners into one collector. Blowdown starts 138 crank degrees after firing.
export class Motor {
 phase=0; fires=0; exhausts=0; cylinder=0; seed=2749; index=0; clock=0
 previous?:Signal
 pulses=new Float32Array(2048)
 echo=new Float32Array(8192)
 air=0;mechanic=0;pipe=0;inlet=0;tail=0;knock=0;bang=0;hiss=0;horn=0;end=0
 drive=0;body=0;res=0;body2=0;res2=0;lp=0;wash=0;wetL=0;wetR=0;room=0
 render(l:Float32Array,r:Float32Array,sr:number,b:Signal,raw=false){
 const a=this.previous??b
 if(a.hits!==b.hits)this.bang=.7
 if(a.joints!==b.joints)this.knock=.51
 if(a.result!==b.result&&b.result)this.end=1
 const k=1/sr, c=2*Math.sin(Math.PI*147*k),d=2*Math.sin(Math.PI*385*k)
 for(let i=0;i<l.length;i++){
 const u=(i+.5)/l.length
 const rpm=a.rpm+(b.rpm-a.rpm)*u
 const load=this.drive+=(b.load-this.drive)*Math.min(1,k*90)
 const p=this.phase, next=p+rpm*6*k
 const j=this.index++,t=this.clock+=k
 this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
 const n=this.seed/2147483648-1
 const slot=Math.floor(p/180)
 if(Math.floor(next/180)>slot){
 this.cylinder=order[(slot+1)%4];this.fires++
 this.mechanic+=.28+load*.3
 }
 if(p-slot*180<138&&next-slot*180>=138){
 const cyl=order[slot]-1
 this.exhausts++
 const offset=branches[cyl]/510*sr
 this.pulses[(j+Math.round(offset))&2047]+=(.18+load*.79)*(1+n*.045+cyl*.023)
 }
 this.phase=next%720
 this.pipe+=this.pulses[j&2047];this.pulses[j&2047]=0
 this.pipe*=1-k*(610+730*load)
 this.tail+=(this.pipe-this.tail)*k*3900
 // Valve lift over the intake stroke. Compression damps the preceding intake.
 let suction=0
 for(let h=0;h<4;h++){
 const angle=(p+720-180*h)%720
 if(angle>=360&&angle<540)suction+=Math.sin((angle-360)*Math.PI/180)*(1+order[h]*.04)
 if(angle>=540)this.inlet*=1-k*45
 }
 this.inlet+=k*2900*(suction*(.18+.82*load)*(.25+.24*n)-this.inlet)
 this.mechanic*=1-k*920
 this.lp+=k*7600*(this.mechanic*(.3+n*.6)-this.lp)
 this.body+=c*this.res
 this.res+=c*(this.tail-this.body-.36*this.res)
 this.body2+=d*this.res2
 this.res2+=d*(this.tail+this.inlet-this.body2-.29*this.res2)
 const engine=.55*this.res+(.14+load*.33)*this.res2+this.lp*.36
 this.hiss+=(n-this.hiss)*k*10200
 this.air+=(n-this.air)*k*850
 this.knock*=1-k*27;this.bang*=1-k*13;this.end*=1-k*2.1
 this.horn+=(b.horn-this.horn)*k*16
 this.room+=(b.tunnel-this.room)*k*9
 this.wetL+=(b.left-this.wetL)*k*52;this.wetR+=(b.right-this.wetR)*k*52
 this.wash+=(this.hiss-this.wash)*k*13900
 const water=(.81*this.wash+.12*this.hiss)*b.speed
 const sea=this.air*.046*(1+Math.sin(t*1.95))
 const boat=this.horn*(.29*Math.sin(tau*131*t)+.19*Math.sin(tau*196*t)+.1*Math.sin(tau*264*t))
 const hit=this.knock*(.38*Math.sin(tau*t*658)+this.hiss)+this.bang*(this.air+this.hiss)
 const end=this.end*.22*Math.sin(tau*t*(b.result>0?523:155))+(b.result<0?.05*Math.sin(tau*t*87)*this.end:0)
 const drive=b.actuator*(.096*Math.sin(tau*81*t)+.058*Math.sin(tau*321*t)+.12*this.hiss)
 const f=drive+engine*(.81-.27*this.horn)+this.air*b.wind*.34+this.hiss*b.speed*(.079+.37*b.skid+.21*b.rub+.16*b.metal)+sea+hit+boat+end
 const early=this.echo[(j-Math.round(sr*.047))&8191],late=this.echo[(j-Math.round(sr*.078))&8191]
 this.echo[j&8191]=f+late*.48
 l[i]=raw?this.tail:Math.tanh(.79*(f+early*this.room*.57+water*(this.wetL+.14*this.wetR)))
 r[i]=raw?this.tail:Math.tanh(.79*(f+late*this.room*.57+water*(this.wetR+.14*this.wetL)))
 }
 this.previous=b
 }
}
