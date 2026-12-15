import { Vector3 } from 'three';
import { type Batches, pi, pivot, tau, unit } from './atelier';
import { gilt, townhouse, type InView } from './folk';
import { dist2, length, point } from './geometry';
import { HZ, elapsed, parade, type Valley } from './model';
import { stalls } from './market';
import { flood, flow, paved, permanent, pools, rivers, terrain, winds, windy } from './valley';

const pine=0x215358, lacquer=0xb43232, ink=0x593533, gold=0xffc448;

function puffs(q:Batches,x:number,z:number,now:number) {
  const phase=now*1.76+x;
  for(let i=0;i<4;i++){
    const t=(phase+i*.25+128)%1;
    const dx=Math.cos(i*11.51), dz=Math.sin(i*11.51);
    const s=Math.sin(t*pi);
    const h=.68*(i%2 ? .61 : 1)*s;
    q.put('bead',0xec2851,x+dx*t*.716,h+.046,z+dz*t*.724,.202*s,.224*s,.198*s);
    q.put('spark',0xffd5a5,x+dx*t*.716-.028,h+.103,z+dz*t*.724,.074*s);
  }
}

function preserve(q:Batches,w:Valley,now:number,visible:InView) {
  const up=flood(w);
  for(const p of pools){
    if(!visible(p,11))continue;
    const sign=Math.sign(p.x);
    // Flat jam bubbles at rest. The expanding rings appear before the spill.
    for(let i=0;i<41;i++){
      const radius=.56+Math.sqrt(i/41)*7.4;
      const x=p.x+Math.cos(i*12.193)*radius;
      const z=p.z+Math.sin(i*12.193)*radius;
      const h=point(x,z);
      if(z<3.41||z>14.83||paved(w.layout,h)||!visible(h,1))continue;
      const t=(i*.39+now*.461)%1, a=Math.sin(t*pi);
      const s=(.16+.189*Math.sin(i)*Math.sin(i))*a;
      if(up) {
        q.put('ball',0xf64750,x,.018,z,s,s*.697,s*.979);
        q.put('spark',0xffcf9a,x-.067*s,s*.341,z+.183*s,.284*s,.141*s,.241*s);
        if(t>.622)q.put('loop',0xff8873,x,.022,z,.572*t,.543*t,.19,pi/2);
      }else if(i%3===0)q.put('loop',0xff785c,x,.014,z,1.9*t,1.83*t,.32,pi/2);
    }
    const x=p.x+sign*6.28,z=p.z-3.98;
    // A checkered jar leans over the bank. It has no collision.
    const tip=pivot(x,.56,z,.31,0,sign*(up?1.488:1.04));
    q.put('shadow',0x773530,x,.012,z,2.1,1,1.25);
    q.put('round',0x872741,0,0,0,1.041,.949,.896,0,0,0,tip);
    q.put('post',0xe93f4d,0,.04,0,1.142,.759,1.113,0,0,0,tip);
    q.put('post',0xffedb5,0,.085,0,1.16,.386,1.131,0,0,0,tip);
    for(let stripe=0;stripe<16;stripe++) {
      const row=pivot(0,0,0,0,stripe*pi/8,0,tip);
      for(let j=0;j<2;j++) {
        q.put('round',(stripe+j)%2?0xd72c3a:0xfff0cc,0,.193*j-.028,.563,.216,.186,.035,0,0,0,row);
      }
    }
    q.put('loop',0xff9d55,0,.488,0,.866,.856,1.854,pi/2,0,0,tip);
    q.put('post',0xaf1832,0,.466,0,.843,.08,.834,0,0,0,tip);
    q.put('post',0xffe6ae,x+sign*.865,.096,z+.837,1.03,.13,1.03,.03,0,.047);
    q.put('post',lacquer,x+sign*.865,.171,z+.837,1.01,.048,1.01,.03,0,.047);
    if(up)q.put('ball',0xdf2d47,x-sign*.676,.132,z,1.45,.681,.869);
    if(up)puffs(q,x-sign*.976,z,now);
  }
  if(!up)return;
  for(const s of w.streets)for(const h of s.row){
    if(!visible(h)||terrain(w,h,s.velocity)!==.75)continue;
    if(length(s.velocity)>.61)puffs(q,h.x,h.z,now+h.id);
    q.put('loop',0xff9673,h.x,.038,h.z,1.529,1.407,.64,pi/2);
  }
}

function vane(q:Batches,x:number,z:number,dir:number,now:number,low:number,alert:boolean) {
  const y=1.844*low;
  const root=pivot(x,y,z,0,dir>0?0:pi,.056*Math.sin(now*3+x));
  q.put('shadow',0x522825,x,.01,z,1.38,1,.778);
  q.put('post',pine,x,y*.49,z,.085,y,.085);
  q.put('post',gold,x,y*.218,z,.211,.09,.211);
  q.put('cone',pine,x,.25*low,z,.467,.57*low,.467);
  q.put('post',gold,x,y-.28*low,z,.226,.069,.226);
  const c=alert?0xff7532:0x18b2b2;
  q.put('round',lacquer,0,0,0,2.014,.141,.161,0,0,0,root);
  q.put('round',0xffd453,-.814,0,0,.535,.59*low,.094,0,0,0,root);
  q.put('round',c,-.747,.03,.004,.46,.437*low,.127,0,0,0,root);
  q.put('cone',0xffdb69,.791,0,.007,.737*low,.733,.624,-.09,0,-pi/2,root);
  q.put('ball',gilt,0,0,0,.319,.351,.32,0,0,0,root);
  q.put('spark',alert?0xff721d:0xfff9ba,0,.097,0,.211,.383,.211,0,0,0,root);
  const axle=pivot(-.291,.094,.133,dir*now*6.071,0,.305,root);
  for(let j=0;j<4;j++) {
    const blade=pivot(0,0,0,j*pi*.5,0,0,axle);
    q.put('round',j%2?c:0xffd05a,0,.262*low,0,.186,.467*low,.087,0,.761,.077,blade);
  }
}

function gusts(q:Batches,w:Valley,now:number,visible:InView) {
  const still=!windy(w);
  const warn=still||w.round===4&&elapsed(w)>=130*HZ&&elapsed(w)<140*HZ;
  winds.forEach((lane,i)=>{
    const dir=flow(w,i);
    for(let j=0;j<8;j++){
      const x=[-39,-29,-17,-3,3,17,29,39][j];
      const z=lane+2.035;
      if(!visible(point(x,z),2.6))continue;
      const low=w.streets.some(s=>s.row.some(h=>Math.abs(h.x-x)<1.76&&h.z<z+.21&&h.z>z-2.02));
      vane(q,x,z,dir,still?0:now,low ? .353 : 1,warn);
    }
    if(still)return;
    for(let j=0;j<57;j++){
      const x=dir*((j*17.53+now*7.37)%84-42);
      const z=lane+1.48*Math.sin(j*12.947+now*.971);
      if(!visible(point(x,z),2))continue;
      const a=unit(Math.sin(j*8.01+now*2.52));
      if(a<.05)continue;
      const y=.141+.19*Math.cos(j)**2;
      q.put('lit',warn?0xffb03f:0xffffcf,x,y,z,.82*a,.018,.037*a,0,.069);
      q.put('bead',j%2?0xffab22:0x78a438,x+dir*.59*a,y+.032,z,.206*a,.094*a,.188*a,now*8+j,j,now*5);
    }
  });
}

function lantern(q:Batches,w:Valley,x:number,z:number,y:number,now:number,index:number) {
  const flutter=Math.sin(1.962*now+x*3+z*.202);
  const flicker=.896+.105*flutter;
  const river=rivers.some(r=>Math.abs(r-z)<2.78);
  const hue=index%3===0?0xffb73b:index%3===1?0xff6c28:0xff4529;
  // Lanterns at the feet of a procession drift down to the bank.
  const gap=Math.min(...w.streets.map(s=>Math.min(...s.row.map(p=>dist2(p,point(x,z-.83))))));
  const size=unit(.468+gap*.104);
  const level=y*size+flutter*.147;
  const root=pivot(x+flutter*.136,level,z,.08*flutter,.402+now*.23,.095*flutter);
  root.scale(new Vector3(size,size,size));
  q.put('halo',hue,x,river ? -.502 : .071,z,6.81*flicker,1,5.576*flicker);
  q.put('halo',0xffb356,x,river ? -.497 : .079,z,3.376*flicker,1,3.153*flicker);
  if(river){
    for(let j=0;j<5;j++){
      const r=.37+.286*Math.sin(3.84*now+x*3+j);
      q.put('halo',hue,x+r*.367,-.547,z+.214*j,1.173*r,.019,.133);
    }
  }
  q.put('torch',hue,x,level,z,2.38*size*flicker,2.51*size*flicker,1,-.876);
  q.put('spark',hue,0,0,0,.747,.94,.748,0,0,0,root);
  for(let j=-1;j<2;j++) {
    const s=j===0 ? .779 : .691;
    q.put('spark',j?0xffbc47:0xffe071,0,j*.174,0,s,.268,s,0,0,0,root);
    q.put('loop',hue,0,(j-.5)*.177,0,s+.023,s+.023,.326,pi/2,0,0,root);
  }
  for(const side of [-1,1]){
    q.put('post',lacquer,0,side*.408,0,.501,.103,.501,0,0,0,root);
    q.put('post',gold,0,side*.454,0,.417,.047,.417,0,0,0,root);
    q.put('pole',0xde6334,side*.359,0,0,.026,.594,.051,0,0,0,root);
  }
  q.put('cone',gold,.039*flutter,-.665,0,.151,.353,.152,0,0,.152*flutter,root);
  q.put('spark',0xffed76,.088*flutter,-.863,0,.096,.095,.095,0,0,0,root);
}

function moonFair(q:Batches,w:Valley,now:number,visible:InView) {
  const spans=[...permanent(w.layout),...w.bridges.filter(b=>b.started>=0)];
  for(let i=0;i<8;i++)for(let j=0;j<10;j++){
    const x=-43+j*9.67+Math.cos(i*3.71+j)*1.48;
    const z=[-31,-24,-14,-4,4,14,22,32][i]+Math.sin(7.43*j+i)*1.186;
    if(!visible(point(x,z),3.7)||Math.abs(x)<15&&z<-7&&z>-24)continue;
    if(spans.some(b=>Math.abs(b.x-x)<3&&Math.abs(z-b.z)<5.4))continue;
    lantern(q,w,x,z,2.01+Math.sin(j*3.23+i*7.92+now*.37)*.63,now,i+j);
  }
  for(const z of rivers)for(let j=0;j<14;j++){
    const x=6.9*j-44.43;
    if(!visible(point(x,z),3)||spans.some(b=>Math.abs(b.x-x)<3.54&&b.z===z))continue;
    lantern(q,w,x,z+Math.sin(j*5.621+now*.46)*1.66,.47,now,j+1);
  }
  for(let j=0;j<293;j++){
    const x=Math.sin(37.623*j)*45+Math.sin(j+now*1.981)*.562;
    const z=Math.cos(5.687*j)*34+Math.cos(j*2.3+now*1.17)*.683;
    if(!visible(point(x,z)))continue;
    const flicker=Math.sin(j*2.661+now*3.51);
    if(flicker<=0)continue;
    const y=1+Math.sin(x*.49+z*2.17+now)*.731;
    q.put('spark',0xffeb68,x,y,z,.077*flicker);
    q.put('torch',0xf8ff64,x,y,z,.583*flicker,.623*flicker,1,-.82);
  }
  for(const [wave,row] of stalls.entries()){
    if(wave===1&&elapsed(w)<155*HZ)continue;
    for(const p of row){
      const x=p.x;
      if(!visible(point(x,p.z),2.9))continue;
      const lot=w.next.find(n=>n.special&&n.x===x&&n.z===p.z);
      q.put('post',ink,x,.004,p.z,2.42,.022,2.42);
      q.put('band',lot?0xffbf55:0xd08b41,x,.029,p.z,2.32,1,2.32);
      q.put('post',pine,x,.024,p.z,2.107,.018,2.107);
      if(!lot)continue;
      const left=(lot.due-w.tick)/HZ, rise=1-unit(left/(wave===0?35:15));
      q.put('halo',0xff8f28,x,.038,p.z,4.189,1,4.232);
      const shell=pivot(x,.163+rise*.311,p.z,0,Math.sin(now*1.427+x)*.227);
      const scale=.46+rise*.181;
      shell.scale(new Vector3(scale,scale,scale));
      townhouse(q,lot.family,shell,now);
      for(let k=0;k<12;k++){
        const a=tau*k/12;
        q.put('spark',k/12<rise?0xfff5ac:0xc56d32,x+Math.cos(a)*1.032,.111,p.z+Math.sin(a)*1.032,.118);
      }
    }
  }
}

function royal(q:Batches,w:Valley,now:number,visible:InView) {
  if(!parade(w)||!visible(point(0,-6),11))return;
  for(const side of [-1,1]){
    for(let j=0;j<15;j++){
      const t=(j/15+now*.496)%1;
      const x=side*(8.2-7.5*t), z=-6.372-2.683*t*t;
      const l=.086+.101*Math.sin(pi*t);
      q.put('lit',j%3===0?0xffe278:0xffffbf,x,.069,z,l,.072,l,0,.739);
      if(j%3===0)q.put('halo',0xffa53c,x,.061,z,1.13,1,1.1);
    }
  }
  for(let i=0;i<3;i++){
    const z=-9.16+i*.738;
    for(const side of [-1,1])
      q.put('round',0xffce34,side*.352,.037,z,.961,.061,.161,0,-side*.571);
  }
}

export function celebrate(q:Batches,w:Valley,at:number,reduced:boolean,visible:InView){
  const now=reduced?0:at/HZ;
  if(w.round===2)preserve(q,w,now,visible);
  if(w.round===3||w.round===4)gusts(q,w,now,visible);
  if(w.round===4)moonFair(q,w,now,visible);
  if(w.round===5)royal(q,w,now,visible);
}
