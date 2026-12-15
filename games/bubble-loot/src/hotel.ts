import { Carving, brass, copper, coral, fabric, glow, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';
import { column } from './auditorium';
import { dice } from './resort';

const {sin,cos,PI:pi}=Math;
export const trim:Ink=['#d39652',.53,.39], shell:Ink=['#fbc78c',.66,.08];
export const moss:Ink=['#277975',.42,.19], stone:Ink=['#25405c',.62,.21];
export const plum:Ink=['#673050',.7,.1], tile:Ink=['#5eb6bb',.33,.16];
const cinnabar:Ink=['#ef4e36',.61,.02], lapis:Ink=['#1b528a',.4,.15];
export const pair=[-1,1];
export const out:XYZ=[pi/2,0,0], flat:XYZ=[0,0,pi/2];

export function port(a:Carving,x:number,y:number,z:number,r:number,light:Ink=ink,wall:Ink=brass) {
  a.rod(light,[x,y,z],r,.12,out,r,31);
  a.ring(wall,[x,y,z+.046],r,.088*r,undefined,32);
  a.ring(trim,[x,y,z+.113],r*.912,.023*r,undefined,27);
  for(let i=0;i<10;i++){
    const u=i*tau/10;
    a.ball(leaf,[x+sin(u)*r,y+cos(u)*r,z+.047+.081*r],.035*r,undefined,6);
  }
}

export function starfish(a:Carving,x:number,y:number,z:number,r:number,paint:Ink=coral,turn=0) {
  a.ball(paint,[x,y,z],[r*.4,r*.39,r*.19],undefined,8);
  for(let i=0;i<5;i++){
    const t=i*tau/5+turn;
    a.rod(paint,[x+r*.512*sin(t),y+r*.512*cos(t),z],r*.058,r*.85,[0,0,-t],r*.268,7);
    a.ball(leaf,[x+r*.469*sin(t),y+r*.469*cos(t),z+.138*r],.046*r,undefined,6);
  }
}

export function palm(a:Carving,x:number,y:number,z:number,k:number,side:number) {
  const sway=(f:number):XYZ=>[x+side*k*(.53*f+.48*f*f),y+k*f*4.05,z+f*.23];
  const crown=sway(1);
  a.pipe(copper,Array.from({length:8},(_,i)=>sway(i/7)),k*.119,9,15);
  for(let i=0;i<14;i++){
    const f=i/14;
    a.rod(trim,sway(f),k*.143,k*.153,[0,0,-side*(.14+.24*f)],k*.119,8);
  }
  for(let i=0;i<9;i++){
    const b=tau*(i+.22)/9,len=k*(1.71+dice(i,13)*.71),bend=1.8-.77*dice(i,623);
    const blade=(u:number,v:number):XYZ=>{
      const w=(u-.5)*k*.79*sin(v*pi)**.66;
      const tear=.9+.099*cos(v*tau*7.9);
      return [crown[0]+sin(b)*v*len+cos(b)*w*tear,
        crown[1]+len*v*(1.04-v*bend)-Math.abs(w)*.62,
        crown[2]+cos(b)*v*len-sin(b)*w*tear];
    };
    for(const mirror of [false,true]){
      if(!a.baked)a.add(fabric(4,17,(u,v)=>blade(mirror?1-u:u,v)),i%2?'#3dae87':'#247e6b',[0,0,0]);
    }
    a.pipe('#6abb7c',Array.from({length:8},(_,j)=>blade(.5,j/7)),k*.027,5,8);
  }
  for(let i=-1;i<=1;i++)a.ball(copper,[crown[0]+i*.172*k,crown[1]-.239*k,crown[2]+.178*k],[.147*k,.216*k,.148*k],undefined,8);
}

function cabanas(a:Carving,side:number) {
  const x=side*6.86,z=-6.93;
  const color=side===1?lapis:cinnabar;
  for(let k=0;k<8;k++){
    const px=x+(k-3.5)*.436;
    a.box(k%2?shell:color,[px,.11,z],[.432,4.92,1.77]);
    a.box(k%2?color:trim,[px,2.77-.117*Math.abs(k-3.5),z+.07],[.44,.43,1.86]);
  }
  for(const s of pair){
    a.box(ink,[x+s*.886,2.811,z+.14],[2.109,.19,2.33],.064,[0,0,-s*.286]);
    a.box(trim,[x+s*.886,2.811,z+1.317],[2.109,.102,.11],.033,[0,0,-s*.286]);
  }
  port(a,x,1.313,z+.923,.536,'#24565c',shell);
  a.box(moss,[x,-.747,z+.951],[1.556,2.943,.164]);
  for(let i=0;i<12;i++){
    a.box(i%2?stone:lapis,[x,.525-i*.197,z+1.052],[1.312,.187,.134],.02,[.33,0,0]);
  }
  // Old concession stand, ice-cream shades and two faded deck chairs.
  for(const s of pair) {
    a.box(trim,[x+s*.79,-.696,z+1.099],[.16,2.868,.14]);
    a.box(shell,[x+s*.79,-.393,z+1.155],[.293,.116,.16]);
  }
  a.box(copper,[x,-2.116,z+1.282],[4.28,.302,1.63]);
  starfish(a,x-.906,-1.558,z+1.266,.38,coral,.7);
}

function canopy(a:Carving) {
  for(let i=-11;i<11;i++){
    const x=i*.916+.458;
    const c=i%2?shell:cinnabar;
    function sail(u:number,v:number):XYZ {
      const wind=sin(pi*u);
      return [x+.916*(u-.5),5.543-wind*.224*(1-v)+v*(1.617+.086*wind),-3.87-v*v*1.86+wind*.087];
    }
    if(!a.baked)a.add(fabric(6,7,sail),c,[0,0,0]);
    a.pipe(trim,Array.from({length:9},(_,j)=>sail(j/8,0)),.033,5,10);
    if(i%2)a.ball(glow,[x,5.183,-3.808],.077,undefined,8);
  }
  a.box(moss,[0,7.408,-5.838],[21.5,.524,1.44],.087);
  a.box(brass,[0,7.598,-5.154],[21.23,.126,.31],.026);
}

export function beach(a:Carving) {
  // A jewel in the middle of a very large sun dial.
  for(let k=0;k<3;k++)a.ring([trim,moss,shell][k],[0,.48,-9.6],3.24+k*.22,.068,undefined,44,pi);
  for(let j=0;j<29;j++) {
    const t=(j-14)*pi/30,r=j%2?3.925:4.031;
    a.rod(j%2?trim:shell,[r*sin(t),.48+r*cos(t),-9.749],.028,j%2?.46:.762,[0,0,-t],.105,6);
  }
  for(const side of pair) {
    cabanas(a,side);
    column(a,side*4.578,-3.29,-4.334,.287,9.463);
    a.rod(moss,[side*9.39,.24,-3.742],.286,14.61);
    palm(a,side*3.86,-2.61,-6.8,1.64,side);
    palm(a,side*9.4,-5.79,-7.3,1.49,-side);
    for(let i=0;i<4;i++) {
      const x=side*(.644+i*2.554),y=-5.411+.618*sin(i*1.542);
      a.rod(stone,[x,y,-5.72],.143,4.76);
      a.box(moss,[x,y+1.994,-5.56],[2.619,.493,.789],.081);
      a.box(trim,[x,y+2.199,-5.387],[2.701,.101,.87]);
      for(let j=0;j<4;j++)a.box(j%2?lapis:stone,[x,y-1.397+j*.79,-6.18],[2.37,.742,.33]);
      if(i%2)starfish(a,x-.73,y+1.78,-5.006,.32,cinnabar,i);
    }
    for(let j=0;j<7;j++){
      const x=(j+1.1)*side*1.44;
      a.ball(j%2?stone:moss,[x,-8.56,-4-dice(j,491)],[1.66,1.22+dice(j,133),1.31],undefined,9);
    }
  }
  canopy(a);
  for(let i=0;i<26;i++){
    const u=i/25, y=4.114+1.32*(2*u-1)**2;
    a.pipe(moss,[[u*18.6-9.3,y,-6.19],[u*18.6-8.557,4.114+1.32*(2*u-1+.08)**2,-6.19]],.023,5,3);
    if(i%3===0)a.ball(i%2?glow:mint,[u*18.6-9.3,y-.065,-6.15],.083,undefined,7);
  }
}

/** Recessed doors on the lower storey. Goods arrive from z < 0. */
export function arcades(a:Carving,floor:number,leg:number) {
  for(let j=-2;j<=2;j++){
    const x=j*3.69, y=floor+1.73,z=-4.29;
    const color=[moss,tile,plum,lapis,copper,stone][leg];
    const glass:Ink=['#114d65','#126479','#422453','#164b79','#622c32','#462e56'][leg];
    a.rod(glass,[x,y,z-.43],1.613,.128,out,1.613,26);
    a.box(glass,[x,y-1.33,z-.437],[3.25,2.731,.14]);
    for(let i=0;i<5;i++){
      a.box(ink,[x,y-1.96+.444*i,z-.364],[3.089,.024,.054]);
    }
    a.ring(ink,[x,y,z-.301],1.369,.054,undefined,24,pi);
    for(let i=-1;i<=1;i++)a.rod(ink,[x+.651*i,y-.951,z-.31],.026,1.81);
    a.box(trim,[x,y-.068,z-.307],[3.125,.055,.071]);
    a.ring(color,[x,y,z],1.693,.22,undefined,32,pi);
    a.ring(trim,[x,y,z+.152],1.733,.047,undefined,32,pi);
    a.ring(trim,[x,y,z+.116],1.52,.042,undefined,32,pi);
    for(const side of pair){
      a.rod(color,[x+side*1.672,y-1.124,z],.18,2.273);
      a.rod(trim,[x+side*1.672,y-.23,z],.217,.133);
    }
    for(const i of [-1,0,1])a.ball(i?leaf:mint,[x+.22*i,y+1.58-.034*i*i,z+.196],.061,undefined,7);
    // The hatches recall the departments above even from the basement.
    const crestY=y+.681, front=z-.186;
    if(leg===0){
      starfish(a,x,crestY,front,.656,j%2?cinnabar:shell,j*.367);
      for(const s of pair)a.pipe(moss,[[x+s*1.244,y-1.34,z],[x+s*.91,y-.791,z],[x+s*.941,y+.183,z]],.081);
    }else if(leg===1){
      port(a,x,crestY,front,.522,ink,tile);
      for(let i=0;i<5;i++)a.ball(i%2?moss:tile,[x+.133*(i-2),crestY-.121+.093*cos(i*13.4),front+.13],.121);
      for(const s of pair)a.rod(copper,[x+s*1.342,y-.765,z],.086,2.67);
    }else if(leg===2){
      for(let i=-1;i<=1;i++){
        a.rod(leaf,[x+i*.32,crestY-.137,front],.026,.981-.17*i);
        a.ball(leaf,[x+i*.32-.105,crestY-.581+.046*i,front],[.165,.104,.049],[0,0,.496],9);
      }
      a.box(trim,[x,crestY+.281,front],[.687,.131,.054],.018,[0,0,-.256]);
    }else if(leg===3){
      for(let i=0;i<12;i++)
        a.ring(i%3?cinnabar:shell,[x,crestY,front],.412,.121,[0,0,i*tau/12],5,tau/12+.003);
      for(const s of pair)a.rod(copper,[x+s*.715,y-.608,z],.036,2.977);
    }else if(leg===4){
      for(const s of pair){
        a.rod(brass,[x+.176*s,crestY-.144,front],.039,.991,[0,0,-.36*s]);
        a.ball(trim,[x+.366*s,crestY+.245,front],[.134,.221,.07],[0,0,-.36*s]);
      }
    }else{
      for(let i=-2;i<=2;i++){
        const px=x+i*.231;
        a.rod(brass,[px,crestY,front],.051,.673-.044*i*i,[0,0,-.21*i],.237,6);
        a.ball(i===0?glow:leaf,[px+.041*i,crestY+.301-.023*i*i,front],.066,undefined,7);
      }
      a.box(copper,[x,crestY-.269,front],[1.087,.162,.477],.046);
    }
    for(let i=0;i<5;i++){
      const xx=x+(i-2)*.57;
      a.box(moss,[xx,floor-.13,z+.95],[.537,.193,2.986]);
    }
  }
}
