import { Euler, Group, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three';
import { clamp, HZ } from './contact';
import { winch, WINCH_TIME } from './winch';
import { Carving, brass, copper, coral, enamel, glow, ink, leaf, tau, type Ink, type XYZ } from './carving';
import type { Company, Rig } from './cast';
import { playGrand } from './actors';
import { bath, dresser, safe, stove } from './furniture';
import { buoy, cake, cheese, duck, type Hinge } from './trinkets';
import { big, dimensions, MOUTH, type Kind, type Scene } from './resort';
import { load, type Cargo, type World } from './voyage';
import type { Glaze } from './glaze';

const pi=Math.PI;
const horizontal:XYZ=[pi/2,0,0];
const berry:Ink=['#ec4272',.37,.11];
const black:Ink=['#100e21',.32,.08], lacquer:Ink=['#a72c44',.36,.17];
const jade:Ink=['#16a19f',.29,.21];

function baseLamp(a:Carving,y:number){
  a.lathe(copper,[0,y,0],[[0,.21],[.019,.289],[.055,.287],[.077,.219],[.105,.161],[.124,.083]]);
  a.ring(leaf,[0,y+.045,0],.273,.021,horizontal);
  a.ring(brass,[0,y+.093,0],.169,.015,horizontal);
}
function fringe(a:Carving,y:number,width:number,body:Ink,piping:Ink,top:number,n=21) {
  a.rod(body,[0,y+.136,0],top,.269,undefined,width,n);
  a.ball(glow,[0,y+.056,0],[.104,.112,.104]);
  for(let i=0;i<n;i++) {
    const t=i*tau/n, x=Math.cos(t),z=Math.sin(t);
    a.pipe(i%3?piping:leaf,[[top*x,y+.26,top*z],[(top*.43+.57*width)*x,y+.12,(top*.43+.57*width)*z],[width*x,y,width*z]],.008,5,4);
    a.ball(piping,[width*x,y-.031,width*z],[.017,.041,.016],undefined,6);
  }
  a.ring(leaf,[0,y,0],width,.015,horizontal,n);
  a.ring(brass,[0,y+.27,0],top,.011,horizontal,n);
}
function flamingo(a:Carving) {
  baseLamp(a,-.6);
  a.rod(leaf,[-.05,-.319,0],.023,.34);
  a.pipe(coral,[[.031,-.457,.076],[-.027,-.316,.099],[.128,-.343,.12],[.054,-.157,.092]],.017);
  a.ball(berry,[.002,-.141,0],[.215,.137,.144],[0,0,.24],17);
  for(let i=0;i<3;i++){
    a.ball(i===0?lacquer:berry,[.069+i*.031,-.093+i*.022,.106],[.149,.068,.053],[0,0,.17+i*.15],11);
  }
  a.pipe(berry,[[-.122,-.124,0],[-.211,-.014,0],[-.103,.097,0],[-.149,.198,.0]],.05,9);
  a.ball(berry,[-.169,.173,0],[.114,.089,.092]);
  a.ball(enamel,[-.194,.187,.079],.037);
  a.ball(black,[-.204,.185,.108],.019,undefined,8);
  a.pipe(enamel,[[-.232,.177,.019],[-.289,.151,.02],[-.305,.118,.021]],.041,8,7);
  a.pipe(ink,[[-.291,.144,.02],[-.305,.108,.021],[-.272,.06,.021]],.032,8,6);
  a.rod(brass,[.014,.147,-.046],.024,.454);
  fringe(a,.305,.338,['#ffad38',.43,-.24],['#fff2a1',.46,-.21],.162);
  a.ball(brass,[0,.562,0],.035);
}
function lamp(a:Carving) {
  baseLamp(a,-.51);
  a.lathe(jade,[0,-.418,0],[[.02,.08],[.058,.151],[.14,.189],[.21,.163],[.32,.081],[.405,.072]]);
  for(let j=0;j<9;j++)a.ring(j%3?jade:leaf,[0,-.332+j*.024,0],.167-.003*j,.009,horizontal,16);
  a.lathe(brass,[0,-.074,0],[[0,.088],[.036,.117],[.07,.049],[.32,.035]]);
  a.ball(glow,[0,.185,0],.133);
  fringe(a,.209,.366,glow,brass,.166);
  a.pipe(leaf,[[.17,.239,0],[.161,.12,.028],[.167,.052,.045]],.008);
  a.ball(brass,[.167,.04,.05],.034,undefined,8);
}

function gramophone(a:Carving) {
  for(const x of [-.29,.29])for(const z of [-.174,.174])a.ball(brass,[x,-.418,z],[.073,.044,.069]);
  a.box(lacquer,[0,-.261,0],[.79,.253,.5],.043);
  for(const y of [-.38,-.146])a.box(brass,[0,y,0],[.846,.045,.576],.018);
  a.box(copper,[0,-.263,.248],[.562,.153,.025],.013);
  for(let i=-4;i<=4;i++)a.box(ink,[i*.056,-.264,.266],[.028,.105,.017]);
  a.rod(black,[-.046,-.093,0],.289,.054);
  a.rod(berry,[-.046,-.062,0],.11,.009);
  a.rod(leaf,[-.046,-.046,0],.031,.03);
  a.pipe(brass,[[.289,-.143,-.141],[.294,.112,-.146],[.186,.145,-.143],[.064,.113,-.146]],.047,9,10);
  // A fluted, hollow brass bell facing the audience.
  const rotation:XYZ=[1.152,.0,.632];
  a.lathe(brass,[.046,.005,-.15],[[0,.041],[.151,.06],[.24,.099],[.316,.167],[.385,.309],
    [.425,.325],[.415,.286],[.326,.149],[.22,.082],[.14,.057]],18,rotation);
  const rot=new Quaternion().setFromEuler(new Euler(...rotation));
  const centre=new Vector3(0,.422,0).applyQuaternion(rot).add(new Vector3(.046,.005,-.15));
  const e=new Euler().setFromQuaternion(rot.multiply(new Quaternion().setFromEuler(new Euler(pi/2,0,0))));
  a.ring(leaf,[centre.x,centre.y,centre.z],.312,.022,[e.x,e.y,e.z],24);
  a.lathe(lacquer,[.046,.005,-.15],[[.18,.063],[.24,.085],[.337,.162],[.415,.289],[.327,.13],[.223,.012]],18,rotation);
  a.pipe(brass,[[.313,-.23,.1],[.45,-.222,.086],[.452,-.35,.107]],.018);
  a.ball(black,[.452,-.35,.111],.035);
}

/** Templates share geometry. Each live object keeps its own joints and receipt. */
type Prop={ rig:Rig; kind:Kind; bridle:Mesh; last?:Cargo };
export class Finds {
  readonly root=new Group();
  private company:Company;
  private glaze:Glaze;
  private patterns=new Map<Kind,Mesh>();
  private grips=new Map<Kind,Mesh>();
  private own=new Set<BufferGeometry>();
  private live=new Map<number,Prop>();
  constructor(company:Company,glaze:Glaze) {
    this.company=company;this.glaze=glaze;
  }
  private mesh(a:Carving) {
    const m=a.build(this.glaze.porcelain);
    this.own.add(m.geometry);
    return m;
  }
  private harness(kind:Kind) {
    if(!this.grips.has(kind)) {
      const [x,y]=dimensions(kind),a=new Carving();
      const p=big(kind);
      const z=p?.657:.412;
      for(const sign of p?[-1,1]:[0]) {
        const u=(x-.13)*sign, v=p?0:y-.09;
        a.box(copper,[u,v-.023,z-.124],[.158,.161,.228],.025);
        if(!p){
          const inset=kind==='duck'?-.107:kind==='gramophone'?-.131:0;
          a.pipe(brass,[[inset,v-.048,.014],[inset*.46,v-.018,.191],[u,v,z-.079]],.037,8,7);
        }
        a.rod(ink,[u,v,z-.022],p?.105:.084,.034,horizontal);
        a.ring(leaf,[u,v,z],p?.088:.071,p?.022:.018,undefined,20);
        for(const i of [-1,1])a.ball(brass,[u+i*.092,v,z],.022,undefined,7);
      }
      this.grips.set(kind,this.mesh(a));
    }
    return this.grips.get(kind)!.clone();
  }
  make(kind:Kind):Rig {
    if(kind==='piano')return this.company.take('Grand');
    let template=this.patterns.get(kind);
    if(!template) {
      const a=new Carving();
      const joints:{shape:Carving;name:string;p:XYZ;k:number}[]=[];
      const add:Hinge=(name,p,k=1)=>{
        const shape=new Carving();
        joints.push({shape,name,p,k});
        return shape;
      };
      switch(kind) {
        case 'flamingo':flamingo(a);break;
        case 'lamp':lamp(a);break;
        case 'gramophone':gramophone(a);break;
        case 'duck':duck(a);break;
        case 'buoy':buoy(a);break;
        case 'cheese':cheese(a,add);break;
        case 'cake':cake(a,add);break;
        case 'safe':safe(a,add);break;
        case 'stove':stove(a,add);break;
        case 'dresser':dresser(a,add);break;
        case 'bath':case 'gold':bath(a,add,kind==='gold');break;
        default:throw Error('Missing find '+(kind satisfies never));
      }
      template=this.mesh(a);
      for(const {shape,name,p,k} of joints){
        const joint=this.mesh(shape);
        joint.position.set(...p);joint.scale.setScalar(k);joint.name=name;
        template.add(joint);
      }
      this.patterns.set(kind,template);
    }
    const root=template.clone(true);
    return {root,joint:Object.fromEntries(root.children.map(p=>[p.name,p]))};
  }
  private take(id:number,kind:Kind) {
    let v=this.live.get(id);
    if(v&&v.kind===kind)return v;
    if(v)this.root.remove(v.rig.root);
    const rig=this.make(kind);
    v={rig,kind,bridle:this.harness(kind)};
    rig.root.add(v.bridle);this.root.add(rig.root);
    this.live.set(id,v);
    return v;
  }
  model(id:number) { return this.live.get(id)?.rig.root; }
  update(w:World,t:number,s:Scene) {
    const active=new Set<number>();
    for(const obj of w.cargo){
      const prop=this.take(obj.id,obj.kind),model=prop.rig.root;
      active.add(obj.id);prop.last=obj;
      const progress=clamp((w.tick-obj.born)/24,0,1);
      const back=(1-progress)**2;
      model.position.set(obj.x,obj.y,-back*3.48);
      model.scale.setScalar(1-back*.31);
      model.rotation.z=obj.a;
      prop.bridle.visible=progress>.51;
      animate(prop.rig,w,obj,t,s);
    }
    for(let i=w.sales.length-1;i>=0;i--){
      const v=w.sales[i],age=(w.tick-v.tick)/HZ;
      if(age>WINCH_TIME||v.leg!==w.leg)break;
      active.add(v.id);
      const prop=this.take(v.id,v.kind),model=prop.rig.root;
      const state=winch(v,w.tick);
      model.position.set(state.x,state.y,state.z);
      model.rotation.z=state.a;
      model.scale.setScalar(state.scale);
      prop.bridle.visible=false;
      animate(prop.rig,w,prop.last??load(v,v.x,MOUTH),t,s);
    }
    for(const [id,p] of this.live)if(!active.has(id)){
      this.live.delete(id);this.root.remove(p.rig.root);
    }
  }
  close(){
    for(const g of this.own)g.dispose();
    this.own.clear();this.root.clear();
  }
}

function animate(rig:Rig,w:World,b:Cargo,t:number,s:Scene) {
  const j=rig.joint,age=Math.max(0,(w.tick-b.lastImpact)/HZ);
  const shake=Math.exp(-age*4.5)*Math.sin(age*19);
  const speed=clamp(b.vy,-2,2);
  const tilt=clamp(-b.w,-1,1);
  const lean=clamp(-.17*b.vx-.41*Math.sin(b.a)+.13*tilt,-.7,.7);
  const hum=Math.sin(b.id*11+t*4.68);
  const splash=shake*.18+speed*.029;
  switch(b.kind){
    case 'piano':playGrand(rig,w,b,t,s);break;
    case 'safe':
      j.Lock.rotation.z=lean*1.1+shake*.91+.04*hum+Math.sin(t*2.35)*speed*.15;
      break;
    case 'bath':
      j.Brush.rotation.z=lean*.45+.09*hum+splash;
      j.Foam.rotation.z=.084*lean;
      j.Foam.position.y=.142+splash*.42+.017*hum;
      break;
    case 'gold':
      j.Duck.rotation.z=lean*.56+.079*hum+shake*.41;
      j.Duck.position.y=.24+.016*hum+splash*.6;
      j.Foam.rotation.z=.079*lean;
      j.Foam.position.y=.089+splash*.46-.014*hum;
      break;
    case 'dresser':
      j.Drawer.position.z=.477+clamp(.17*Math.abs(lean)+splash,.01,.217);
      j.Sock.position.z=j.Drawer.position.z+.154;
      j.Sock.rotation.z=lean+.095*hum-.53*shake;
      break;
    case 'stove':
      j.Needle.rotation.z=lean+shake*.47+.173*hum+.51*speed;
      j.Lid.position.y=.47+Math.abs(splash)*.6+.012*Math.max(0,hum);
      j.Lid.rotation.z=tilt*.081+shake*.241;
      break;
    case 'cheese':{
      const out=clamp(1.05-Math.abs(b.w)*.33,.06,1);
      j.Mouse.scale.setScalar(out);
      j.Mouse.rotation.z=-b.a;
      j.Mouse.position.z=.229+.029*out+.013*hum;
      break;
    }
    case 'cake':j.Cherry.rotation.z=lean*.74+.09*hum+shake*.61;break;
  }
}
