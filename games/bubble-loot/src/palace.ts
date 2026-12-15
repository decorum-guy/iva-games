import { Group, type BufferGeometry, type Mesh, type Object3D } from 'three';
import { Carving, brass, copper, coral, enamel, glow, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';
import { clamp, HZ } from './contact';
import { big, dimensions, LARGE, MOUTH, type Scene } from './resort';
import type { World, Sale } from './voyage';
import type { Glaze } from './glaze';
import type { Finds } from './finds';

const { PI, cos, sin }=Math;
const across:XYZ=[0,0,PI/2], out:XYZ=[PI/2,0,0];
const red:Ink=['#bb2f35',.45,.17], hull:Ink=['#0f596e',.38,.29];
const inside:Ink=['#112c42',.58,.08], sky:Ink=['#00aac4',.36,.1];
const signs:Ink[]=[coral,sky,'#ab3a69','#2bb88c','#ee7746','#4364bf'];
const pair=[-1,1];
const X=3.88, STEP=1.625, BASE=.767;

function pontoon() {
  const a=new Carving();
  a.box(inside,[0,-.013,-.09],[3.57,.537,2.52],.249);
  a.box(hull,[0,.111,-.1],[3.734,.396,2.67],.164);
  for(const y of [.054,.282])a.box(y<.1?red:brass,[0,y,-.1],[3.785,.086,2.693],.034);
  for(const s of pair){
    const x=1.324*s;
    a.rod(copper,[x,.409,0],.198,.782,undefined,.262,12);
    a.rod(brass,[x,.417,0],.224,.156);
    a.box(enamel,[x,.167,1.311],[.231,.376,.14],.052,[0,0,.29*s]);
    // A soft fender on either bow, threaded through the rail.
    a.ring(ink,[1.72*s,-.037,1.24],.251,.11,[0,.348*s,0],21);
    a.pipe(brass,[[1.54*s,.312,1.034],[1.68*s,.201,1.335],[1.79*s,.12,1.399]],.034);
  }
  for(let i=-3;i<=3;i++) {
    const x=.289*i;
    a.ring(leaf,[x,.171,1.266],.079,.024,undefined,10);
    a.rod(i===0?glow:mint,[x,.171,1.26],.071,.048,out,undefined,10);
  }
  a.box(copper,[0,.473,-.12],[3.571,.134,2.463],.057);
  a.box(leaf,[0,.555,-.078],[3.69,.062,2.492],.023);
  return a;
}

function gallery(paint:Ink) {
  const a=new Carving();
  a.box(paint,[0,.69,-.61],[3.16,1.55,1.433],.198);
  a.box(inside,[0,.69,.059],[2.91,1.417,.22],.11);
  a.box(hull,[0,.685,.163],[2.77,1.29,.041]);
  for(let i=-6;i<=6;i++){
    a.box('#10445c',[i*.205,.687,.187],[.181,1.285,.024]);
  }
  for(const s of pair) {
    const x=s*1.521;
    a.rod(brass,[x,.686,.702],.088,1.515,undefined,.108,10);
    for(const y of [.061,1.263])a.rod(leaf,[x,y,.705],.148,.159,undefined,undefined,10);
    a.box(paint,[x,.73,-.047],[.21,1.55,1.582],.067);
    a.rod(glow,[x,.686,.816],.032,.802,undefined,undefined,7);
    a.pipe(brass,[[x,.803,.762],[x*.87,1.217,.798],[x*.471,1.285,.786]],.034);
    a.ball(leaf,[x,1.352,.764],.135,undefined,9);
  }
  for(const z of [-.991,.934])a.rod(ink,[0,-.113,z],.086,3.54,across);
  a.box(inside,[0,-.1,-.027],[3.427,.197,2.33],.069);
  a.box(brass,[0,-.027,.001],[3.488,.064,2.374],.031);
  a.box(paint,[0,1.384,-.088],[3.413,.098,2.228],.044);
  a.rod(glow,[0,1.254,.531],.05,1.816,across);
  a.rod(leaf,[0,1.368,1.005],.04,3.458,across);
  for(let i=-5;i<=5;i++){
    const c=i%2?paint:enamel;
    a.ball(c,[i*.316,1.307,.946],[.167,.137,.115],undefined,8);
    a.box(c,[i*.316,1.401,.721],[.318,.134,.604],.042,[-.27,0,0]);
  }
  return a;
}

function bridge() {
  const a=new Carving();
  for(const side of pair) {
    const x=side*2.554;
    for(const z of [-.673,.56]) {
      a.rod(hull,[x,1.877,z],.131,2.982);
      a.rod(leaf,[x+side*.037,1.818,z+.121],.023,2.73);
      for(let j=0;j<3;j++)a.rod(brass,[x,.693+j*1.214,z],.176,.175);
    }
    a.pipe(copper,[[x,.588,.1],[x-side*.186,2.725,.193],[side*1.906,3.25,.285],[side*.9,3.365,.3]],.093);
    a.pipe(leaf,[[x,.558,.22],[x-side*.186,2.725,.331],[side*1.906,3.25,.402],[side*.9,3.365,.434]],.029);
    // Paddle wheel above the spray line.
    a.ring(copper,[side*5.325,.521,-.251],.658,.105);
    a.ring(leaf,[side*5.325,.521,-.158],.667,.033);
    for(let i=0;i<6;i++)a.rod(hull,[side*5.325,.521,-.274],.047,1.41,[0,0,i*PI/6],undefined,7);
  }
  a.box(ink,[0,3.514,.308],[5.073,.272,2.682],.121);
  a.box(leaf,[0,3.532,.303],[5.106,.102,2.735],.049);
  a.box(enamel,[0,4.259,-.156],[3.954,1.301,2.177],.282);
  for(const side of pair){
    a.rod(ink,[side*1.438,4.207,.887],.407,.181,out);
    a.ring(brass,[side*1.438,4.207,.99],.382,.073);
    a.rod(sky,[side*1.438,4.207,1.002],.313,.057,out);
    a.ball(glow,[side*1.438-.118,4.319,1.036],[.087,.061,.014],[0,0,.718]);
    a.pipe(hull,[[side*.93,4.759,-.526],[side*1.693,5.379,-.647],[side*1.863,5.914,-.586]],.176);
    a.rod(red,[side*1.856,5.86,-.59],.234,.264);
    a.ring(leaf,[side*1.856,6.014,-.59],.236,.051,out);
  }
  a.box(brass,[0,5.018,-.115],[4.269,.302,2.577],.141);
  a.rod(ink,[0,5.297,-.091],.317,.616,undefined,.407);
  for(let i=0;i<4;i++)a.ring(brass,[0,5.179+i*.097,-.091],.382-i*.02,.042,out);
  a.box(inside,[0,4.302,.932],[1.719,1.387,.363],.141);
  a.box(red,[0,4.43,1.138],[1.522,1.011,.092],.046);
  for(let i=-3;i<=3;i++) {
    a.box('#ae273b',[i*.204,4.418,1.19],[.163,.923,.023]);
    a.ball(i%2?red:enamel,[i*.234,4.775,1.422],[.134,.17,.274],[-.111,0,0]);
  }
  // Three gilt balls, traditional pawnbroker's sign.
  a.rod(leaf,[0,4.644,1.454],.044,1.138,across);
  for(const i of [-1,0,1]){
    const x=i*.434,y=i?4.219:3.98;
    a.rod(brass,[x,(y+4.57)*.5,1.448],.026,4.57-y);
    a.ball(leaf,[x,y,1.448],.201,undefined,14);
  }
  a.box(brass,[0,3.746,1.463],[4.425,.079,.074],.037);
  for(const side of pair)for(let i=0;i<5;i++){
    const x=(1.054+i*.289)*side;
    a.rod(ink,[x,3.946,1.458],.027,.538);
    a.ball(leaf,[x,4.223,1.458],.067,undefined,7);
    if(i===0)a.rod(brass,[side*1.612,4.175,1.452],.042,1.27,across);
  }
  return a;
}

function dome(paint:Ink) {
  const a=new Carving();
  a.box(brass,[0,0,-.076],[3.554,.223,2.4],.099);
  a.box(paint,[0,.15,-.076],[3.409,.158,2.25],.076);
  for(const s of pair){
    const x=1.342*s;
    a.rod(leaf,[x,.286,.632],.072,.445);
    a.ball(glow,[x,.556,.632],.124);
    a.pipe(brass,[[x,.477,.631],[x*.651,.236,.751],[0,.531,.715]],.036);
  }
  a.rod(ink,[0,.358,0],.997,.288,undefined,1.116,26);
  for(let i=0;i<16;i++){
    const t=i*tau/16;
    a.box(i%2?glow:mint,[sin(t)*1.042,.351,cos(t)*1.042],[.202,.185,.085],.034,[0,t,0]);
  }
  a.ring(leaf,[0,.553,0],1.061,.057,out);
  const curve:[number,number][]=[[.49,1.19],[.617,1.026],[.796,.747],[1.028,.413],[1.306,.137],[1.51,.062]];
  a.lathe(paint,[0,0,0],curve,24);
  for(let i=0;i<12;i++){
    const t=i*tau/12;
    a.pipe(leaf,curve.map(([y,r])=>[sin(t)*r,y,cos(t)*r]),.035,6,8);
  }
  a.rod(leaf,[0,1.621,0],.038,.373);
  a.ball(brass,[0,1.51,0],.138);
  a.ball(glow,[0,1.826,0],.093);
  return a;
}
function weathervane() {
  const a=new Carving();
  // A whale-sized gilt puffer with a wind-up moustache and a top hat.
  a.ball(coral,[0,.277,-.108],[1.083,.886,.866],undefined,24);
  a.ball(leaf,[0,.127,.097],[1.023,.761,.895],undefined,24);
  a.ball(enamel,[0,-.017,.486],[.836,.524,.536],undefined,16);
  for(const s of pair) {
    for(let i=0;i<3;i++) {
      a.ball(i===1?red:coral,[s*1.061,.234-.153*i,0],[.397,.151,.117],[0,0,s*(.63-i*.323)],10);
    }
    const x=.429*s;
    a.ball(enamel,[x,.51,.792],[.287,.297,.184]);
    a.ring(brass,[x,.51,.895],.27,.048,undefined,24);
    a.ball(ink,[x-.051*s,.493,.946],[.134,.183,.09]);
    a.ball('#fffcdf',[x-.086*s,.565,1.033],.05);
    a.pipe(ink,[[.169*s,.078,1.039],[.489*s,-.013,1.078],[.759*s,.068,.961],[.793*s,.237,.964],[.698*s,.204,.975]],.072,8,13);
    for(let i=0;i<5;i++)a.ball(brass,[s*(.68+.187*cos(i*.9)),.274+.117*sin(i*1.52),.722-i*.016],.058,undefined,8);
  }
  a.ball(red,[0,.117,1.086],[.246,.112,.094]);
  a.rod(inside,[0,-.131,1.01],.135,.045,out);
  a.ring(coral,[0,-.131,1.049],.126,.04);
  a.rod(ink,[0,1.019,.017],.731,.097,undefined,.739,24);
  a.rod(ink,[0,1.314,.017],.541,.543,undefined,.442,24);
  a.rod(sky,[0,1.229,.016],.485,.171,undefined,.456);
  a.ring(leaf,[0,1.586,.016],.545,.025,out);
  a.ball(leaf,[0,1.221,.482],.129);
  return a;
}
function garland() {
  const a=new Carving();
  for(const side of pair) {
    const cord:XYZ[]=[];
    for(let i=0;i<=12;i++) {
      const t=i/12, x=side*(.06+t*3.82), y=5.266+1.79*t-1.773*t*(1-t), z=.83*(1-t);
      cord.push([x,y,z]);
      if(i&&i<12) {
        const c=[mint,glow,coral,enamel][i%4];
        a.rod(c,[x,y-.136,z],.161,.286,[0,0,-.089*(i-1)*side],.003,4);
      }
    }
    a.pipe(brass,cord,.018);
  }
  return a;
}

/** One pin for each paid find, one display case for each district we brought
 * something back from. A missed district leaves no souvenir of its own. */
export function exhibits(sales:Sale[]) {
  const selected:Sale[][]=Array.from({length:6},()=>[]);
  for(const sale of sales)selected[sale.leg].push(sale);
  return selected.map((items,index)=>({
    count:items.length,first:items[0]?.tick,
    pick:items.find(s=>s.kind===LARGE[index])??items.find(s=>big(s.kind))??items[0],
  }));
}

type Display={
  root:Group; pins:Mesh; base:Mesh; id?:number;
  object?:Object3D; birth:number; side:number;
};

export class Palace {
  readonly root=new Group();
  private glaze:Glaze;
  private finds:Finds;
  private cases:Display[]=[];
  private own=new Set<BufferGeometry>();
  private sign?:Mesh;
  private crown:Mesh[]=[];
  private bunting?:Mesh;
  private double?:Mesh;
  private last='';
  private receipts:ReturnType<typeof exhibits>=[];
  private memory='';
  constructor(glaze:Glaze,finds:Finds){this.glaze=glaze;this.finds=finds;}
  private put(parent:Group,a:Carving,x=0,y=0,z=0) {
    const m=a.build(this.glaze.porcelain);
    this.own.add(m.geometry);
    parent.add(m);m.position.set(x,y,z);
    return m;
  }
  private fit(){
    const pin=new Carving();
    for(let j=0;j<32;j++){
      const x=(j%16-7.5)*.198,y=-.111;
      pin.ball(j<16?glow:mint,[x,y+(j<16?.041:-.044),1.149],[.062,.032,.039],undefined,6);
    }
    const pont=this.put(this.root,pontoon(),-X);
    this.put(this.root,bridge());
    const starboard=pont.clone();starboard.position.x=X;this.root.add(starboard);
    this.sign=this.put(this.root,weathervane(),0,5.697,-.035);
    this.bunting=this.put(this.root,garland());
    // Two outreach booms on the final approach, one above each basket.
    const arms=new Carving();
    for(const side of pair) {
      arms.box(ink,[side*9.425,7.615,1.58],[10.113,.291,.607],.118);
      arms.box(brass,[side*9.421,7.653,1.6],[10.13,.098,.634],.041);
      arms.pipe(copper,[[side*4.283,1.111,1.036],[side*6.245,4.677,1.163],[side*10.613,7.493,1.44]],.216,7,10);
      arms.pipe(leaf,[[side*3.94,1.11,1.26],[side*6.032,4.811,1.36],[side*10.4,7.514,1.61]],.071,7,10);
      for (const x of [6.43,13.615]){
        arms.rod(copper,[side*x,7.504,1.578],.374,.578,out);
        arms.ring(leaf,[side*x,7.504,1.896],.341,.069);
      }
    }
    this.double=this.put(this.root,arms);
    for(const paint of [sky,leaf] as Ink[]){
      const cap=this.put(this.root,dome(paint),-X,BASE+STEP*3-.079);
      const twin=cap.clone();twin.position.x=X;this.root.add(twin);
      this.crown.push(cap,twin);
    }
    for(let i=0;i<6;i++) {
      const side=i%2?1:-1;
      const root=new Group();
      this.root.add(root);
      root.position.x=side*X;
      const pins=i===0?this.put(root,pin):this.cases[0].pins.clone();
      if(i>0){pins.geometry=pins.geometry.clone();this.own.add(pins.geometry);root.add(pins);}
      this.put(root,gallery(signs[i]));
      const base=this.put(root,new Carving().ball(inside,[0,.001,.568],[1.123,.042,.417],undefined,14));
      this.cases.push({root,pins,base,side,birth:-999});
    }
  }

  private arrange(w:World,t:number) {
    this.receipts=exhibits(w.sales);
    const stories=[0,0];
    for(const [i,p] of this.cases.entries()){
      const {count,pick}=this.receipts[i];
      p.root.visible=Boolean(pick);
      if(!pick){p.id=undefined;continue;}
      p.root.position.y=BASE+STEP*stories[i%2]++;
      p.pins.geometry.setDrawRange(0,p.pins.geometry.index!.count*count/32);
      if(pick.id!==p.id||p.object?.name!==pick.kind){
        if(p.object)p.root.remove(p.object);
        p.id=pick.id;
        const obj=this.finds.make(pick.kind).root;
        p.object=obj;p.root.add(obj);obj.name=pick.kind;
        p.birth=t-(w.tick-pick.tick)/HZ;
      }
    }
    const saved=!w.lesson&&w.bank>=w.goal, gold=saved&&w.bank>=w.gold;
    for(const [i,m] of this.crown.entries()){
      m.visible=stories[i%2]>0&&(i>1)===gold;
      m.position.y=BASE+STEP*stories[i%2]-.079;
    }
    this.bunting!.visible=saved&&stories.every(h=>h===3);
  }
  update(w:World,s:Scene,t:number,ending:boolean) {
    if(!this.sign)this.fit();
    const offset=ending||s.nets.length>1?0:s.nets[0];
    const k=[w.seed,w.lesson,w.crew.length].join('/');
    const key=[k,w.sales.length,w.sales.at(-1)?.id,w.bank].join('/');
    if(this.last!==key){
      if(this.memory!==k)for(const p of this.cases)p.id=undefined;
      this.memory=k;this.last=key;this.arrange(w,t);
    }
    const wave=sin(t*1.52), tip=sin(t*1.31);
    this.root.position.set(offset,MOUTH+.217+.048*wave,ending?-.761:-1.986);
    const heave=w.sales.at(-1), age=heave?(w.tick-heave.tick)/HZ:10;
    const kick=age>=0&&age<2&&w.phase==='dive'?Math.exp(-2.66*age)*sin(age*9.5):0;
    this.root.position.y-=.067*kick;
    this.root.rotation.set(.013*wave,ending?.097*sin(t*.4):-.029*tip,tip*.009);
    this.double!.visible=!ending&&s.nets.length>1;
    const size=this.double!.visible?.47:1;
    this.root.scale.set(size,size,1);
    this.sign!.rotation.y=.38*sin(t*.95);
    this.sign!.rotation.z=.084*tip+.19*kick;
    this.sign!.position.y=5.697+.087*wave+.39*kick;
    const height=[0,0];
    for(const [i,p] of this.cases.entries()){
      const {first,pick}=this.receipts[i];
      if(!pick||!p.object)continue;
      const life=(w.tick-first)/HZ;
      const grow=ending?1:clamp((life-.48)*1.6,.001,1);
      const u=1-grow;
      p.root.scale.y=1-u*u*(1-2.7*grow);
      p.root.position.y=BASE+height[i%2];
      height[i%2]+=STEP*p.root.scale.y;
      const [x,y]=dimensions(pick.kind);
      const size=Math.min(1.279/x,.588/y);
      const drop=clamp((t-p.birth-.67)*1.52,0,1);
      p.object.scale.setScalar(size*Math.max(.001,1-(1-drop)**3));
      p.object.position.set(0,.027+size*y+(1-drop)*.25,.704);
      p.object.rotation.set(0,-p.side*.142+.052*sin(t+i),.16*(1-drop)*sin(drop*tau));
      p.base.scale.x=Math.min(1,x*size);
    }
    for(const [i,m] of this.crown.entries()){
      const rise=height[i%2];
      m.position.y=BASE+rise-.079;
      m.scale.y=Math.min(1,rise/STEP);
    }
  }
  close(){
    for(const g of this.own)g.dispose();
    this.own.clear();this.root.clear();this.cases=[];this.crown=[];
  }
}
