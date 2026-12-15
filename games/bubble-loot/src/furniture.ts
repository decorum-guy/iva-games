import { Carving, brass, copper, coral, glow, enamel, fabric, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';
import { duck, up, type Hinge } from './trinkets';

const {sin,cos,abs,sign,PI}=Math;
const iron:Ink=['#17374b',.43,.44], steel:Ink=['#5c9293',.36,.62];
const red:Ink=['#d33126',.36,.21], teak:Ink=['#a03d27',.53,.08], plum:Ink=['#54172d',.54,.12];
const flat:XYZ=[0,0,PI/2];
const both=[-1,1];

function screw(a:Carving,x:number,y:number,z:number,r=.048) {
  a.rod(copper,[x,y,z],r,.038,up,r,7);
  a.ball(leaf,[x,y,z+.016],[r*.73,r*.73,.031],undefined,8);
  a.box('#69432f',[x,y,z+.045],[r*1.03,.012,.007],0,[0,0,.68]);
}
function plaque(a:Carving,m:Ink,x:number,y:number,z:number,w:number,h:number,l=.031) {
  const rim:XYZ[]=[];
  for(let i=0;i<4;i++){
    const sx=i===0||i===3?-1:1, sy=i>=2?1:-1;
    const k=Math.min(w,h)*.18;
    const corner=(u:number,v:number):XYZ=>[x+sx*(w*.5-k*u),y+sy*(h*.5-k*v),z];
    if(i===1||i===3)rim.push(corner(1,0),corner(.29,.29),corner(0,1));
    else rim.push(corner(0,1),corner(.29,.29),corner(1,0));
  }
  a.pipe(m,rim,l,7,40,true);
}
function paw(a:Carving,x:number,y:number,z:number,k=1){
  const u=Math.sign(x);
  a.ball(copper,[x,y+.089*k,z],[.114*k,.082*k,.117*k],undefined,9);
  a.ball(brass,[x-u*.021*k,y+.147*k,z],[.084*k,.155*k,.092*k],[0,0,u*.21],10);
  a.box(copper,[x+u*.026*k,y+.022*k,z],[.267*k,.044*k,.245*k],.016);
  for(let i=-1;i<=1;i++)a.ball(leaf,[x+i*.056*k,y+.051*k,z+.057*k],[.043*k,.051*k,.07*k],undefined,8);
}

export function safe(a:Carving,part:Hinge) {
  const sea:Ink=['#0f7d83',.36,.32], stone:Ink=['#12344d',.31,.1];
  for(const s of both) for(const z of [-.35,.35]){
    const x=s*.826;
    a.rod(iron,[x,-.485,z],.081,.284,undefined,.072,9);
    a.rod(brass,[x,-.524,z],.098,.131,undefined,.083,12);
    a.ball(copper,[x,-.646,z],[.148,.082,.135]);
    a.ball(red,[x+s*.055,-.666,z],[.194,.081,.164]);
    a.box(iron,[x+s*.049,-.723,z],[.373,.056,.309],.028);
    a.ring(leaf,[x,-.592,z],.095,.019,up,12);
    for(let i=0;i<3;i++)a.rod(leaf,[x+s*(.009+.037*i),-.608-i*.013,z],.012,.253,up,.012,6);
  }
  a.box(iron,[0,.15,0],[2.107,1.176,1.078],.17);
  a.box(sea,[0,.158,0],[2.064,1.18,1.094],.154);
  a.box(iron,[0,.153,.477],[1.853,1.029,.182],.116);
  a.box(sea,[0,.153,.507],[1.704,.939,.164],.08);
  plaque(a,brass,0,.153,.559,1.883,1.051,.045);
  plaque(a,leaf,0,.153,.579,1.647,.887,.022);
  for(const s of both){
    a.rod(brass,[.838,.154+s*.248,.581],.058,.251);
    a.rod(leaf,[.838,.154+s*.248,.581],.067,.073);
    for(const k of both) screw(a,.737*s,.147+k*.362,.59,.041);
    a.box(copper,[s*.915,.45,0],[.079,.556,1.126],.037);
    a.box(steel,[s*.953,-.162,0],[.096,.539,1.106],.039);
  }
  a.box(ink,[0,.74,0],[.912,.021,.111],.01);
  a.box(brass,[0,.742,.089],[1.014,.016,.03]);
  a.rod(stone,[-.193,.153,.588],.369,.054,up,.374,36);
  a.ring(leaf,[-.193,.153,.618],.35,.025,undefined,36);
  for(let i=0;i<32;i++){
    const u=i*tau/32;
    a.box(i%4?enamel:glow,[-.193+sin(u)*.309,.153+cos(u)*.309,.619],[.016,i%4?.037:.062,.016],0,[0,0,-u]);
  }
  const lock=part('Lock',[-.193,.153,.648]);
  lock.rod(brass,[0,0,0],.247,.107,up,.238,23);
  lock.ring(copper,[0,0,.054],.194,.032);
  lock.rod(ink,[0,0,.065],.176,.047,up,.17,18);
  for(let i=0;i<3;i++){
    const u=tau*i/3;
    lock.rod(leaf,[sin(u)*.099,cos(u)*.099,.116],.028,.24,[0,0,-u],.045,9);
    lock.ball(i===0?red:brass,[sin(u)*.226,cos(u)*.226,.115],.052);
  }
  lock.rod(leaf,[0,0,.142],.073,.056,up,.077,8);
  a.rod(brass,[.464,.161,.622],.159,.062,up);
  a.rod(iron,[.464,.193,.658],.055,.019,up);
  a.rod(iron,[.464,.129,.658],.029,.099,undefined,.049);
  a.pipe(leaf,[[.294,-.082,.616],[.468,-.128,.615],[.644,-.082,.616]],.022);
  for(let j=0;j<3;j++)a.ball(j===0?mint:brass,[.34+j*.122,.429,.594],.039);
}

/** A rounded elliptical bath is hollow all the way to its enamel floor.
 * Winding of the inner surface follows the return lip. */
export function bath(a:Carving,part:Hinge,gold:boolean) {
  const h=gold?.58:.49, width=gold?1.51:1.29;
  const cloth:Ink=gold?['#ed9722',.29,.74]:['#93e7da',.27,.15];
  const rim=gold?leaf:enamel;
  const rimY=gold?.13:.183;
  const corner=(v:number)=>sign(v)*Math.pow(abs(v),.68);
  const at=(u:number,v:number):XYZ=>{
    const f=corner(sin(tau*u)),z=corner(cos(tau*u));
    const belly=v*.87+.13*(1-(1-v)**3);
    return [(width-.065)*(.746+.254*belly)*f,
      -h+.166+(h+rimY-.166)*v+(.092+.076*f)*f*f*v*v,
      .524*z*(.72+.28*belly)];
  };
  const path=(v:number)=>Array.from({length:44},(_,i)=>at(i/44,v));
  a.add(fabric(44,8,at),cloth,[0,0,0]);
  a.add(fabric(44,5,(u,v)=>{
    const p=at(u,1-v*.85);
    return [p[0]*(.952-.28*v),p[1],p[2]*(.90-.26*v)];
  }),enamel,[0,0,0]);
  a.box(cloth,[0,-h+.177,0],[width*1.485,.121,.709],.061);
  a.pipe(copper,path(.012),.038,6,46,true);
  a.pipe(brass,path(.159),.018,6,48,true);
  a.pipe(rim,path(1),.064,9,65,true);
  a.pipe(gold?enamel:brass,path(.887),.017,6,58,true);
  for(const s of both)for(const z of [-.31,.31]){
    const edge=s*(width-.158);
    paw(a,edge,-h,z,.93);
    a.pipe(brass,[[edge,-h+.096,z],[edge-.039*s,-h+.218,z],[s*(width-.388),-h+.222,z]],.062,8,7);
    // The brass carriage runs from a real corner foot up to the towing ring.
    a.pipe(gold?leaf:brass,[[edge,-h+.093,z],[edge+.069*s,-h+.244,z],[edge+.079*s,.008,z],
      [s*(width-.144),.169,z],[s*(width-.225),.092,z]],.042,8,13);
  }
  for(const s of both){
    const grip=s*(width-.13);
    a.rod(brass,[grip,0,.101],.063,.905,up);
    a.pipe(copper,[[grip,.01,.514],[grip-s*.157,-.063,.473],[grip-s*.266,-.066,.345]],.049,8,9);
    a.ring(leaf,[grip,.0,.453],.086,.027);
    a.rod(leaf,[grip,-h+.155,0],.035,.681,up);
  }
  for(let i=-5;i<=5;i++){
    const u=i*.024;
    const p=at(u,.516);p[2]+=.01;
    a.box(gold?leaf:enamel,p,[.093,.093,.027],.018,[0,tau*u,.785]);
  }
  const x=-width+.193;
  a.pipe(brass,[[x,-.177,-.103],[x-.021,h-.129,-.106],[x+.138,h-.082,-.105],[x+.204,h-.184,-.104]],.033,8,15);
  a.rod(leaf,[x+.208,h-.192,-.103],.045,.049,undefined,.057);
  a.rod(brass,[x,h-.172,-.074],.019,.361,up);
  a.ball(coral,[x,h-.172,.112],.057);
  a.ball(mint,[x,h-.172,-.257],.057);
  if(gold) {
    const toy=part('Duck',[.47,.24,-.066],.827);
    duck(toy);
    toy.lathe(leaf,[-.142,.333,0],[[0,.121],[.037,.123],[.095,.153]],12);
    toy.ball(coral,[-.142,.399,.139],.029);
  }
  const foam=part('Foam',[0,rimY-.041,-.052]);
  for(let k=0;k<15;k++){
    const r=.098+.067*(1+sin(k*37))*.5, x=(k/14-.5)*(width*1.4);
    foam.ball(k%5===3?mint:enamel,[x,.04+.048*sin(k*9),.088+.133*cos(k*8)],r,undefined,8);
    if(k%2===0)foam.ball(enamel,[x+.09,.117,.228],r*.69,undefined,8);
  }
  if(!gold){
    const brush=part('Brush',[.476,.169,-.185]);
    brush.rod(copper,[0,.127,0],.027,.276,[0,0,-.46]);
    brush.ball(leaf,[.083,.243,0],[.092,.039,.079],[0,0,-.46]);
  }
}

export function dresser(a:Carving,part:Hinge) {
  for(const s of both)for(const z of [-.377,.377])paw(a,s*1.048,-.64,z,1.07);
  a.box(plum,[0,.063,0],[2.286,1.076,.956],.083);
  for(const s of both) {
    a.box(teak,[0,.075+s*.512,0],[2.408,.105,1.057],.047);
    a.box(leaf,[0,.073+s*.482,.027],[2.429,.032,1.065],.014);
    a.rod(copper,[s*1.029,.065,.445],.089,.932);
    for(const y of [-.325,.45])a.ring(brass,[s*1.029,y,.445],.087,.021,up);
  }
  for(let i=0;i<3;i++) {
    const y=-.226+.299*i;
    const d=i===2?part('Drawer',[0,y,.477]):a;
    const cy=i===2?0:y,z=i===2?0:.477;
    if(i===2)d.box(plum,[0,cy,-.276],[1.8,.25,.588],.016);
    d.box(teak,[0,cy,z],[1.906,.271,.133],.047);
    plaque(d,brass,0,cy,z+.065,1.73,.199,.012);
    for(const s of both){
      d.ball(brass,[.589*s,cy,z+.093],[.061,.052,.045]);
      d.ring(leaf,[.589*s,cy-.036,z+.138],.059,.014,undefined,14);
    }
    d.rod(leaf,[0,cy,z+.068],.046,.023,up,.056,6);
  }
  const sock=part('Sock',[.32,.497,.631]);
  sock.pipe('#e55875',[[0,0,-.119],[0,0,.122],[-.015,-.202,.157],[.01,-.296,.159],[.116,-.329,.172]],.072,9,12);
  for(const y of [-.082,-.161])sock.rod(enamel,[0,y,.15],.082,.04);
  sock.ball(enamel,[.106,-.326,.173],[.082,.074,.081]);
}

export function stove(a:Carving,part:Hinge){
  for(const s of both)for(const z of [-.323,.323])paw(a,s*.998,-.66,z,.934);
  a.box(iron,[0,-.039,0],[2.259,.963,1.027],.118);
  a.box(red,[0,-.039,.044],[2.223,.922,1.033],.091);
  for(const y of [.365,-.461])a.box(brass,[0,y,.011],[2.272,.052,1.109],.019);
  a.box(iron,[-.175,-.123,.54],[1.379,.535,.069],.032);
  plaque(a,leaf,-.175,-.123,.568,1.402,.539,.029);
  for(let i=0;i<10;i++){
    const x=i*.124-.74;
    a.ball(i%3===0?coral:copper,[x,-.207,.577],[.041,.118,.016],[0,0,-.18],8);
  }
  a.rod(leaf,[-.176,.049,.671],.029,1.042,flat);
  for(const x of [-.686,.33])a.rod(brass,[x,.049,.615],.041,.135,up);
  for(let i=0;i<5;i++){
    const x=-.74+i*.277;
    a.rod(iron,[x,.253,.581],.074,.039,up,.076,12);
    a.rod(enamel,[x,.253,.619],.06,.051,up,.053,14);
    a.box(copper,[x,.253,.651],[.023,.074,.015],.004,[0,0,.53*i]);
  }
  a.rod(brass,[.765,.193,.577],.166,.072,up,.158,18);
  a.rod(enamel,[.765,.193,.61],.136,.032,up);
  const needle=part('Needle',[.765,.193,.646]);
  needle.box(red,[0,.047,0],[.021,.151,.02]);
  needle.ball(ink,[0,0,.013],.027);
  for(let i=0;i<4;i++)a.box(copper,[.718,-.162-.059*i,.568],[.219,.026,.062],.008);
  for(const x of [-.696,.006,.743]){
    a.rod(iron,[x,.436,.004],.264,.062,undefined,.278);
    a.ring(brass,[x,.467,0],.185,.019,up,16);
  }
  for(const i of both)a.pipe(steel,[[i*1.057,.36,-.383],[i*1.098,.574,-.303],
    [i*1.098,.574,.304],[i*1.056,.368,.393]],.046,8,10);
  const lid=part('Lid',[0,.47,0]);
  lid.lathe(steel,[0,0,0],[[0,.343],[.045,.319],[.082,.206],[.105,.081],[.102,.021]],20);
  lid.ring(leaf,[0,.021,0],.328,.018,up);
  lid.ball(ink,[0,.13,0],[.098,.048,.077]);
}
