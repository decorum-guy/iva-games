import { lantern } from './ferry';
import { Sculpture, TAU, random } from './geometry';
import type { Point, Ring } from './geometry';

const lacquer = 0xd54327, night = 0x191833, leaf = 0xffc25e, slate = 0x21223d;
const sides = [-1,1];

export function shrine(lit: boolean) {
  const m = new Sculpture();
  for(const s of sides) {
    const x = s*5.87;
    m.rod([x,-.06,0],[x,1.1,0],.67,slate,.57,.13,12);
    m.rod([x,1.07,0],[x*.96,6.12,0],.402,lacquer,.31,.26,16);
    for(const [h,r] of [[.45,.65],[1.09,.58],[1.32,.42],[1.48,.415],[4.54,.399],[5.01,.385],[5.92,.47]]) {
      const px=x-.043*s*Math.max(0,h-1);
      m.rod([px,h,0],[px,h+.088,0],r,leaf,r,lit?.98:.32,16);
    }
    m.box([x*.962,5.91,0],[1.26,.24,1.05],night);
    m.box([x*.96,5.72,0],[.96,.144,.86],lacquer,.29);
    for(const dir of sides) {
      m.rod([x,3.55,0],[x+dir*.84,4.76,0],.092,lacquer,.11,.44);
    }
    m.rod([s*4.85,4.8,0],[s*4.85,3.63,0],.022,leaf);
    lantern(m,s*4.85,3.34,0,.92,lit);
    m.box([s*7.24,4.74,0],[.25,.354,.47],night);
  }
  m.box([0,4.74,0],[14.4,.31,.38],lacquer,.23);
  m.box([0,4.89,0],[14.4,.045,.4],leaf,.45);
  m.box([0,5.37,0],[.52,1.3,.44],lacquer,.22);
  m.box([0,5.364,.28],[.98,1.39,.16],leaf,lit?.83:.44);
  m.box([0,5.364,.385],[.895,1.285,.112],night);
  for(const s of sides) {
    m.rod([0,5.81,.46],[s*.282,5.4,.46],.028,leaf,.028,.95);
    m.rod([0,4.99,.46],[s*.282,5.4,.46],.028,leaf,.028,.95);
  }
  m.oval([0,5.4,.486],[.15,.15,.043],leaf,1);
  // Swept lintels and braided straw rope
  const crown = (u: number) => 6.1+.68*Math.pow(Math.abs(u),4);
  const rope = (u: number): Point => [5.66*u,3.846+.72*u*u,.24];
  for(let i=0;i<32;i++) {
    const a=i/16-1,b=a+1/16;
    const angle=Math.atan((crown(b)-crown(a))*2);
    for(const [dy,w,h,c] of [[0,1.03,.33,lacquer],[.19,1.12,.064,leaf],[.36,1.3,.31,night],[.535,1.32,.052,leaf]]) {
      m.box([(a+b)*4,(crown(a)+crown(b))*.5+dy,0],[.509/Math.cos(angle),h,w],c,c===leaf?.54:.19,[0,0,angle]);
    }
    m.rod(rope(a),rope(b),.047,i%2?0xc38d44:0xe9ba69,.048,.42);
    if(i%3===1 && i>2 && i<30) {
      const [x,y,z]=rope(a);
      m.box([x,y-.148,z],[.147,.31,.045],0xffedb5,.6,[0,0,.31]);
      m.box([x+.065,y-.337,z],[.136,.247,.043],0xffedb5,.64,[0,0,-.28]);
    }
  }
  return m.geo();
}

function tower(m: Sculpture, x: number,z: number, levels: number) {
  m.box([x,1.5,z],[3.6,2.38,3.6],slate);
  for(let i=0;i<levels;i++){
    const y=2.49+i*1.52;
    const w=2.6-i*.245;
    m.box([x,y,z],[w*1.27,1.64,w*1.27],0x742439,.2);
    for(const side of sides) for(let j=-2;j<=2;j++){
      const glow=.45+.45*Math.abs(Math.sin(j*23+i*64+x));
      m.box([x+side*w*.638,y+.095,z+j*w*.232],[.018,.73,w*.18],0xff9a4a,glow);
      m.box([x+j*w*.232,y+.095,z+side*w*.638],[w*.18,.73,.021],0xff9a4a,glow);
    }
    for(let k=0;k<4;k++){
      const dx=Math.cos(k*TAU/4),dz=Math.sin(k*TAU/4);
      const roof = (u:number, s:number):Point => [
        x+w*s*(dx+dz*u), y+.7+.97*(1-s)+.464*s*u*u, z+w*s*(dz-dx*u)];
      for(let j=-4;j<4;j++) {
        const a=j/4,b=a+.25;
        m.quad(roof(a,1),roof(b,1),roof(b,.37),roof(a,.37),night);
        m.rod(roof(a,1),roof(b,1),.05,0xd66a31,.05,.38,5);
        m.rod(roof(a,1),roof(a,.38),.037,0x42345b,.037,.13,5);
      }
    }
  }
  const h=levels*1.52+2.7;
  m.rod([x,h-.6,z],[x,h+1.91,z],.085,leaf,.028,.39);
  for(let i=0;i<5;i++) m.lump([x,h+i*.284,z],[.21,.074,.21],leaf,.48,0,true);
}

function pine(m:Sculpture,x:number,y:number,z:number,h:number,rand:()=>number) {
  const lean=(rand()-.5)*1.3;
  m.rod([x,y,z],[x+lean,y+h,z],h*.024,night,.029,0,5);
  for(let i=0;i<6;i++) {
    const t=.32+i*.134, r=h*(.25-i*.032);
    for(let k=0;k<3;k++){
      const a=i+TAU*k/3;
      const bx=x+lean*t+Math.cos(a)*r*.44, bz=z+Math.sin(a)*r*.44;
      m.lump([bx,y+t*h,bz],[r*(.7+rand()*.41),.41*r,r*.864],i%2?0x123953:0x15415a,.06,rand()*3,true);
    }
  }
}

function sakura(m:Sculpture,x:number,y:number,z:number,side:number,rand:()=>number) {
  const trunk = 0x392239;
  const height = 3.6+rand()*1.97;
  const root: Point = [x,y,z];
  const fork: Point = [x-.81*side,y+height*.55,z-.34];
  m.sweep([[...root,.428],[x+.22*side,y+1,z,.316],[...fork,.239],[x-.774*side,y+height*.82,z,.193]],trunk);
  for(let j=0;j<10;j++){
    const a=TAU*j/10+rand()*.57;
    const r=1.36+rand()*1.86;
    const [ex,ey,ez]=[fork[0]+r*Math.sin(a),y+height+(2.6-r)*.81+rand(),z+r*Math.cos(a)];
    const elbow: Point = [fork[0]+Math.sin(a)*r*.67,ey-1.11,ez-.425];
    m.sweep([[...fork,.152],[...elbow,.083],[ex,ey,ez,.031]],trunk,6);
    for(let k=0;k<10;k++){
      const dx=(rand()-.5)*2.1,dz=(rand()-.5)*1.95,dy=rand()*.72-(dx*dx+dz*dz)*.32;
      const c=dy<-.13?0x9c3763:dy<.14?0xd25789:dy<.38?0xf78eac:0xffbfd0;
      m.lump([ex+dx,ey+dy,ez+dz],[.45+rand()*.48,.36+rand()*.28,.832],c,.21,rand()*6,k%2===1);
    }
    for(let k=0;k<26;k++){
      const dx=(rand()-.5)*3.35,dz=(rand()-.5)*3.54;
      const py=ey+rand()*.9-(dx*dx+dz*dz)*.31;
      m.triangle([ex+dx,py,ez+dz],[ex+dx+.14,py+.15,ez+dz],[ex+dx-.16,py+.12,ez+dz+.16],0xff94ad,.56);
    }
  }
}

export function shore(i:number) {
  const m=new Sculpture(), rand=random(377+i*258);
  const side=i%2===0?-1:1;
  for(let j=0;j<12;j++){
    const x=(6.57+rand()*4)*side,z=rand()*11-5.5;
    const r=.5+rand()*1.4;
    m.lump([x,.15,z],[r*.76,r*.69,r],j%2?slate:0x324265,.05,rand()*5);
    m.lump([x,r*.51,z],[r*.62,r*.29,r*.86],0x1d6267,.08,rand()*5,true);
    for(let k=0;k<9;k++) {
      const bx=x+rand()*1.35-.67,bz=z+rand()*1.43-.72;
      m.triangle([bx,.45,bz],[bx+.11,.39,bz+.04],[bx+rand()*.45,r*.63+rand()*.87,bz],k%2?0x207477:0x329582,.22);
    }
  }
  for(let j=0;j<9;j++){
    const x=(11+rand()*13)*side,z=rand()*13-6.5;
    const h=2+rand()*6;
    m.lump([x,.5,z],[2.43,h,3.82],slate,.03,rand()*6);
    pine(m,x,h*.63,z,3+rand()*9,rand);
  }
  if(i%4===2 || i%6===1) tower(m,11.38*side,-.89,i%2?5:3);
  if(i%3===0 || i%5===3) sakura(m,9.24*side,.49,1.5,side,rand);
  else pine(m,8.7*side,.4,-1.06,4.96+rand()*3.32,rand);
  // Stone tōrō on the waterline
  const x = side*6.28;
  m.rod([x,-.215,0],[x,1.24,0],.286,slate,.18);
  m.box([x,1.06,0],[.76,.19,.76],slate);
  m.box([x,1.45,0],[.51,.64,.51],0xffac55,.98);
  for(const a of sides) for(const b of sides) m.box([x+.26*a,1.45,b*.26],[.076,.65,.076],slate);
  m.rod([x,1.755,0],[x,2.2,0],.777,slate,.128,0,4);
  m.lump([x,2.26,0],[.096,.18,.096],leaf,.68,0,true);
  for(let k=0;k<27;k++){
    const x=side*(4.88+rand()*1.92),z=(rand()-.5)*11,r=rand()*.23+.065;
    m.lump([x,.006,z],[r,.019,r*.86],0x267671,.19,rand()*4,true);
    if(k%6===0) for(let j=0;j<7;j++){
      const a=j*TAU/7;
      m.lump([x+.079*Math.cos(a),.067,z+.079*Math.sin(a)],[.068,.107,.053],j%2?0xff83be:0xffcccb,.81,a,true);
    }
  }
  return m.geo();
}

export function beacon() {
  const m=new Sculpture();
  lantern(m,0,.985,0,.945);
  for(let j=0;j<12;j++) {
    const a=j*TAU/12;
    m.oval([Math.sin(a)*.247,.104,Math.cos(a)*.247],[.102,.088,.255],j%2?leaf:0xff8a30,.91,[-.39,a,0]);
  }
  m.rod([0,.14,0],[0,.43,0],.076,leaf,.032,.88);
  return m.geo();
}

export function crystals() {
  const m=new Sculpture();
  const rand=random(35);
  for(let i=0;i<9;i++){
    const a=i*TAU/8, r=i===8?0:.32+rand()*.25;
    const height=r===0?1.44:.34+rand()*.68;
    const row=(t:number,w:number):Ring => [r*(.72+t*.81)*Math.cos(a),height*t,r*(.72+t*.81)*Math.sin(a),w];
    const w=.163+rand()*.113;
    m.sweep([row(-.15,w),row(.41,w*.88),row(.79,w*.72),row(.85,w*.55),row(1,.004)],
      [0x1a0b42,0x391051,0x871696,0xff57d6,0xffc6ed],5,.78);
  }
  return m.geo();
}
