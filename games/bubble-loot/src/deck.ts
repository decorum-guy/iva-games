import {
  Group, Mesh, PlaneGeometry, ShaderMaterial,
} from 'three';
import { clamp, HZ, point, span } from './contact';
import { Pattern, type Carving } from './carving';
import { architecture } from './architecture';
import { site, Studio } from './studio';
import type { Glaze } from './glaze';
import type { Hang } from './hydraulics';
import { big, type Scene, type Wall } from './resort';
import type { World } from './voyage';
const {abs,min,max}=Math;

const shadowShader={
  vertexShader:`varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUV;uniform float strength;
    void main(){float v=max(0.,1.-length(vUV*2.-1.));gl_FragColor=vec4(.018,.047,.067,strength*v*v*(3.-2.*v));}`,
  transparent:true,depthWrite:false,
};

type Hinge={surface:Mesh;kind:Wall['style'];key:number};
type Silhouette=Mesh<PlaneGeometry,ShaderMaterial>;

export class Deck {
  readonly root=new Group();
  readonly studio:Studio;
  private materials:Glaze;
  private memory='';
  private hinged:Hinge[]=[];
  private gate:Mesh[]=[];
  private built:Mesh[]=[];
  private machinery:((w:World,s:Scene,t:number)=>void)[]=[];
  private shadows:Silhouette[]=[];
  private used=0;
  private opening=-1;
  constructor(glaze:Glaze,studio=new Studio()){this.materials=glaze;this.studio=studio;}

  private place(a:Carving,x:number,y:number,z:number,scenery=false) {
    const mesh=a.build(scenery?this.materials.set:this.materials.porcelain);
    mesh.position.set(x,y,z);
    this.built.push(mesh);this.root.add(mesh);return mesh;
  }
  private set(w:World,s:Scene,showcase:boolean) {
    this.clear();
    const hang:Hang=(a,p,change,foreground=false)=>{
      const m=this.place(a,...p,!foreground);
      this.machinery.push((w,s,t)=>change(m,w,s,t));
    };
    const kit=new Pattern(showcase?undefined:this.studio.take(w));
    const {backdrop,surfaces,gate}=architecture(w,s,kit,hang);
    this.place(backdrop,0,0,0,true);
    const count=new Map<string,number>();
    for(const {wall,shape} of surfaces) {
      const surface=this.place(shape,wall.x,wall.y,0);
      surface.rotation.z=wall.a;
      if(wall.style==='wheel'||wall.style==='hatch'){
        const k=count.get(wall.style)||0;
        this.hinged.push({surface,kind:wall.style,key:k});
        count.set(wall.style,k+1);
      }
    }
    for(const [k,panel] of gate.entries())this.gate.push(this.place(panel,k?.94:-.94,-.24,0));
    this.opening=w.open?w.tick-72:-1;
  }
  private shadow(x:number,y:number,z:number,width:number,alpha:number,depth:number,angle=0) {
    if(width<.025||alpha<.012)return;
    let mesh=this.shadows[this.used++];
    if(!mesh){
      mesh=new Mesh(new PlaneGeometry(1,1),new ShaderMaterial({...shadowShader,uniforms:{strength:{value:0}}}));
      this.shadows.push(mesh);this.root.add(mesh);
    }
    mesh.visible=true;mesh.position.set(x,y+.005,z);
    mesh.scale.set(width,depth,1);
    mesh.rotation.set(-Math.PI/2,0,angle,'ZXY');
    mesh.material.uniforms.strength.value=alpha;
  }
  private shade(w:World,s:Scene) {
    this.used=0;
    for(const b of w.cargo){
      const ext=span(b,1,0),bottom=b.y-span(b,0,1);
      for(const p of s.walls){
        if(p.style==='pier'||p.a)continue;
        const top=p.y+p.hy,distance=bottom-top;
        if(distance<-.037||distance>2.7||abs(b.x-p.x)>p.hx+ext)continue;
        const half=ext+.33+distance*.21;
        const x1=max(b.x-half,p.x-p.hx),x2=min(b.x+half,p.x+p.hx);
        this.shadow((x1+x2)/2,top,.003,x2-x1,.82/(1+distance*2.15),1.52);
        if(distance<.45){
          if(!big(b.kind)&&b.kind!=='gramophone'){
            this.shadow(b.x,top+.001,0,ext*1.93,.89*(1-clamp(distance*3,0,1)),.67);
            continue;
          }
          for(const j of [-1,1]){
            const axis=b.kind==='safe'?.88:b.kind==='gramophone'?.29:b.kind==='dresser'?1.048:
              b.kind==='stove'?.998:b.kind==='piano'?1.27:b.hx-.158;
            const foot=point(b,j*axis,-b.hy);
            if(abs(foot.x-p.x)>p.hx-.064||foot.y-top>.26)continue;
            const z=b.kind==='piano'?(j<0?.59:.16):big(b.kind)?.344:.16;
            this.shadow(foot.x,top+.002,z,.426,.91*(1-clamp((foot.y-top)*4,0,1)),.46);
          }
        }
      }
    }
    for(let i=this.used;i<this.shadows.length;i++)this.shadows[i].visible=false;
  }
  update(w:World,s:Scene,still=false,showcase=false) {
    const key=site(w);
    if(this.memory!==key){this.memory=key;this.set(w,s,showcase);}
    this.studio.warm(w);
    for(const run of this.machinery)run(w,s,w.tick/HZ);
    if(w.open&&(this.opening<0||still))this.opening=w.tick-(still?HZ:0);
    const slide=w.open?1-(1-clamp((w.tick-this.opening)/(.5*HZ),0,1))**3:0;
    for(let k=0;k<this.gate.length;k++){
      const m=this.gate[k];
      m.visible=slide<1;
      m.position.x=(k?1:-1)*.94*(1+slide);
      m.scale.x=1-slide;
    }
    for(const h of this.hinged){
      const p=s.walls.filter(f=>f.style===h.kind)[h.key];
      if(p){h.surface.position.set(p.x,p.y,0);h.surface.rotation.z=p.a;}
    }
    this.shade(w,s);
  }
  private clear() {
    // All districts use the same contact shadows. Retain the small pool and
    // its shader across changes of scenery, including the first dive.
    for(const mesh of this.built){this.root.remove(mesh);mesh.geometry.dispose();}
    this.built=[];this.hinged=[];this.gate=[];this.machinery=[];
  }
  close(){
    this.studio.close();this.clear();
    for(const m of this.shadows){m.geometry.dispose();m.material.dispose();}
    this.shadows=[];this.root.clear();
  }
}
