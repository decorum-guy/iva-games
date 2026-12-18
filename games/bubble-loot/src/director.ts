import type { Point } from './contact';
import { HZ } from './contact';
import { tick } from './crew';
import { step } from './dive';
import { Helm } from './helm';
import { Hud } from './hud';
import { Marks } from './marks';
import { Link, type Connection, type LinkStatus } from './network';
import { Sound } from './orchestra';
import { language, Logbook, practiceCrew, preferences, record, silence } from './profile';
import { scene } from './resort';
import { Stage } from './stage';
import { target } from './swimmer';
import { embark, still, voyage, type Voyage, type World } from './voyage';
import { tr, type Lang } from './words';
import type { Rematch } from './wire';
import type { Photo } from './moments';

export type Panel='boot'|'home'|'water'|'pause'|'end'|'failed';
export type View={
  panel:Panel; muted:boolean; lang:Lang; network:LinkStatus; world?:World; me:number;
  saved?:Voyage; record:number; slot:Logbook['state']; touch:boolean; lost:boolean;
};
type Surfaces={root:HTMLElement;canvas:HTMLCanvasElement;ink:HTMLCanvasElement;hud:HTMLDivElement};

function trailer() {
  const w=voyage(practiceCrew(2,'ru'),223);
  embark(w,2,1,false);
  for(const d of w.crew) Object.assign(d,{x:d.seat?1.37:-1.37,y:1.06});
  return w;
}

export class Director {
  private nodes:Surfaces;
  private notify:(state:View)=>void;
  private connection?:Connection;
  private panel:Panel='boot';
  private book=new Logbook();
  private refreshed=false;
  private sound:Sound;
  private lang:Lang;
  private link?:Link;
  private status:LinkStatus='opening';
  private helm:Helm;
  private bob:Marks;
  private hud:Hud;
  private stage?:Stage;
  private show=trailer();
  private game?:Voyage;
  private visual?:World;
  private lift?:World;
  private last?:World;
  private previous=0;
  private requested=0;
  private response=0;
  private stepTime=0;
  private pointer:boolean;
  private closed=false;
  private lost=false;
  private away=document.hidden;
  ballot?:Rematch;
  private best=0;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private options=new AbortController();
  private ratio=0;

  constructor(nodes:Surfaces, lang:Lang, onChange:(s:View)=>void, connection?:Connection) {
    this.nodes=nodes;this.notify=onChange;
    const prefs=preferences(lang);
    this.lang=prefs.lang;
    this.connection=connection;
    this.sound=new Sound(prefs.muted);
    this.pointer=matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints>0;
    this.bob=new Marks(nodes.ink);
    this.helm=new Helm(nodes.canvas,{
      flip:this.flip,mute:this.mute,sound:()=>this.sound.unlock(),
      focus:()=>{
        const w=this.visual;
        if(!w||w.phase!=='dive')return;
        const d=w.crew[this.me];
        return d.hook||d.recall?undefined:target(w,scene(w),d,this.helm.axis);
      },
      pick:(p:Point)=>this.bob.pick(p),changed:()=>this.changed(),hidden:this.suspend,
      playing:()=>this.playing,
      canAct:()=>!this.lift&&this.visual?.phase==='dive'&&
        this.current?.phase==='dive'&&this.visual.leg===this.current.leg,
    });
    this.hud=new Hud(nodes.hud,{
      press:k=>this.helm.press(k),pause:this.flip,sound:this.mute,focus:this.focus,
    });
    const {signal}=this.options;
    window.addEventListener('blur',()=>this.suspend(true),{signal});
    window.addEventListener('focus',()=>this.suspend(document.hidden),{signal});
    window.addEventListener('pagehide',()=>this.suspend(true),{signal});
    nodes.canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      // Suspend first. Once lost, flip() rejects input, including a request
      // to pause the local save. Never resume with a held axis or a queued tap.
      this.suspend(true);this.lost=true;this.display();
    },{signal});
    nodes.canvas.addEventListener('webglcontextrestored',()=>{
      this.lost=false;this.suspend(document.hidden);this.display();
      if(this.playing&&!document.hidden)this.focus();
    },{signal});
    this.display();
    queueMicrotask(()=>{if(!this.closed)void this.load();});
  }

  private async load() {
    try{
      const pending=Stage.mount(this.nodes.canvas,!this.connection);
      this.sound.prepare();
      const stage=await pending;
      if(this.closed){stage.close();return;}
      this.stage=stage;
      this.resize();
      if(this.connection) {
        this.link=new Link(this.connection,status=>{
          this.status=status;
          if(status==='live'&&this.panel==='boot'){
            this.panel='water';
            if(this.current)this.place(this.current);
            this.focus();
          }
          if(status!=='live')this.helm.reset();
          else this.changed();
          this.display();
        });
      }else this.panel='home';
      this.display();
      this.requested=requestAnimationFrame(this.frame);
    }catch(error){
      if(!this.closed){
        console.error('Bubble Salvage',error);
        this.panel='failed';this.display();
      }
    }
  }

  picture(frame:Photo) {
    const w=this.current;
    if(this.closed||this.lost||!this.stage||w?.phase!=='result'||!w.album?.includes(frame))return;
    return this.stage.photograph(w,frame);
  }
  get voted(){return this.ballot??this.link?.votes[this.me];}
  private get me(){return this.link?.me??0;}
  private get online(){return !!this.connection;}
  private get current(){return this.link?.current??this.game;}
  private get playing(){return this.panel==='water'&&!this.lost&&(!this.online||this.status==='live');}
  private get touch(){return this.pointer||this.helm.touched;}
  private focus=()=>this.nodes.canvas.focus({preventScroll:true});
  private resize=()=>{
    if(!this.stage||this.closed)return;
    const {clientWidth:w,clientHeight:h}=this.nodes.root;
    const dpr=window.devicePixelRatio||1;
    if(w<1||h<1||this.ratio===dpr&&this.stage.lens.width===w&&this.stage.lens.height===h)return;
    this.ratio=dpr;
    this.stage.resize(w,h,this.ratio);
    this.bob.resize(w,h,Math.min(this.ratio,3));
    this.previous=0;
  };
  private display(){
    if(this.closed)return;
    const hide=this.panel!=='water'||this.lost||this.status==='moved'||this.status==='closed';
    this.nodes.hud.hidden=hide;
    this.nodes.ink.hidden=hide;
    this.nodes.canvas.tabIndex=hide?-1:0;
    if(this.online)this.hud.connection(this.status==='waiting',this.lang);
    this.notify({panel:this.panel,muted:this.sound.muted,lang:this.lang,network:this.status,
      world:this.current,me:this.me,saved:this.book.saved,
      slot:this.panel==='home'&&this.refreshed&&this.book.state==='ok'?'changed':this.book.state,record:this.best,
      lost:this.lost,touch:this.touch});
  }
  private changed(){
    if(!this.link){
      // A cold GPU can withhold the first animation callback. A pending
      // local button may request one frame, never a second simulation clock.
      if(!this.helm.pending){
        window.clearTimeout(this.response);this.response=0;
      }else if(!this.response&&this.playing){
        this.response=window.setTimeout(()=>{
          this.response=0;
          if(!this.closed&&this.playing&&this.helm.pending)this.present(performance.now());
        },1000/HZ+2);
      }
      return;
    }
    const rest=!this.playing||document.hidden||this.away;
    while(this.helm.pending)this.link.order(this.helm.read(),rest);
    this.link.order(this.helm.axis,rest);
  }
  private suspend=(quiet:boolean)=>{
    if(this.closed)return;
    this.away=quiet;
    this.previous=0;
    if(quiet&&this.panel==='water'){
      if(!this.online)this.flip();
      else this.helm.reset();
    }
    if(!quiet)this.changed();
    this.sound.focus(!quiet&&this.panel!=='pause');
  };
  private save(force=false) {
    if(this.game&&!this.game.lesson){
      const before=this.book.state;
      this.book.remember(this.game,force);
      if(before!==this.book.state)this.display();
    }
  }
  flip=()=>{
    if(this.lost)return;
    if(this.panel==='water'){
      this.panel='pause';
      this.helm.reset();this.save(true);
      this.sound.focus(false);
    }else if(this.panel==='pause'){
      this.panel='water';
      this.helm.reset();this.previous=0;
      this.focus();
      this.sound.focus(true);this.sound.unlock();
    }else return;
    this.display();
  };
  mute=()=>{
    this.sound.toggle();
    silence(this.sound.muted);
    this.display();
  };
  translate=()=>{
    this.lang=this.lang==='ru'?'en':'ru';
    language(this.lang);
    if(this.game)this.localNames(this.game);
    this.display();
  };
  private localNames(w:Voyage){
    const labels=practiceCrew(w.crew.length,this.lang);
    w.crew.forEach((d,i)=>d.name=labels[i].name);
  }
  home=()=>{
    if(this.online)return;
    this.save(true);
    this.refreshed=this.book.outdated;
    this.book.refresh();
    this.hud.reset();
    this.panel='home';
    this.game=undefined;this.last=undefined;this.lift=undefined;
    this.show=trailer();
    this.helm.reset();
    this.sound.focus(false);
    this.stepTime=0;this.previous=0;
    this.display();
  };
  // Update every readable field and retire the previous hit targets together.
  // Mounting a HUD must never take a step or consume a queued gesture.
  private place(w:World){
    this.visual=w;
    this.bob.reset();
    this.hud.hauling(false);
    this.hud.reset();
    const me=this.me,d=w.crew[me],s=scene(w);
    const pick=w.phase==='dive'&&!d.hook&&!d.recall?target(w,s,d,still()):undefined;
    this.hud.draw(w,s,me,pick,this.lang,this.touch,this.sound.muted);
  }
  private run(w:Voyage) {
    if(this.online)return;
    this.localNames(w);
    this.game=w;
    this.last=undefined;this.lift=undefined;
    this.stepTime=0;this.previous=0;
    this.panel='water';
    this.helm.reset();
    this.place(w);
    this.best=0;
    this.sound.focus(true);this.sound.unlock();
    this.save(true);
    this.display();
    // Draw the first playable frame with the controls in the same turn.
    // The local clock starts at zero after the new scenery is on the canvas.
    this.present(performance.now());
    this.previous=performance.now();
    this.drawAfter=this.previous+1000/HZ;
    this.focus();
  }
  // Only start from the slot that was actually shown. An independent lesson
  // or an old home screen may predate a fresh voyage in another tab.
  private canLaunch(){
    if(this.online||this.panel==='boot')return false;
    if(this.book.outdated){this.home();return false;}
    return true;
  }
  begin=(n:number, seed?:number)=>{
    if(!this.canLaunch())return;
    if(seed===undefined){
      const random=crypto.getRandomValues(new Uint32Array(1))[0];
      seed=this.game?.seed===random?(random+1)>>>0:random;
    }
    this.run(voyage(practiceCrew(n,this.lang),seed));
  };
  resume=()=>{
    if(!this.canLaunch())return;
    const save=this.book.saved;
    if(save)this.run(save);
    else this.display();
  };
  lesson=()=>{
    if(this.online)return;
    this.save(true);
    this.run(voyage(practiceCrew(2,this.lang),223,true));
  };

  private advance(dt:number) {
    this.stepTime+=dt*HZ;
    const steps=Math.floor(this.stepTime);
    this.stepTime-=steps;
    if(this.panel==='home'){
      if(this.show.tick>=565)this.show=trailer();
      const w=this.show;
      const count=this.reduced?Math.max(0,104-w.tick):steps;
      for(let j=0;j<count;j++){
        const a=still(), b=still();
        if(w.tick===46)a.fish=true;
        if(w.tick===226)b.fish=true;
        step(w,[a,b]);
      }
      this.nodes.canvas.style.opacity=String(Math.min(1,(578-w.tick)/34));
      return w;
    }
    if(this.link)return this.link.sample(dt);
    if(!this.game)return;
    const w=this.game;
    if(this.playing) {
      for(let j=0;j<steps&&w.phase!=='result';j++){
        const leg=w.leg, phase:string=w.phase;
        tick(w,[this.helm.read()]);
        if(leg!==w.leg||phase!==w.phase)this.helm.reset();
      }
      if(steps)this.save();
    }
    return w;
  }

  // The rules clock never waits for the winch. If its last receipt changes the
  // district, finish the physical pull in the old water over the first second.
  private catchUp(w:World,dt:number) {
    const old=this.last;
    if(old&&old.phase==='dive'&&(old.leg!==w.leg||old.phase!==w.phase)) {
      const last=w.sales.at(-1);
      if(last&&last.leg===old.leg&&w.tick-last.tick<1.17*HZ) {
        const sold=new Set(w.sales.map(s=>s.id));
        this.lift={...old,tick:w.tick,crew:old.crew.map(d=>({...d,hook:null,recall:0})),
          cargo:old.cargo.filter(b=>!sold.has(b.id)),bank:w.bank,sales:w.sales,serial:w.serial,cues:w.cues};
      }
    }
    this.last={...w,cargo:w.cargo.slice(),crew:w.crew.map(d=>({...d}))};
    if(this.lift){
      this.lift.tick+=dt*HZ;
      const d=this.helm.axis;
      if(this.lift.tick-this.lift.sales.at(-1)!.tick>1.17*HZ||(w.phase!=='result'&&(d.x||d.y)))this.lift=undefined;
    }
    return this.lift??w;
  }

  private paint(dt:number) {
    const stage=this.stage!;
    const w=this.advance(dt);
    if(!w)return;
    const home=this.panel==='home';
    if(!home&&this.nodes.canvas.style.opacity)this.nodes.canvas.style.opacity='';
    const view=home?w:this.catchUp(w,dt);
    this.visual=view;
    if(!home&&view.phase==='result'&&this.panel!=='end'){
      this.panel='end';this.helm.reset();this.best=record(w);this.display();
    }
    const s=scene(view);
    stage.draw(view,s,this.me,dt,home?'showcase':'follow',this.reduced);
    if(home)return;
    if(this.panel==='water'){
      // Movement can bring in the next scene immediately. Discrete actions
      // belong only to the visible water, never the exercise behind the winch.
      this.hud.hauling(!!this.lift);
      const t=tr(this.lang);
      const note=this.book.state==='changed'&&!w.lesson&&!this.online?t('Рейс открыт в другой вкладке', 'Voyage open in another tab'):
        this.book.state==='full'&&!w.lesson&&!this.online?t('Нет места для сохранения', 'No space to save'):'';
      this.bob.draw(view,s,this.me,stage.lens,this.helm,this.lang,this.touch,stage.fish,stage.suits,
        focus=>this.hud.draw(view,s,this.me,focus,this.lang,this.touch,this.sound.muted,note));
    }
    if(this.panel!=='pause')this.sound.draw(w,this.me,this.lift?scene(w):s);
  }
  private drawAfter=0;
  private frame=(now:number)=>{
    if(this.closed)return;
    this.requested=requestAnimationFrame(this.frame);
    this.present(now);
  };
  private present(now:number){
    if(this.lost||document.hidden)return;
    // Rotation changes the CSS boxes before ResizeObserver would run. Project
    // both canvases in the same viewport as the HUD on the first new frame.
    this.resize();
    const fps=this.panel==='water'?60:this.panel==='home'?40:24;
    if(this.previous&&now<this.drawAfter-.75)return;
    const dt=this.previous?Math.min(.45,Math.max(0,(now-this.previous)*.001)):0;
    this.drawAfter=this.previous?Math.max(this.drawAfter+1000/fps,now):now+1000/fps;
    this.previous=now;
    try{this.paint(dt);}
    catch(error) {
      cancelAnimationFrame(this.requested);
      this.save(true);
      this.panel='failed';this.link?.close();this.sound.focus(false);
      this.display();
      console.error('Bubble Salvage frame',error);
    }
  }
  close(){
    if(this.closed)return;
    window.clearTimeout(this.response);
    this.closed=true;
    this.save(true);
    cancelAnimationFrame(this.requested);
    this.options.abort();
    this.helm.close();this.link?.close();
    this.sound.close();this.stage?.close();
  }
}
