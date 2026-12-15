import type { Mesh } from 'three';
import { Carving, brass, copper, coral, fabric, glow, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';
import { flat, moss, out, pair, port, shell, starfish, stone, tile, trim } from './hotel';
import { dice, type Passage, type Scene } from './resort';
import type { World } from './voyage';
import { HZ } from './contact';

export type Hang=(shape:Carving,p:XYZ,update:(scenery:Mesh,w:World,s:Scene,t:number)=>void,foreground?:boolean)=>void;
const {sin,cos,PI:pi}=Math;
const cold:Ink=['#34869e',.39,.31], navy:Ink=['#213557',.42,.23], clean:Ink=['#f5f0d7',.82,.017];
const dry:Ink=['#f4a843',.41,.2], blue:Ink=['#35d6dd',.29,-.3], red:Ink=['#fe5342',.37,-.31];

function cog(a:Carving,r:number,n:number,tint:Ink) {
  a.ring(tint,[0,0,0],r,.11*r,undefined,36);
  for(let i=0;i<n;i++){
    const u=i*tau/n;
    a.box(tint,[r*1.1*sin(u),r*1.1*cos(u),0],[r*.14,r*.16,r*.14],0,[0,0,-u]);
    if(i%4===0)a.rod(tint,[r*.57*sin(u),r*.57*cos(u),0],.062*r,r*.83,[0,0,-u],r*.069,7);
  }
  a.rod(ink,[0,0,0],.23*r,r*.17,out,.23*r,14);
  a.ball(trim,[0,0,r*.117],r*.14,undefined,8);
}

function arrow(a:Carving,paint:Ink,w:number,z=0) {
  for(const s of pair)a.pipe(paint,[[-w*.38,s*w*.61,z],[w*.31,0,z]],w*.144,8,4);
  a.box(paint,[-.42*w,.0,z],[.76*w,.226*w,.156*w]);
}

function sign(a:Carving,hang:Hang,x:number,y:number,z:number,r:number,side:number,clock:boolean) {
  const panel=a.part();
  panel.rod(ink,[0,0,0],r,.11,out,r,21);
  panel.ring(brass,[0,0,.06],r*.989,r*.08,undefined,24);
  arrow(panel,mint,.688*r,.085);
  hang(panel,[x,y,z],(o,w,s)=>{
    const dir=clock?Math.sign(s.tide):w.route*(w.elapsed<120*HZ?1:-1);
    o.rotation.z=dir<0?pi:0;
  });
  const lamp=a.part();
  lamp.rod(ink,[0,0,.013],r,.089,out,r,21);
  lamp.ring(red,[0,0,0],r*1.03,r*.103);
  arrow(lamp,glow,.712*r,.081);
  hang(lamp,[x,y,z+.046],(o,w,s)=>{
    o.visible=s.warning>0&&Math.cos(8*s.warning)>-.44;
    const dir=clock?Math.sign(s.tide):w.route;
    o.rotation.z=dir>0?pi:0;
    o.position.x=x+.05*side*sin(8*s.warning);
  });
}

function line(a:Carving,x0:number,y:number,z:number,width:number,seed:number){
  const yAt=(u:number)=>y-1.42*u*(1-u);
  a.pipe(trim,Array.from({length:10},(_,i):XYZ=>[x0+i*width/9,yAt(i/9),z]),.032,5,14);
  for(let i=0;i<8;i++){
    const x=x0+(i+.5)*width/8;
    const len=.537+dice(seed,i)*.875;
    const at=(u:number,v:number):XYZ=>{
      const end=(u-.5)*.753;
      const p=sin(u*14+v*1.6+i);
      return [x+end+(1-v)*.163*cos(i+v*4),yAt((i+.5+end)/8)-len*(1-v)+.039*(1-v)*p,
        z+.07*p+.15*(1-v)*sin(v*4+i)];
    };
    if(!a.baked)a.add(fabric(9,8,at),i%4?clean:cold,[0,0,0]);
    a.pipe(i%4?tile:brass,Array.from({length:9},(_,j)=>at(j/8,.166)),.026,5,10);
    for(const k of [.13,.87])a.box(copper,at(k,1),[.082,.229,.218],.024,[0,.07,.07*sin(i)]);
  }
}

export function laundry(a:Carving,w:Passage,hang:Hang) {
  const route=w.route;
  for(const side of pair) {
    for(let i=0;i<3;i++) {
      const x=side*(8.54+.33*sin(i)),y=5.101-i*4.68;
      a.box(navy,[x,y,-6.29],[4.671,4.677,2.079],.354);
      a.box(i%2?cold:moss,[x,y-.163,-5.18],[4.359,4.361,.573],.224);
      a.box(trim,[x,y+1.548,-4.885],[3.673,.57,.13],.126);
      port(a,x,y-.399,-4.814,1.545,'#145065',tile);
      for(const k of [-1,0,1])a.ball(k===1?mint:ink,[x+.41*k-.914,y+1.58,-4.788],.131);
      a.rod(ink,[x+.98,y+1.574,-4.753],.213,.204,out,.213,14);
      const drum=a.part();
      for(let j=0;j<4;j++) {
        const u=tau*j/4;
        drum.ball(j===1?coral:clean,[.974*sin(u),.974*cos(u),0],[.62,.231,.25],[0,.2,-u-.4],11);
        drum.ball(cold,[.77*sin(u+.41),.77*cos(u+.41),.07],[.348,.139,.11],[0,.19,-u],10);
        drum.ball(mint,[.675*sin(u+.66),.675*cos(u+.66),.175],.077,undefined,8);
      }
      hang(drum,[x,y-.399,-4.638],(o,_,__,t)=>{o.rotation.z=side*(1.07+i*.183)*t;});
    }
    const rail=side*5.715;
    a.rod(copper,[rail,-.64,-5.746],.253,17.74);
    for(let i=0;i<7;i++)a.rod(brass,[rail,7.58-2.66*i,-5.746],.313,.188);
    a.pipe(tile,[[rail,6.901,-5.77],[side*4.607,7.043,-5.66],[side*3.48,6.223,-5.403],
      [side*3.48,4.984,-5.406]],.157,10,13);
    line(a,side<0?-8.135:1.04,-3.844,-6.83,6.973,side*3);
  }
  for(const y of [7.624,-2.253]) {
    a.box(stone,[0,y,-6.064],[21,.362,1.04],.093);
    a.rod(leaf,[0,y-.123,-5.634],.041,21,flat);
  }
  line(a,-5.039,6.939,-6.008,10.123,123);
  const x=route*3.55,y=4.15;
  port(a,x,y,-4.94,1.867,navy,brass);
  a.rod(stone,[x,y,-2.04],.18,4.249,out);
  const wheel=a.part();
  cog(wheel,1.647,20,trim);
  hang(wheel,[x,y,-3.291],(o,_,layout)=>{o.rotation.z=layout.walls.find(p=>p.style==='wheel')!.a;});
  // Pump on the other side. The reversing lamp warns before the water changes.
  const px=-1.6*route;
  a.pipe(steel,[[px,1.21,-4.82],[px,-1.34,-5.42],[px+3*route,-2.72,-5.823],[px+3.06*route,-8.389,-5.899]],.266,11,24);
  port(a,px,1.48,-4.406,.788,stone,shell);
  sign(a,hang,px,1.48,-4.116,.56,route,true);
  a.rod(copper,[px,2.65,-4.709],.111,2.654,flat);
  for(const k of pair)a.pipe(copper,[[px+k*.63,1.68,-4.286],[px+k*.75,2.583,-4.426],
    [px+k*.99,2.79,-4.694],[px+k*1.2,2.626,-5.1]],.085,8,12);
  for(let i=0;i<9;i++){
    const dx=px+(i-4)*.311;
    a.rod(trim,[dx,2.787,-4.694],.045,.22);
  }
  for(const side of pair){
    const arrowLamp=a.part();
    arrow(arrowLamp,glow,.383);
    hang(arrowLamp,[px+1.141*side,1.511,-3.96],(m,_,s)=>{
      m.visible=s.warning>0;
      m.rotation.z=s.tide>0?pi:0;
      m.position.y=1.511+.06*cos(s.warning*8);
    });
  }
}
const steel:Ink=['#468693',.34,.53];

export function linen(a:Carving) {
  a.rod(ink,[0,0,0],.177,3.54,flat);
  for(const side of pair) {
    const x=side*.921;
    a.box(clean,[x,0,0],[1.658,.402,1.55],.094);
    for(let i=0;i<6;i++)a.rod(i!==3?clean:tile,[x+.131*-side,0,.797-i*.267],.196,1.312,flat,.196,12);
    for(const offset of [-.49,.561]){
      a.box(side<0?coral:tile,[x+side*offset,0,.02],[.105,.413,1.621],.036);
    }
    a.box(brass,[side*1.71,0,.038],[.134,.415,1.639],.055);
    a.ball(copper,[side*1.71,0,.843],.068);
  }
  a.rod(copper,[0,0,.286],.206,1.347,out);
  a.rod(brass,[0,0,.93],.186,.16,out);
  a.rod(leaf,[0,0,1.022],.092,.047,out,.091,6);
}

/** Two curved pipes and a striped, open return chute around the real siphon. */
export function aquapark(a:Carving,hang:Hang) {
  for(const side of pair){
    const c=side===1?dry:coral;
    for(let i=0;i<3;i++) {
      const x=side*(7.41-.56*i);
      a.rod(stone,[x,-2.77,-7.76],.144,17.41);
      for(let j=0;j<6;j++)a.ring(brass,[x,5.1-j*2.7,-7.76],.183,.034,out,13);
    }
    const pipe:XYZ[]=[];
    for(let i=0;i<=52;i++){
      const v=i/52,u=side*tau*v*2.71;
      const x=side*(6.21+2.812*sin(u)), z=-7.754+2.216*cos(u);
      pipe.push([x,3.371-11.174*v,z]);
    }
    a.pipe(c,pipe,.527,11,82);
    const first=pipe[0],last=pipe[pipe.length-1];
    a.pipe(c,[first,[first[0]-.694,first[1]+.117,first[2]],
      [side*5.858,4.132,-5.736],[side*5.858,5,-5.423]],.522,11,19);
    a.pipe(c,[last,[last[0]-.32,last[1]-.73,last[2]+.428],
      [side*4.461,-10.711,-6.59]],.522,11,13);
    for(let i=1;i<pipe.length-1;i+=3){
      const [x0,y0,z0]=pipe[i-1],[x1,y1,z1]=pipe[i+1];
      const dx=x1-x0,dy=y1-y0,dz=z1-z0;
      const angle=Math.atan2(dx,Math.hypot(dy,dz));
      const rx=Math.atan2(-dy,dz);
      a.ring(tile,pipe[i],.534,.081,[rx,angle,0],17);
    }
    const x=5.858*side;
    port(a,x,4.999,-4.705,1.175,stone,c);
    a.ring(blue,[x,4.999,-4.581],.902,.064);
    const blades=a.part();cog(blades,.68,12,moss);
    hang(blades,[x,4.999,-4.517],(m,v)=>{
      const time=v.elapsed/HZ;
      m.rotation.z=(time<=120?time:240-time)*v.route*side*1.912;
    });
    sign(a,hang,x,5.023,-4.176,.58,side,false);
    a.rod(copper,[side*9.237,-2,-4.256],.097,20);
    a.rod(copper,[side*8.679,-2,-4.246],.097,20);
    for(let i=0;i<35;i++)a.rod(leaf,[side*8.963,7.693-i*.566,-4.256],.06,.51,flat,.06,7);
    starfish(a,side*3.219,-1.64,-4.482,.55,c,.37);
    for(let j=0;j<5;j++) {
      const r=1.48+.274*j;
      const x=side*5.279;
      a.ring(j%2?tile:navy,[x,.42,-5.035],r,.144,[0,0,pi+.17],29,pi-.34);
    }
  }
  for(let i=-1;i<=1;i++) {
    const y=6.176+i*.297;
    a.pipe(i===0?navy:tile,[[-6.862,5.679+i*.318,-6.093],[-4.546,y,-6.26],
      [0,y+.457,-6.884],[4.546,y,-6.26],[6.862,5.679+i*.318,-6.093]],.163,9,24);
  }
  // Little pennants carry the flow direction to both ends of a short screen.
  for(let i=-4;i<=4;i++){
    const x=1.05*i;
    const pennant=a.part();
    arrow(pennant,i%2?glow:mint,.298);
    hang(pennant,[x,6.63-.017*x*x,-5.86],(m,v,s)=>{
      const dir=v.route*(v.elapsed<120*HZ?1:-1);
      m.rotation.z=dir>0?0:pi;
      m.scale.setScalar(.9+.12*cos(v.elapsed*.102-x*dir)+Number(s.warning>0)*.43);
    });
  }
}
