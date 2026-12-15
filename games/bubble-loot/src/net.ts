import { Group, type Mesh } from 'three';
import { clamp, HZ, span } from './contact';
import { big, HALF_NET, MOUTH, type Scene } from './resort';
import { Carving, brass, copper, coral, enamel, glow, ink, leaf, mint, tau, type XYZ } from './carving';
import type { Glaze } from './glaze';
import type { World } from './voyage';
import { winch, WINCH_TIME } from './winch';
const { min, max, cos, sin, abs, exp, PI }=Math;
const r=HALF_NET+.069, post=r+.138, pulley=2.48, top=1.93;
const aft=-1.16, cordZ=-.785;
type Hoist = {wheel:Mesh; cord:Mesh; eye:number; rest:number; side:number};
const forward:XYZ=[PI/2,0,0];

// The side seams part in depth when a swimmer guides a load along the
// surface. The two coloured halves keep their original horizontal span.
// The post positions still describe the server's admission interval.
function purse(lip:Carving,mesh:Carving){
  for(const face of [-1,1]){
    const split=.17*face;
    for(let i=0;i<12;i++){
      const angle=(face<0?PI:0)+i*tau/24;
      lip.ring(i%2?coral:enamel,[0,0,split],r,.085,[PI/2,0,angle],5,tau/24+.002);
    }
    const turn:XYZ=[PI/2,0,face<0?PI:0];
    lip.ring(brass,[0,.089,split],r,.036,turn,26,PI);
    lip.ring(ink,[0,-.074,split],r,.026,turn,26,PI);
    const point=(lane:number,f:number):XYZ=>{
      const a=lane*PI/7, radius=r*(1-.41*f*f)+.034*sin(f*PI);
      return [cos(a)*radius,.07+f*(top-.07),
        face*(sin(a)*radius*(.71+.29*f*f)+.12*(1-f))];
    };
    // Finish each diagonal at the seam instead of threading through a
    // load entering from the side. The two panels share a single top ring.
    const slope=2.75;
    for(const spin of [-1,1])for(let j=-2;j<7;j++){
      const lo=max(0,-j/slope),hi=min(1,(7-j)/slope);
      const n=Math.ceil((hi-lo)*9);
      const path:XYZ[]=[];
      for(let k=0;k<=n;k++){
        const f=lo+(hi-lo)*k/n, lane=j+slope*f;
        path.push(point(spin<0?lane:7-lane,f));
      }
      mesh.pipe(spin<0?['#ffdf95',.56,.09]:['#efe3bd',.72,.05],path,.013,5,n*2);
    }
    for(const side of [-1,1]){
      lip.ball(brass,[side*r,0,split],.098,undefined,8);
      mesh.pipe(enamel,Array.from({length:10},(_,i)=>point(side<0?7:0,i/9)),.019,5,16);
    }
  }
  mesh.ring(brass,[0,top,0],r*.59,.061,forward,32);
}

function ease(x:number) {
  const u=clamp(x,0,1);
  return u*u*(3-2*u);
}

// Sideways pressure only where the projected load reaches this seam.
// This also works for a miss sliding along the surface, before a sale.
function part(side:number,half:number) {
  return ease(min((side+half-.37)/.6,(HALF_NET+.57-side+half)/.5));
}

/** The stripe ends sit just outside the legal interval. Only the server receipt
 * can move the pawls and pull the basket up. A scrape only flexes its lip. */
export class Net {
  readonly root=new Group();
  private rack:Mesh;
  private hoop:Mesh;
  private net:Mesh;
  private pawls:Mesh[]=[];
  private hoists:Hoist[]=[];
  private rest:Float32Array;
  private stripes:Float32Array;
  private flare:Float32Array;
  private before=[0,0];
  constructor(glaze:Glaze) {
    const rack=new Carving(), lip=new Carving(), mesh=new Carving();
    purse(lip,mesh);
    for(const i of [-1,1]){
      const x=i*post;
      // The guide posts sit behind passing loads. The deepest full-size
      // hull reaches z = -.588. Leave room even when a corner grazes the lip.
      rack.box(ink,[x,.42,0],[.22,.91,.69],.083);
      rack.box(brass,[x,.38,.35],[.25,.84,.105],.032);
      rack.box(copper,[x,.42,.424],[.14,.68,.032],.021);
      rack.ring(leaf,[x,.86,.27],.162,.041);
      rack.ball(mint,[x,.856,.26],.129);
      rack.rod(brass,[x,1.66,0],.059,1.68);
      rack.pipe(ink,[[x,.6,0],[x+i*.41,1.83,-.25],[i*1.7,3.8,-.4]],.037);
      rack.ball(coral,[x,.005,.337],[.162,.159,.112]);
      rack.ring(leaf,[x,.005,.416],.092,.027);
      rack.ball(glow,[x,.005,.422],.074);
      rack.rod(copper,[x,pulley-.184,0],.085,.27);
      rack.rod(leaf,[x,pulley-.255,0],.097,.068);
      rack.rod(ink,[x,pulley,.216],.059,.44,forward);
      const drum=new Carving().rod(copper,[0,0,0],.157,.081,forward)
        .ring(brass,[0,0,.033],.132,.033)
        .ring(ink,[0,0,.066],.091,.02)
        .ball(leaf,[0,0,.07],.045);
      for(let j=0;j<3;j++){
        const a=tau*j/3;
        drum.rod(enamel,[.064*sin(a),.064*cos(a),.081],.016,.071,[0,0,-a],.021,6);
      }
      const wheel=drum.build(glaze.porcelain);
      wheel.position.set(x,pulley,cordZ);
      const cord=new Carving().rod(ink,[0,0,.5],.019,1,forward,.019,7).build(glaze.porcelain);
      cord.position.set(x,pulley,cordZ);
      this.hoists.push({wheel,cord,side:i,eye:0,rest:0});
      this.root.add(wheel,cord);
      const pawl=new Carving().box(brass,[-i*.133,.084,0],[.33,.17,.28],.036)
        .box(leaf,[-i*.233,.124,0],[.163,.111,.28],.026)
        .build(glaze.porcelain);
      this.pawls.push(pawl);this.root.add(pawl);
      pawl.position.set(x,.267,-.835);
    }
    this.rack=rack.build(glaze.porcelain);
    this.rack.position.z=aft;
    this.hoop=lip.build(glaze.porcelain);this.hoop.scale.z=.71;
    this.stripes=Float32Array.from(this.hoop.geometry.getAttribute('position').array);
    this.net=mesh.build(glaze.porcelain);
    this.rest=Float32Array.from(this.net.geometry.getAttribute('position').array);
    // The seams yield most at their lower ends. Pin the crown to the
    // winch. Bake per-vertex displacements once, in the resting shape.
    this.flare=new Float32Array(this.rest.length/3);
    for(let i=0;i<this.rest.length;i+=3){
      const f=clamp((this.rest[i+1]-.07)/(top-.07),0,1);
      const u=this.rest[i]/(r*(1-.41*f*f)+.034*sin(f*PI));
      this.flare[i/3]=(this.rest[i+2]>0?1.12:-.87)*u*u*ease((.999-f)/.095);
    }
    this.root.add(this.rack,this.hoop,this.net);
    // Pin each line to a vertex on the back of the top hoop. When the
    // basket rebounds, both its ends and its suspension move as one.
    for(const h of this.hoists){
      let near=Infinity;
      for(let j=0;j<this.rest.length;j+=3){
        const x=this.rest[j],y=this.rest[j+1],z=this.rest[j+2];
        if(y<top-.06)continue;
        const d=(x-h.side*.4)**2+(y-top)**2+(z-cordZ)**2;
        if(d<near){
          near=d;
          h.eye=j/3;
          h.rest=Math.hypot(x-h.cord.position.x,y-pulley,z-cordZ);
        }
      }
    }
  }

  update(w:World,s:Scene,index:number,time:number) {
    const centre=s.nets[index];
    this.root.position.set(centre,MOUTH,0);
    let wave=0,lever=0,bearing=0,hit=0,crown=0,dilate=0;
    let left=0,right=0;
    for(const b of w.cargo){
      const under=b.y+span(b,0,1)-MOUTH;
      const side=b.x-centre;
      if(under<-.57)continue;
      const half=span(b,1,0), approach=ease((under+.57)/.5);
      left=max(left,approach*part(-side,half));
      right=max(right,approach*part(side,half));
      if(under<-.15||abs(side)>HALF_NET+half)continue;
      const pressure=clamp(under+.15,0,1);
      bearing+=clamp(side*pressure,-1,1)*.067;
      hit+=pressure*.082;
    }
    for(let i=w.sales.length-1;i>=0;i--){
      const sale=w.sales[i];
      const life=(w.tick-sale.tick)/HZ;
      if(life>2.65||sale.leg!==w.leg)break;
      if(sale.net!==centre)continue;
      const k=big(sale.kind)?1:.61;
      if(life<WINCH_TIME) {
        const hauling=winch(sale,w.tick);
        const approach=ease((1.08-life)/.35)*hauling.scale;
        const side=hauling.x-centre;
        left=max(left,approach*part(-side,hauling.width));
        right=max(right,approach*part(side,hauling.width));
        crown=max(crown,hauling.y-MOUTH+hauling.height+.36-top);
        dilate=max(dilate,(Math.abs(hauling.x-centre)+hauling.width+.079-HALF_NET)/HALF_NET);
      }
      wave+=k*sin(10.3*life)*exp(-2.51*life);
      lever=max(lever,min(1,life*14)*min(1,max(0,(.96-life)*6)));
      bearing+=clamp(sale.x-centre,-1,1)*.14*exp(-life*3.2);
    }
    this.hoop.rotation.z=bearing+.021*sin(time*1.79);
    this.hoop.position.y=hit+.19*wave;
    this.hoop.scale.x=1+.09*lever+dilate*lever;
    this.pawls.forEach((v,i)=>{v.rotation.z=(i?-1:1)*lever*1.18;});
    if(this.before[0]!==left||this.before[1]!==right){
      this.before[0]=left;this.before[1]=right;
      const rim=this.hoop.geometry.getAttribute('position');
      for(let j=0;j<this.stripes.length;j+=3){
        const x=this.stripes[j]/r,z=this.stripes[j+2];
        const press=x<0?left:right;
        rim.setZ(j/3,z+(z>0?1.06:-.76)*press*x*x/.71);
      }
      rim.needsUpdate=true;
    }
    const p=this.net.geometry.getAttribute('position');
    for(let i=0;i<this.rest.length;i+=3) {
      const x=this.rest[i],y=this.rest[i+1],z=this.rest[i+2];
      const h=y*.51,anchor=1-h;
      const k=1+lever*(.07+dilate*anchor+.088*sin(h*PI))-.104*wave*sin(h*PI);
      const extra=(x<0?left:right)*this.flare[i/3];
      p.setXYZ(i/3,x*k+.043*h*sin(time*2.6+h),
        y+anchor*(this.hoop.position.y+this.hoop.rotation.z*x)+sin(h*PI)*wave*.28+crown*h*min(1,lever*1.2),
        z*k+extra);
    }
    p.needsUpdate=true;
    for(const {cord,wheel,eye,rest,side} of this.hoists){
      const x=p.getX(eye),y=p.getY(eye),z=p.getZ(eye);
      cord.lookAt(centre+x,MOUTH+y,z);
      cord.scale.z=Math.hypot(x-cord.position.x,y-pulley,z-cordZ);
      wheel.rotation.z=side*(cord.scale.z-rest)/.132;
    }
  }
  close(){
    for(const m of [this.hoop,this.rack,this.net,...this.pawls])m.geometry.dispose();
    for(const {wheel,cord} of this.hoists){wheel.geometry.dispose();cord.geometry.dispose();}
  }
}
