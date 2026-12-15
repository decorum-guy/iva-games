import { Carving, brass, copper, coral, enamel, fabric, glow, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';
import { column } from './auditorium';
import { flat, moss, out, pair, plum, port, shell, starfish, tile, trim } from './hotel';
import type { Hang } from './hydraulics';
import type { Passage } from './resort';
import { HZ } from './contact';

const {sin,cos,PI:pi}=Math;
const mahogany:Ink=['#803329',.57,.14], cardinal:Ink=['#cb3f37',.36,.18];
const pot:Ink=['#e77836',.35,.52], violet:Ink=['#654272',.78,.02];
function pantry(a:Carving,x:number,y:number,z:number){
  for(const s of pair)a.box(mahogany,[x+s*1.448,y,z],[.175,9.33,.832],.081);
  for(let i=0;i<4;i++){
    const h=y+4.41-i*2.35;
    a.box(mahogany,[x,h,z],[3.16,.22,1.08],.038);
    a.box(trim,[x,h+.07,z+.522],[3.19,.06,.153]);
    for(let j=0;j<4;j++) {
      const px=x+(j-1.5)*.615;
      if((j+2*i)%5===0){
        for(let l=0;l<7;l++)a.rod(l%2?shell:tile,[px,h+.15+l*.107,z],.342,.096,undefined,.188,12);
        continue;
      }
      const k=.74+.173*((i+j)%3);
      const jar=j%3===0?pot:j%3===1?moss:plum;
      a.lathe(jar,[px,h+.108,z],[[0,.184],[.11,.261],[.636*k,.259],[.89*k,.136],[1.113*k,.158]],12);
      a.rod(trim,[px,h+.129+k*1.11,z],.139,.123);
      a.rod(shell,[px,h+.17+.288*k,z],.264,.219,undefined,.265,12);
      a.rod(mahogany,[px,h+.171+.288*k,z+.256],.081,.039,out,.081,6);
    }
  }
}

function pans(a:Carving,x:number,y:number,z:number,k:number,index:number){
  const turn=.32*sin(index*52);
  a.pipe(trim,[[x,y,z],[x,y-.377,z],[x-.099,y-.411,z+.138],[x-.12,y-.289,z+.216]],.03,6,9);
  const midX=x-.077-k*.68*sin(turn),midY=y-.317-k*.68*cos(turn);
  a.rod(copper,[midX,midY,z+.092],.066*k,1.51*k,[0,0,-turn],.047*k,8);
  const px=x-.077-k*1.56*sin(turn),py=y-.317-k*1.56*cos(turn);
  a.rod(index%3?pot:steel,[px,py,z+.098],.526*k,.277*k,out,.414*k,17);
  a.ring(leaf,[px,py,z+.24*k+.123*(1-k)],.491*k,.047*k,undefined,21);
  a.rod(mahogany,[px,py,z+.289*k],.333*k,.041,out,.313*k,16);
  a.ring(copper,[px,py,z+.292*k],.262*k,.029*k,undefined,19);
}
const steel:Ink=['#608897',.32,.68];

function turbine(a:Carving,x:number,y:number,z:number,hang:Hang) {
  port(a,x,y,z,1.204,ink,copper);
  const rotor=a.part();
  for(let i=0;i<6;i++) {
    const u=i*tau/6;
    rotor.ball(i%2?tile:brass,[sin(u)*.612,cos(u)*.612,0],[.227,.464,.116],[.07,-.19,-u-.66],10);
    a.rod(trim,[x+sin(u)*.68,y+cos(u)*.68,z+.313],.022,1.106,[0,0,-u],.027,6);
  }
  a.ring(brass,[x,y,z+.331],.687,.027);
  a.rod(copper,[x,y,z+.377],.293,.161,out,.285,12);
  a.ring(leaf,[x,y,z+.443],.257,.033);
  a.ball(mint,[x,y,z+.46],.169);
  hang(rotor,[x,y,z+.197],(m,w)=>{
    const t=w.elapsed/HZ;
    m.rotation.z=t*4.43-3.408*cos(.82*t);
  });
  const towel=a.part();
  // Sewn red checks on a single convex linen surface. Keep the four corners
  // near the support while the simulated air drum lifts the middle.
  for(let i=0;i<12;i++)for(let j=0;j<5;j++){
    const paint=i%2===0&&j%2===0?cardinal:i%2===0||j%2===0?'#ec9478':enamel;
    if(!towel.baked)towel.add(fabric(3,3,(u,v)=>{
      const px=((i+u)/12-.5)*3.261;
      const py=(j+v)/5;
      return [px,.65*(1-px*px*.38)-.896*(1-py)+.035*sin(px*12),
        .33*(1-py)+.104*sin(px*9.5+py*.3)-.19*py];
    }),paint,[0,0,0]);
  }
  for(const side of pair) {
    towel.pipe(leaf,Array.from({length:25},(_,i):XYZ=>{
      const px=(i/24-.5)*3.261;
      const py=.5+.497*side;
      return [px,.65*(1-px*px*.38)-.896*(1-py)+.035*sin(px*12),
        .33*(1-py)+.104*sin(px*9.5+py*.3)-.19*py+.018];
    }),.028,6,35);
  }
  let rest:Float32Array|undefined;
  hang(towel,[x,y+1.713,z+.477],(m,w,s)=>{
    const t=w.elapsed/HZ, pressure=s.streams.find(j=>j.style==='cloth')?.dy??.5;
    const pos=m.geometry.getAttribute('position');
    if(!rest)rest=Float32Array.from(pos.array);
    for(let i=0;i<pos.count;i++){
      const px=rest[3*i],py=rest[3*i+1],pz=rest[3*i+2];
      const f=1-px*px*.362;
      pos.setY(i,py+f*(pressure-.86)*.51+.068*sin(t*4.31+px*2.17+py*.74));
      pos.setZ(i,pz+.106*sin(t*2.88+px*6.27));
    }
    pos.needsUpdate=true;
    m.geometry.computeVertexNormals();
  });
}

export function kitchen(a:Carving,w:Passage,hang:Hang){
  for(const side of pair) {
    pantry(a,side*8.331,-.714,-5.319);
    for(let i=0;i<5;i++){
      const x=side*(i*1.688+.834);
      pans(a,x,7.218,-5.063,.672+.302*sin(i*1.34+.3),i+1);
      pans(a,x-.187*side,-4.88,-4.872,.611+.32*cos(i*33),i+3);
    }
    for(let j=0;j<4;j++){
      const y=4.206-j*3.989;
      const x=side*5.61;
      a.rod(mahogany,[x,y,-6.879],.204,4.012);
      a.rod(copper,[x,y+1.777,-6.879],.275,.2);
      a.pipe(copper,[[x,y,-6.878],[x-side*.81,y+.22,-6.131],[x-side*.77,y-.29,-5.671]],.066,7,9);
      a.rod(pot,[x-side*.77,y-.37,-5.658],.138,.29,undefined,.468);
      a.ball(glow,[x-side*.77,y-.508,-5.658],.264,undefined,10);
    }
  }
  for(const h of [7.346,-4.776])a.rod(brass,[0,h,-5.044],.137,21,flat);
  const x=-w.route*2.316;
  for(let i=0;i<5;i++) {
    const u=x+(i-2)*1.063;
    a.box(i%2?mahogany:cardinal,[u,.57,-7.172],[1.046,8.398,.56]);
    for(let y=-2;y<4;y++)a.box(trim,[u,y+.232,-6.867],[1.071,.041,.14]);
  }
  a.box(ink,[x,.459,-6.77],[4.574,3.988,.292],.141);
  a.ring(brass,[x,1.774,-6.671],2.273,.181,undefined,31,pi);
  port(a,x,1.677,-6.431,1.803,'#6a2c2a',pot);
  for(let i=-5;i<=5;i++)a.rod(copper,[x+.278*i,.439,-6.22],.074,2.528,undefined,.089,8);
  a.box(pot,[x,4.174,-6.779],[6.68,.46,.971],.134);
  a.rod(copper,[x,5.251,-6.821],1.28,1.997,undefined,3.012,8);
  turbine(a,2.1*w.route,.403,-4.301,hang);
}

function crown(a:Carving,x:number,y:number,z:number,k:number) {
  for(let i=-2;i<=2;i++){
    const v=tau*i/5;
    const h=(.861+.19*cos(v))*k,px=x+i*.302*k;
    a.rod(brass,[px,y+h*.5,z],.089*k,h,[0,0,-i*.18],.29*k,9);
    a.ball(i===0?glow:leaf,[px+sin(i*.18)*h*.5,y+h,z],.103*k,undefined,9);
  }
  a.box(trim,[x,y+.089*k,z],[1.34*k,.39*k,.55*k],.07);
  for(let j=-1;j<=1;j++)a.box(j===0?coral:mint,[x+.387*j*k,y+.077*k,z+.278*k],[.142*k,.142*k,.108*k],.018,[0,0,pi/4]);
}

export function penthouse(a:Carving,hang:Hang) {
  for(const side of pair){
    const x=side*4.836;
    for(let j=0;j<3;j++){
      const y=2.58-j*6.824,z=-7.614;
      // Royal suite. Giant padded headboards, pearl lights and gilded fans.
      a.box(plum,[x,y,z-.11],[6.19,7.11,.53]);
      a.ring(trim,[x,y+.253,z+.334],2.576,.122,undefined,33,pi);
      a.ring(leaf,[x,y+.253,z+.374],2.349,.044,undefined,33,pi);
      for(let i=-5;i<=5;i++){
        const u=.246*i;
        a.ball(i%2?violet:plum,[x+1.174*sin(u),y+cos(u)*1.174+.129,z+.247],
          [.318,1.091,.275],[0,0,-u],9);
        a.ball(brass,[x+1.681*sin(u),y+1.681*cos(u)+.129,z+.516],.063,undefined,7);
      }
      a.box(violet,[x,y-.644,z+.536],[4.944,.581,1.691],.163);
      a.box(trim,[x,y-.912,z+.547],[5.077,.235,1.742],.118);
      for(const s of pair) {
        a.ball(shell,[x+s*1.769,y-.065,z+.697],[.684,.366,.375],[0,0,.37*s],11);
        const px=x+s*2.841;
        a.rod(brass,[px,y-.12,z+.416],.049,2.96);
        a.ball(glow,[px,y+1.349,z+.418],.211);
        a.ring(leaf,[px,y+1.358,z+.441],.37,.033);
      }
      crown(a,x,y+2.106,z+.669,.79);
    }
    column(a,side*8.575,-14.141,-4.886,.614,22.079);
    column(a,side*1.969,-14.125,-5.672,.329,21.861);
    for(let k=0;k<8;k++){
      const y=6.322-k*2.66;
      a.rod(brass,[side*1.969,y,-5.672],.359,.141);
      a.rod(brass,[side*8.575,y,-4.886],.64,.166);
      a.box(ink,[side*2.084,y,-5.354],[.457,.392,.097],.079);
      a.ball(mint,[side*2.084,y,-5.288],.098,undefined,7);
    }
    a.rod(trim,[side*1.521,-2.681,-4.5],.059,22.67);
    a.rod(ink,[side*1.348,-2.681,-4.502],.037,22.67);
    starfish(a,side*8.493,1.458,-4.306,.462,leaf,.1*side);
  }
  for(const y of [6.982,-1.994,-8.821]) {
    a.box(ink,[0,y,-5.083],[20,.73,1.074],.094);
    for(const k of pair)a.box(trim,[0,y+.282*k,-4.564],[20,.083,.281]);
    for(let i=-17;i<=17;i++)a.box(i%2===0?brass:violet,[i*.547,y,-4.518],[.231,.231,.064],.023,[0,0,.785]);
  }
  const car=a.part();
  car.box(ink,[0,0,0],[2.929,2.634,.861],.203);
  car.box(moss,[0,0,.327],[2.681,2.397,.426],.193);
  for(let i=-5;i<=5;i++){
    car.box(i%2===0?copper:trim,[i*.187,-.196,.532],[.16,1.636,.083],.029);
    car.ball(leaf,[i*.187,.734,.589],.045,undefined,7);
  }
  crown(car,0,-.418,.691,.98);
  for(const side of pair)car.rod(leaf,[side*1.199,0,.538],.064,2.409);
  hang(car,[0,3,-4.993],(m,w)=>{
    const t=w.elapsed/HZ;
    m.position.y=2.42+.75*sin(t*.64);
  });
  for(let j=-3;j<=3;j++) {
    a.rod(leaf,[.364*j,6.389,-4.723],.027,1.247+.58*cos(j*.97),undefined,.024,7);
    a.ball(j%2?glow:mint,[j*.364,5.734-.291*cos(j*.97),-4.698],[.089,.175,.094],undefined,8);
  }
}

export function cover(a:Carving) {
  for(const i of [-1,1]){
    a.rod(brass,[i*1.463,.022,-.689],.115,.417);
    a.ring(leaf,[i*1.463,.1,-.689],.122,.027,out,14);
  }
  for(let i=-4;i<=4;i++)a.box(i%2?mint:trim,[.188*i,.033,.917],[.121,.121,.043],.013,[0,0,.785]);
}
