import {
  Color, DirectionalLight, HemisphereLight, PCFShadowMap, PointLight, Scene, WebGLRenderer,
} from 'three';
import { Atelier, Batches } from './atelier';
import { causeways, spotlight } from './bridges';
import { Lens, type Framing } from './camera';
import { capital } from './capital';
import { celebrate } from './celebration';
import { Sky } from './sky';
import { Cast, makeStandards, standard } from './folk';
import { plot } from './town';
import { colors } from './emblems';
import { Ground } from './landscape';
import { HZ, type Valley } from './model';
import { ribbons } from './ribbons';
import { landscape } from './scenery';

import type { Tour } from './panorama';
export class ValleyView {
  readonly renderer: WebGLRenderer;
  readonly scene=new Scene();
  readonly kit = new Atelier();
  readonly objects = new Batches(this.kit);
  readonly cast = new Cast();
  private sky=new Sky(this.kit);
  readonly lens = new Lens();
  private lantern = new PointLight(0xffc482,0,8.21,1.9);
  private sun = new DirectionalLight(0xffefd7,2.18);
  private fill = new HemisphereLight(0xfffce9,0xc3b2d8,1.86);
  private rim = new DirectionalLight(0xffefd0,.612);
  private ground?: Ground;
  private layout = -1;
  private disposed=false;
  readonly ready:Promise<void>;

  constructor(canvas:HTMLCanvasElement) {
    const gl=new WebGLRenderer({canvas,antialias:true,stencil:true,alpha:false,powerPreference:'high-performance'});
    this.renderer=gl;
    this.scene.background=new Color('#97defb');
    this.scene.add(this.fill,this.sun,this.sun.target,this.rim,this.lantern,this.objects.group);
    this.rim.position.set(6,5,-11);
    this.sun.castShadow=true;
    const shadow=this.sun.shadow;
    Object.assign(shadow.camera,{left:-17,right:17,bottom:-17,top:17,far:90,near:.33});
    shadow.camera.updateProjectionMatrix();
    shadow.mapSize.set(1536,1536);
    shadow.normalBias=.018;
    shadow.bias=-.00015;
    shadow.radius=1.79;
    gl.shadowMap.enabled=true;
    gl.shadowMap.type=PCFShadowMap;
    makeStandards(this.kit);
    this.ready=this.kit.load().then(()=>{if(this.disposed)this.kit.dispose();});
  }

  resize(width:number,height:number,dpr=window.devicePixelRatio || 1) {
    this.lens.resize(width,height);
    const ratio=Math.min(2,dpr,Math.sqrt(2764800/(width*height)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(Math.max(width,1),Math.max(height,1),false);
  }
  private light(w:Valley,dt:number){
    const focus=this.lens.focus;
    const x=Math.round(focus.x*32)/32,z=Math.round(focus.z*32)/32;
    this.sun.target.position.set(x,0,z);
    this.sun.position.set(x-14,31,z+13);
    const moon=w.round===4;
    const mix=Math.min(1,dt*4);
    this.sun.color.lerp(new Color(moon?0xb6ceff:0xffefd7),mix);
    this.sun.intensity+=((moon?1.39:2.06)-this.sun.intensity)*mix;
    this.fill.color.lerp(new Color(moon?0x9ca5fc:0xfffee7),mix);
    this.fill.intensity+=((moon?1.44:1.824)-this.fill.intensity)*mix;
    this.rim.color.lerp(new Color(moon?0xff8a82:0xffebc3),mix);
  }
  prepare(w:Valley,seat:number,at:number,dt:number,reduced=false,framing:Framing='valley',tour?:Tour, crossingHint = false) {
    if (this.layout!==w.layout || !this.ground) {
      this.layout=w.layout;
      if (this.ground) {
        this.scene.remove(this.ground.group);
        this.ground.dispose();
      }
      this.ground = new Ground(w.layout);
      this.scene.add(this.ground.group);
    }
    const q=this.objects;
    this.lens.update(w,seat,dt,reduced,framing,tour,this.cast.rigs);
    const show=this.lens.visible;
    this.light(w,dt);
    const lead=w.streets[seat].row[0];
    this.lantern.position.set(lead.x-.64,4.35,lead.z+2.01);
    this.lantern.intensity=w.round===4?12.4:0;
    this.ground.update(w,at,reduced);
    q.clear();
    landscape(q,w,at,reduced,show);
    causeways(q,w,at,reduced,show);
    if(w.phase==='result'&&tour?.bridge!==undefined) {
      spotlight(q,w.bridges[tour.bridge],at,reduced,tour.angle);
    }
    capital(q,w,at,reduced,show);
    this.sky.draw(q,at/HZ,show,w.round===4,reduced);
    celebrate(q,w,at,reduced,show);
    this.cast.draw(q,w,seat,at,dt,reduced,show);
    if(tour?.ward!==undefined)for(const d of w.districts){
      if(d.gate!==tour.ward)continue;
      const {x,z}=plot(d.gate,d.seat,0);
      q.put('round',colors[d.seat],x-1.397,.12,z,.629,.231,.629);
      q.put('pole',0x66341b,x-1.397,.649,z,.108,1.08,.108);
      q.put('post',0xffd06a,x-1.397,.447,z,.219,.228,.219);
      standard(q,d.seat,x-1.397,1.875,z,.954,reduced?0:at/HZ,undefined,tour.angle*.7);
    }
    ribbons(q,w,seat,at,reduced,show,crossingHint);
    q.finish();
  }
  paint() {
    this.renderer.render(this.scene,this.lens.camera);
  }
  dispose(){
    if (this.disposed)return;
    this.disposed=true;
    this.ground?.dispose();
    this.objects.dispose();
    this.rim.dispose();
    this.lantern.dispose();
    this.sun.dispose();
    this.fill.dispose();
    this.kit.dispose();
    this.renderer.dispose();
  }
}
