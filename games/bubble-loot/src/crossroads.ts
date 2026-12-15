import { Group, type Mesh, type BufferGeometry } from 'three';
import { Carving, brass, copper, coral, glow, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';
import { flat, moss, out, pair, stone } from './hotel';
import { crossing, scene, type Route } from './resort';
import type { World } from './voyage';
import type { Glaze } from './glaze';
import { HZ } from './contact';

export const stations:Route[]=[-1,1];
export const WINDOW_X=2.76, WINDOW_Y=4.5;
const mercury:Ink=['#42b7cc',.23,-.27];
const {sin,cos}=Math;

function surround() {
  const a=new Carving();
  for(let i=-6;i<=6;i++){
    a.box(i%2?stone:moss,[i*2.347,4.5,-5.932],[2.329,26,.713],.077);
    a.rod(copper,[i*2.347-1.153,4.5,-5.432],.094,26);
    for(let j=-5;j<=5;j++)a.ball(brass,[i*2.347-1.153,j*1.713+4.5,-5.371],.104,undefined,7);
  }
  for(const s of pair){
    const y=4.5+3.46*s;
    a.rod(ink,[0,y,-4.533],.378,25,flat,undefined,12);
    a.rod(brass,[0,y+.171*s,-4.212],.111,25,flat,undefined,10);
    for(let j=-4;j<=4;j++)a.rod(copper,[j*2.49,y,-4.533],.47,.226,flat,undefined,14);
    for(const k of pair){
      const x=5.81*s;
      a.pipe(brass,[[x,4.72,-4.517],[x,4.72+3.65*k,-4.517],[x+1.141*s,4.72+4.85*k,-4.488],[x+4*s,4.79+5.25*k,-4.34]],.203,9,17);
      a.rod(copper,[x,4.5+1.66*k,-4.517],.251,.313);
    }
    a.pipe(moss,[[.114*s,4.5,-4.61],[.433*s,4.5+2.665*s,-4.543],[2.321*s,4.5+3.116*s,-4.383]],.23);
  }
  return a;
}
function rim() {
  const a=new Carving();
  a.rod(ink,[0,0,-.54],2.113,.961,out,2.25,44);
  a.rod('#084257',[0,0,.009],1.896,.011,out,1.951,45);
  for(const [r,t,paint,z] of [[2.001,.187,copper,-.04],[2.082,.071,brass,.086],[1.849,.064,leaf,.072],[1.711,.018,moss,.09]] as const)
    a.ring(paint,[0,0,z],r,t,undefined,48);
  for(let i=0;i<24;i++) {
    const u=i*tau/24;
    a.rod(i%3?brass:leaf,[1.954*sin(u),1.954*cos(u),.135],.067,.089,out,.074,6);
  }
  for(const dir of pair){
    a.box(ink,[dir*2.107,0,.026],[.28,.738,.529],.072);
    a.rod(brass,[dir*2.119,0,.306],.072,.62,undefined,.072,9);
    a.rod(leaf,[dir*2.119,0,.308],.089,.26);
  }
  a.box(copper,[0,1.996,.153],[.721,.235,.382],.049);
  a.box(ink,[0,2.142,.155],[.481,.127,.361],.046);
  return a;
}

export function preview(w:World,route:Route) {
  return scene({leg:w.leg+1,route,seed:w.seed,elapsed:0,open:false,inherited:w.open,lesson:false});
}

function diagram(w:World,route:Route) {
  const plan=preview(w,route);
  const a=new Carving(), arrows:{x:number;y:number;k:number;color:Ink}[]=[];
  const height=8.5-plan.floor;
  const k=Math.min(.127,2.37/height);
  const at=(x:number,y:number):XYZ=>[k*x,k*(y-plan.floor-height/2),.204];
  for(const p of plan.walls){
    a.box(p.style==='plug'?coral:p.style==='sill'?brass:p.style==='wheel'?leaf:mercury,at(p.x,p.y),
      [p.hx*2*k,Math.max(p.hy*2*k,.052),.142],.015,[0,0,p.a]);
  }
  for(const x of plan.nets) {
    const [px,py]=at(x,8.5);
    a.pipe(leaf,[[px-.203,py,.24],[px-.122,py+.167,.24],[px+.124,py+.167,.24],[px+.207,py,.24]],.035);
    a.box(coral,[px,py,.243],[.462,.061,.11]);
  }
  const [x,y]=at(0,.558);
  a.box(glow,[x,y,.247],[.339,.133,.141],.032,[0,0,route<0?.0:-.33]);
  for(const sign of pair) {
    const [u,v]=at(3.34*sign,.56);
    a.ball(glow,[u,v,.247],.068,undefined,9);
  }
  for(const j of plan.streams){
    if(j.style==='return')continue;
    const c=j.style==='memory'?glow:mint;
    const [x1,y1]=at(j.x,j.y);
    const vertical=Math.abs(j.dy)>Math.abs(j.dx);
    const len=Math.max(.194,(vertical?j.ry:j.rx)*k*1.5);
    const angle=Math.atan2(-j.dx,j.dy);
    const ux=-sin(angle),uy=cos(angle);
    const end:XYZ=[x1+.5*len*ux,y1+.5*len*uy,.368];
    a.rod(c,[x1,y1,.367],j.style==='memory'?.029:.018,len,[0,0,angle],undefined,7);
    a.rod(c,end,.008,.148,[0,0,angle],.082,7);
    if(j.style==='memory')arrows.push({x:x1,y:y1,k:len,color:c});
  }
  return {a,arrows};
}

/** Each porthole contains a physical miniature of the actual next district. */
export class Crossroads {
  readonly root=new Group();
  private glaze:Glaze;
  private plates:{lamps:Mesh; winner:Mesh;detail?:Mesh; stream?:Mesh; from:number; range:number}[]=[];
  private key='';
  private owned=new Set<BufferGeometry>();
  constructor(glaze:Glaze){this.glaze=glaze;}
  private put(a:Carving,x:number,y:number,z:number,scenic=false){
    const m=a.build(scenic?this.glaze.set:this.glaze.porcelain);
    this.root.add(m);this.owned.add(m.geometry);m.position.set(x,y,z);return m;
  }
  private fit() {
    this.put(surround(),0,0,0,true);
    for(const side of stations){
      const x=side*WINDOW_X,y=WINDOW_Y;
      this.put(rim(),x,y,-1.03);
      const lamps=this.put(new Carving().ball(glow,[0,0,0],[.176,.181,.166])
        .ring(brass,[0,-.089,0],.18,.023,out),x,y+2.24,-.847);
      const band=new Carving();
      band.ring(mint,[0,0,0],1.763,.037,undefined,46);
      for(const d of pair)band.ball(mint,[d*1.958,.014,.134],.099);
      const winner=this.put(band,x,y,-.932);
      this.plates.push({lamps,winner,from:0,range:0});
    }
  }
  private discard(mesh?:Mesh) {
    if(!mesh)return;
    this.root.remove(mesh);this.owned.delete(mesh.geometry);mesh.geometry.dispose();
  }
  update(w:World,t:number) {
    if(!this.plates.length)this.fit();
    const key=[w.leg,w.seed,w.open].join('/');
    const votes=w.crew.map(p=>p.vote);
    const beacon=crossing([],w.leg,w.seed), lead=crossing(votes,w.leg,w.seed);
    for(const [i,side] of stations.entries()){
      const p=this.plates[i];
      if(this.key!==key){
        this.discard(p.detail);this.discard(p.stream);p.stream=undefined;
        const x=side*WINDOW_X,y=WINDOW_Y;
        const {a,arrows}=diagram(w,side);
        p.detail=this.put(a,x,y,-1.016);
        for(const q of arrows){
          const chev=new Carving();
          for(const k of pair)chev.pipe(q.color,[[.079*k,-.069,0],[0,.014,0]],.023,7,3);
          p.stream=this.put(chev,x+q.x,y+q.y,-.539);
          p.from=y+q.y-q.k*.5;p.range=q.k;
        }
      }
      p.lamps.visible=beacon===side;
      p.lamps.scale.setScalar(1.084+.127*cos(t*4.371));
      p.winner.visible=lead===side&&votes.some(Boolean);
      if(p.stream)p.stream.position.y=p.from+p.range*((w.elapsed/HZ*.617)%1);
    }
    this.key=key;
  }
  close(){
    for(const g of this.owned)g.dispose();
    this.owned.clear();this.root.clear();this.plates=[];
  }
}
