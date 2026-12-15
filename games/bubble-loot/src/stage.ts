import { Box3, NeutralToneMapping, Scene, WebGLRenderer } from 'three';
import { Lens, type Shot } from './camera';
import { Company } from './cast';
import { DoubleAct, passing } from './actors';
import { Deck } from './deck';
import { Studio } from './studio';
import { Finds } from './finds';
import { Glaze } from './glaze';
import { Sea } from './sea';
import { Net } from './net';
import { Palace } from './palace';
import { Crossroads } from './crossroads';
import { HZ, length } from './contact';
import { scene, type Scene as Layout } from './resort';
import { pose } from './album';
import type { Photo } from './moments';
import type { World } from './voyage';

export class Stage {
  readonly lens=new Lens();
  readonly gl:WebGLRenderer;
  private readonly world=new Scene();
  private readonly company:Company;
  private readonly glaze:Glaze;
  private readonly deck:Deck;
  private readonly finds:Finds;
  private readonly palace:Palace;
  private readonly sea:Sea;
  private readonly nets:Net[]=[];
  private readonly crossroads:Crossroads;
  private readonly cast:DoubleAct[]=[];
  private elapsed=0;
  private ratio=1;
  private pictures=new WeakMap<Photo,string>();
  get fish() { return this.cast.filter(p=>p.root.visible).map(p=>p.fish.root.position); }
  get suits() { return this.cast.filter(p=>p.root.visible).map(p=>p.suit.root.position); }
  static async mount(canvas:HTMLCanvasElement,landing=false) {
    const glaze=new Glaze(),studio=new Studio();
    let company:Company|undefined;
    try {
      // Carve the beach while the cast loads. A very early click can still
      // use the ordinary synchronous path when the worker is not ready.
      if(landing)studio.prepareStart();
      company=await Company.load(glaze);
      return new Stage(canvas,glaze,company,studio);
    } catch (e) {
      studio.close();company?.close();glaze.close();
      throw e;
    }
  }
  private constructor(canvas:HTMLCanvasElement,glaze:Glaze,company:Company,studio:Studio) {
    this.glaze=glaze;this.company=company;
    this.gl=new WebGLRenderer({canvas,antialias:true,stencil:false,alpha:false});
    this.gl.toneMapping=NeutralToneMapping;
    glaze.exposure.value=1.08;
    this.deck=new Deck(glaze,studio);
    this.sea=new Sea(glaze);
    this.finds=new Finds(company,glaze);
    this.palace=new Palace(glaze,this.finds);
    this.world.add(this.palace.root);
    this.crossroads=new Crossroads(glaze);
    this.world.add(this.sea.root,this.deck.root,this.finds.root,this.crossroads.root);
  }
  resize(width:number,height:number,ratio:number) {
    this.ratio=Math.min(ratio,2.25,Math.sqrt(4_600_000/(width*height)));
    this.lens.resize(width,height);
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(width,height,false);
  }
  // A taut line can take a puffer well above the diver, especially during a
  // rescue. Measure the actual pose only for the one-off album exposure.
  private subject(w:World,me:number) {
    const bounds=new Box3(), cargo=w.cargo[0];
    const item=this.finds.model(cargo.id);
    if(item)bounds.expandByObject(item,true);
    for(const d of w.crew) {
      const pair=this.cast[d.seat], lifting=d.hook?.id===cargo.id;
      if(lifting||d.seat===me&&!d.hook)bounds.expandByObject(pair.fish.root,true);
      if(d.seat===me||lifting&&length(d,cargo)<=3.45)bounds.expandByObject(pair.suit.root,true);
    }
    return bounds;
  }
  draw(w:World,s:Layout,me:number,dt:number,shot:Shot='follow',reduced=false) {
    this.elapsed+=Math.min(.075,dt);
    const t=this.elapsed;
    const voting=w.phase==='vote', ending=w.phase==='result'||shot==='palace';
    while(this.cast.length<w.crew.length){
      const duo=new DoubleAct(this.company,this.glaze,this.cast.length);
      this.cast.push(duo);this.world.add(duo.root);
    }
    const lanes=passing(w,s,me);
    for(const [i,p] of this.cast.entries()){
      if(ending||!lanes[i])p.root.visible=false;
      else p.update(w,s,t,dt,lanes[i]);
    }
    if(!voting&&!ending)this.finds.update(w,t,s);
    const frame=shot==='photo'?this.subject(w,me):undefined;
    this.lens.aim(voting?'crossing':ending?'palace':shot,w,s,me,dt,reduced,frame);
    const last=w.sales.at(-1);
    const flash=last&&!ending?Math.max(0,1-(w.tick-last.tick)/HZ):0;
    this.glaze.update(t,flash,s);
    this.sea.update(w,s,this.lens,this.ratio,t);
    this.crossroads.root.visible=voting;
    this.deck.root.visible=this.finds.root.visible=!voting&&!ending;
    this.palace.root.visible=ending||(!voting&&this.lens.y+this.lens.span*.62>7.23);
    if(this.palace.root.visible)this.palace.update(w,s,t,ending);
    if(voting){
      this.crossroads.update(w,t);
      this.deck.studio.warm(w);
    }else if(!ending){
      this.deck.update(w,s,shot==='photo',shot==='showcase');
      if(shot==='showcase')this.deck.studio.prepareStart();
    }
    while(this.nets.length<s.nets.length){
      const net=new Net(this.glaze);
      this.nets.push(net);this.world.add(net.root);
    }
    for(const [i,n] of this.nets.entries()){
      n.root.visible=!voting&&!ending&&i<s.nets.length;
      if(n.root.visible)n.update(w,s,i,t);
    }
    this.gl.render(this.world,this.lens.camera);
  }
  /** One local print per requested frame. Reuse the game's lighting, moving
   * mechanisms and actor rigs. Restore the palace before the next browser paint. */
  photograph(result:World,frame:Photo) {
    const cached=this.pictures.get(frame);
    if(cached)return cached;
    const {width,height}=this.lens;
    const t=this.elapsed;
    const w=pose(result,frame);
    const pw=800/this.ratio,ph=500/this.ratio;
    const enlarge=pw>width||ph>height;
    try{
      this.lens.resize(pw,ph);
      if(enlarge)this.gl.setSize(pw,ph,false);
      else this.gl.setViewport(0,0,pw,ph);
      this.elapsed=w.tick/HZ;
      this.draw(w,scene(w),frame.hero,0,'photo');
      const paper=document.createElement('canvas');
      paper.width=800;paper.height=500;
      const glass=this.gl.domElement;
      paper.getContext('2d')!.drawImage(glass,0,glass.height-500,800,500,0,0,800,500);
      const url=paper.toDataURL('image/webp',.94);
      this.pictures.set(frame,url);
      return url;
    }finally{
      this.elapsed=t;
      this.lens.resize(width,height);
      if(enlarge)this.gl.setSize(width,height,false);
      this.gl.setViewport(0,0,width,height);
      this.draw(result,scene(result),0,0,'palace');
    }
  }
  close() {
    this.deck.close();this.palace.close();this.finds.close();this.sea.close();this.crossroads.close();
    for(const n of this.nets)n.close();
    for(const p of this.cast)p.close();
    this.glaze.close();this.company.close();
    this.gl.dispose();this.world.clear();
  }
}
