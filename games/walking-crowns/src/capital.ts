import { Vector3, type Matrix4 } from 'three';
import { Batches, pi, pivot, unit } from './atelier';
import { gilt, parchment, type InView } from './folk';
import { HZ, parade, type Point, type Valley } from './model';
import { point } from './geometry';
import { GAP, LINE, gates, ramparts } from './valley';

const brick=[0xffdd9b,0xffd185,0xf5c181,0xffdb9c,0xffe6ad];
const band=0xa25933, dark=0x293950, royal=0x207486;
const sea=[0x14798a,0x299e9c,0x155571];
const garnet=[0xc63c30,0xf07339,0x9d2939];
const lilac=[0x5746ad,0x8271c3,0x382978];

function wall(q:Batches,root:Matrix4,span:number,amount:number) {
  const size=Math.ceil(span/1.26),width=span/size;
  for(let i=0;i<size;i++){
    const x=(i+.5-size/2)*width;
    for(let j=0;j<3;j++)
      q.put('round',brick[(i+2*j)%5],x,(.254+j*.404)*amount,0,width-.004,.44*amount,1.038,0,0,0,root);
    q.put('round',0x2d8192,x,1.453*amount,0,width-.027,.214*amount,1.126,0,0,0,root);
    q.put('round',0x1e526c,x,1.62*amount,0,width*.501,.325*amount,.828,0,0,0,root);
    q.put('round',0x418fa0,x,1.779*amount,0,width*.539,.117*amount,.9,0,0,0,root);
    if(i%3===1){
      q.put('round',royal,x,1.133*amount,.566,.572,.82*amount,.067,0,0,0,root);
      q.put('round',royal,x,.733*amount,.566,.402,.402*amount,.058,0,0,pi/4,root);
      q.put('round',gilt,x,1.078*amount,.624,.211,.211*amount,.046,0,0,pi/4,root);
    }
  }
  q.put('box',band,0,.129*amount,0,span,.213*amount,1.16,0,0,0,root);
  q.put('box',0xe58836,0,1.332*amount,0,span,.161*amount,1.179,0,0,0,root);
  q.put('box',gilt,0,1.404*amount,0,span,.071*amount,1.207,0,0,0,root);
}

function turret(q:Batches,root:Matrix4,gate:number,s:number,now:number,night:boolean) {
  const c=[sea,garnet,lilac][gate];
  q.put('post',band,0,.238,0,1.594,.519,1.594,0,0,0,root);
  q.put('post',0xffdc99,0,1.287,0,1.382,2.273,1.382,0,0,0,root);
  for (const y of [.349,.641,2.089,2.418]) {
    q.put('post',y<1?0xf9ac51:c[2],0,y,0,1.518,.14,1.518,0,0,0,root);
    q.put('post',gilt,0,y+.031,0,1.533,.05,1.533,0,0,0,root);
  }
  for(const a of [-pi*.5,0,pi*.5,pi]) {
    const t=pivot(0,1.457,0,0,a,0,root);
    q.put('round',band,0,-.121,.667,.435,.774,.131,0,0,0,t);
    q.put('ball',band,0,.211,.667,.443,.493,.152,0,0,0,t);
    q.put('round',dark,0,-.081,.731,.297,.623,.086,0,0,0,t);
    q.put('ball',dark,0,.211,.73,.302,.317,.09,0,0,0,t);
    q.put('lit',night?0xffef6f:0xffbb33,0,.008,.771,.138,.429,.026,0,0,0,t);
    q.put('round',gilt,0,-.412,.758,.492,.122,.203,0,0,0,t);
    if(night)q.put('flare',0xffc442,0,0,.849,1.37,1.331,1,0,0,0,t);
  }
  q.put('post',c[2],0,2.519,0,1.834,.218,1.834,0,0,0,root);
  q.put('post',gilt,0,2.651,0,1.866,.067,1.866,0,0,0,root);
  for(let i=0;i<3;i++){
    const w=2.035-i*.472;
    q.put('cone',c[i%2],0,3.126+.351*i,0,w,1.054,w,0,i*pi*.1,0,root);
    q.put('post',c[2],0,2.653+i*.351,0,w*.949,.108,w*.949,0,0,0,root);
  }
  q.put('post',band,0,4.186,0,.085,1.135,.085,0,0,0,root);
  q.put('ball',gilt,0,4.213,0,.252,.252,.252,0,0,0,root);
  q.put('ball',gilt,0,4.785,0,.152,.162,.152,0,0,0,root);
  q.put('round',c[0],s*.34,4.536,0,.694,.361,.056,.063*Math.sin(now*4),s*.296,-s*.079,root);
  q.put('round',gilt,s*.312,4.536,0,.145,.145,.15,0,0,pi*.25,root);
}
function arcade(q:Batches,root:Matrix4,gate:number,gap:number) {
  const c=[sea,garnet,lilac][gate];
  for(const s of [-1,1]) {
    // When a house is about to pass, both halves fold back. The gold
    // threshold remains visible from the street and from inside the plaza.
    const rib=pivot(s*(GAP+.078),2.291,0,0,-s*gap*1.468,0,root);
    let last = new Vector3();
    for(let i=1;i<=6;i++){
      const n=i/6;
      const next=new Vector3(-s*(GAP+.078)*n,1.13*Math.sqrt(1-(1-n)**2),0);
      const mid=new Vector3().copy(last).lerp(next,.5);
      const r=Math.atan2(next.y-last.y,next.x-last.x);
      const len=next.distanceTo(last)+.027;
      q.put('round',c[2],mid.x,mid.y,0,len,.428,.442,0,0,r,rib);
      q.put('round',c[0],mid.x,mid.y+.168,0,len+.044,.202,.659,0,0,r,rib);
      q.put('box',gilt,mid.x,mid.y-.132,0,len+.025,.081,.48,0,0,r,rib);
      if(i%2===0)q.put('round',parchment,mid.x,mid.y,.25,.135,.135,.074,0,0,pi/4,rib);
      last=next;
    }
  }
  if(gap<.957){
    const stamp=pivot(0,3.556,-gap*2.7,-.394,0,0,root);
    const scale=1-gap;
    stamp.scale(new Vector3(scale,scale,scale));
    q.put('post',0x954124,0,0,0,1.258,.496,1.258,pi/2,0,0,stamp);
    q.put('post',gilt,0,0,0,1.149,.606,1.149,pi/2,0,0,stamp);
    q.put('post',c[2],0,0,0,.964,.646,.964,pi/2,0,0,stamp);
    q.put('Carousel',0xffdb79,0,-.216,.366,.839,.878,.72,-.193,.111,0,stamp);
  }
}

function shutter(houses:Point[],x:number,z:number,half:number) {
  let clear=1;
  for(const h of houses) {
    if(h.z>z+.15||Math.abs(h.x-x)>half+1.29) continue;
    const d=Math.hypot(Math.max(0,Math.abs(h.x-x)-half),h.z-z);
    clear=Math.min(clear,unit((d-1.11)/2.06));
  }
  return .166+.834*clear;
}

export function capital(q:Batches,w:Valley,at:number,reduced:boolean,visible:InView) {
  if (!visible(point(0,-16),18))return;
  const houses=w.streets.flatMap(s=>s.row);
  const fair=parade(w);
  const now=at/HZ;
  for(const b of ramparts(fair)){
    const x=(b.left+b.right)/2, z=(b.top+b.bottom)/2;
    const wide=b.right-b.left, deep=b.bottom-b.top;
    if(!visible(point(x,z),Math.max(wide,deep)*.5+3))continue;
    const amount=shutter(houses,x,z,wide/2);
    wall(q,pivot(x,0,z,0,wide>deep?0:pi/2), Math.max(wide,deep),amount);
  }
  for(let gate=0;gate<(fair?3:2);gate++){
    const x=gates[gate];
    if(!visible(point(x,LINE),5))continue;
    const arch=pivot(x,0,LINE-.433);
    let gap=0;
    for(const h of houses) {
      if(Math.abs(h.x-x)<=GAP+1)gap=Math.max(gap,unit((6.3-Math.abs(h.z-LINE+.64))/3));
    }
    for(const s of [-1,1]) {
      const collar=GAP+(gate===2 ? .272:.637);
      const tower=pivot(s*collar,0,gate===2?-.681:0,0,0,0,arch);
      const size=gate===2 ? .763:1;
      tower.scale(new Vector3(size,size*shutter(houses,x+s*collar,LINE,.718),size));
      turret(q,tower,gate,s,reduced?0:now,w.round===4);
      q.put('shadow',0x702d1b,s*collar,.018,0,3.373,1,3.117,0,0,0,arch);
      q.put('post',0xd88a32,s*GAP,.254,.486,.19,.542,.19,0,0,0,arch);
      q.put('spark',0xfff9aa,s*GAP,.541,.486,.2,.2,.2,0,0,0,arch);
    }
    arcade(q,arch,gate,gap);
    q.put('box',0xae5420,x,.011,LINE,2*GAP,.032,.32);
    q.put('lit',0xffbb14,x,.034,LINE,2*GAP,.029,.21);
    q.put('lit',0xfffbc3,x,.057,LINE,2*GAP,.023,.084);
    for(let i=-4;i<=4;i++) {
      const pulse=reduced?0:.052*Math.sin(6.78*now+.69*i);
      const k=.195+pulse;
      q.put('round',0xfffe96,i*.526,.065,.421,k,.073,k,0,pi/4,0,arch);
    }
  }
}
