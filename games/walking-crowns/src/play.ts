import { bindInput, type Input } from './input';
import { type Language, tr } from './emblems';
import { guide } from './guide';
import { instruments, type Instruments } from './hud';
import { Receipts } from './receipts';
import { HZ, price, remaining, stop, type Gate } from './model';
import { Live, type Room } from './live';
import { coach, lesson, type Lesson } from './lesson';
import { Pose } from './pose';
import { Timeline } from './timeline';
import { gateFrame, projectFilm, Recorder, runningTime } from './film';
import { rewindFilm } from './rewind';
import { Album } from './album';
import { step } from './rules';
import { autopilot } from './pilot';
import { StreetMusic } from './music';
import { transfers } from './transfers';
import { ValleyView } from './view';
import { createSolo, preferences, remember, resumeSolo, saveSolo, visitors, type Solo } from './journal';
import { greeting, landmarks, pickBridge, tour, wards, welcome } from './panorama';
import type { Snapshot } from './wire';

export type Overlay = 'home'|'pause'|'rules'|'settings'|'replace'|'run'|'rest'|'result'|'lessonEnd'|'separated'|'tour'|'room'|'replay';
type Page='menu'|'solo'|'lesson'|'online';

/** One GL context and one input binding last through menus, lessons and play.
 * UI recomposition is driven by phase and label changes, not rendering rate. */
export class Play {
  private surface:HTMLCanvasElement;
  private hud:HTMLElement;
  private update:()=>void;
  private watch:ResizeObserver;
  private view:ValleyView;
  private panel!:Instruments;
  private receipts=new Receipts();
  private signs!:ReturnType<typeof guide>;
  private transfer!:ReturnType<typeof transfers>;
  private organ=new StreetMusic();
  private input!:Input;
  private actions?:AbortController;
  private life=new AbortController();
  private pose=new Pose();
  private menu=welcome();
  private last=0;
  private frame=0;
  private timeline=new Timeline();
  private archive=new Recorder();
  private album=new Album();
  private preview=true;
  private watching=false;
  private filmTime=0;
  private scrub?:HTMLInputElement;
  private jumped=false;
  private sheet?:HTMLElement;
  readonly results=(element: HTMLElement | null)=>{this.sheet=element??undefined;};
  readonly seekBar=(element: HTMLInputElement | null)=>{this.scrub=element??undefined;};
  slow=false;
  stopped=false;
  private presentation=0;
  private uiStamp='';
  private scene='';
  private ready=false;
  private disposed=false;
  private savedAt=0;
  private savedEvent=-1;
  private interrupted=false;
  private promptUntil=0;
  private previous:'home'|'pause'='home';
  private modal:'home'|'pause'|'rules'|'settings'|'replace'|'open'='home';

  lang:Language;
  prefs=preferences();
  live?:Live;
  solo?:Solo;
  stored=resumeSolo();
  private volatile?:Solo;
  private savedGame(){return this.volatile??resumeSolo()??this.stored;}
  lesson?:Lesson;
  shot?:Snapshot;
  page:Page='menu';
  notice='';
  part=0;
  panorama=false;
  ward?:Gate;
  get online(){return this.page==='online';}
  get overlay():Overlay {
    if(this.online&&(this.live?.link==='blocked'||this.live?.link==='elsewhere'))return 'separated';
    if(this.modal!=='open')return this.modal;
    if(!this.shot)return 'room';
    if(this.lesson?.phase==='miss'||this.lesson?.phase==='done')return 'lessonEnd';
    const phase=this.shot.valley.phase;
    if(phase==='result'&&this.watching&&this.shot.valley.episode)return 'replay';
    if(phase==='result'&&this.panorama)return 'tour';
    return phase==='rest'||phase==='result'?phase:'run';
  }
  get playing() {
    return this.ready&&this.overlay==='run'&&(!this.live||this.live.link==='playing')&&this.lesson?.phase!=='won'&&!document.hidden;
  }
  get voteOffline(){
    return !!this.live&&(this.live.link!=='playing'||!!this.shot?.visitors[this.shot.me].relief);
  }
  get elapsed(){return this.presentation;}
  get loaded(){return this.ready;}

  constructor(canvas:HTMLCanvasElement,hud:HTMLElement,lang:Language,update:()=>void,room?:Room) {
    this.surface=canvas;
    this.hud=hud;
    this.lang=lang;
    this.update=update;
    this.view=new ValleyView(canvas);
    const resize=()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w>0&&h>0) {
        this.view.resize(w,h);
        if(this.watching&&this.stopped)this.jumped=true;
      }
    };
    this.watch=new ResizeObserver(resize);
    this.watch.observe(canvas);
    resize();
    this.mount();
    this.organ.prime();
    const opts={signal:this.life.signal};
    window.addEventListener('keydown',e=>{
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
      if(this.overlay==='replay'&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){
        e.preventDefault();
        this.seek(e.code==='ArrowRight'?1:-1);
        return;
      }
      if(!['run','rest','tour','result'].includes(this.overlay))return;
      if(this.overlay==='run'&&e.code==='KeyM'){e.preventDefault();this.toggleMap();}
      if(this.overlay==='tour'){
        if(e.code==='KeyM')this.district();
        if(e.code==='ArrowRight'||e.code==='ArrowLeft')this.visit(e.code==='ArrowRight'?1:-1);
      }
    },opts);
    const sound=()=>{if(this.page!=='menu'&&!this.prefs.mute)this.organ.unlock();};
    window.addEventListener('pointerdown',sound,opts);
    const underPointer=(e:PointerEvent)=>{
      if(!this.panorama||this.ward!==undefined||this.overlay!=='tour'||!this.shot)return -1;
      const pos=this.view.lens.onGround(e.offsetX,e.offsetY);
      return pickBridge(this.shot.valley,this.shot.me,pos);
    };
    canvas.addEventListener('pointermove',e=>{
      if(!this.panorama||e.pointerType!=='mouse')return;
      canvas.classList.toggle('wc-target',underPointer(e)>=0);
    },opts);
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      const part=underPointer(e);
      if(part<0)return;
      e.preventDefault();
      if(part!==this.part)this.visit(part-this.part);
    },opts);
    window.addEventListener('keydown',sound,opts);
    window.addEventListener('pageshow',()=>{this.last=0;},opts);
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();
      this.pause();
      this.notice=tr(this.lang)('Восстанавливаем изображение…','Restoring graphics…');
      this.update();
    },opts);
    canvas.addEventListener('webglcontextrestored',()=>{
      this.notice='';
      this.last=0;
      resize();
      this.update();
    },opts);
    if(room) {
      this.page='online';
      this.modal='open';
      this.live=new Live(room,()=>{
        if(this.disposed)return;
        if(this.live?.latest)this.shot=this.live.latest;
        this.input.reset();
        if(this.live?.link==='final')this.modal='open';
        if(this.live?.link==='signal'&&this.shot)this.interrupted=true;
        if(this.live?.link==='playing'){
          if(this.overlay==='run'){
            this.focus();
            if(this.interrupted&&!document.hidden)this.promptUntil=performance.now()+3600;
          }
          this.interrupted=false;
        }
        this.update();
      });
    }
    void this.view.ready.then(()=>{
      if(this.disposed)return;
      // Finish the first composition before allowing Enter to start a trip.
      // Loading a material must never consume the first held direction.
      if(!this.online) {
        const {lens}=this.view;
        this.view.prepare(this.menu,0,this.menu.tick,0,true,'valley',greeting(0,lens.width/lens.height));
        this.view.paint();
      }
      this.frame=requestAnimationFrame(now=>{
        if(this.disposed)return;
        this.ready=true;
        this.paint(now);
        this.update();
      });
    },()=>{
      if(this.disposed)return;
      this.notice=tr(this.lang)('Не удалось загрузить дома. Обновите страницу.','Could not load the houses. Reload the page.');
      this.update();
    });
  }

  private mount() {
    this.actions?.abort();
    this.input?.close();
    this.transfer?.dispose();
    this.actions=new AbortController();
    const opts={signal:this.actions.signal};
    const panel=this.panel=instruments(this.hud,this.lang);
    this.signs=guide(this.hud,this.lang,panel.map);
    this.transfer=transfers(this.hud);
    this.input=bindInput({
      surface:this.surface,stick:panel.stick,crown:panel.crown,
      onMenu:()=>this.back(),
      playing:()=>this.playing,
      onChange:()=>{
        if(!this.playing)return;
        const input=this.input.sample();
        if(input.x||input.z||input.flip)this.promptUntil=0;
        if(this.live)this.live.set(input);
        else this.timeline.push(this.input.changedAt,input);
      },
      onSuspend:()=>this.away(),
      center:()=>{
        const shot=this.shot;
        return shot?this.view.lens.project(shot.valley.streets[shot.me].row[0],.85):
          {x:innerWidth/2,z:innerHeight/2};
      },
    });
    this.hud.hidden=true;
    panel.map.addEventListener('click',()=>this.toggleMap(),opts);
    panel.menu.addEventListener('click',()=>this.pause(),opts);
    panel.sound.addEventListener('click',()=>{this.mute();this.focus();},opts);
    panel.bell(this.prefs.mute);
    this.organ.enabled=!this.prefs.mute;
  }

  language(lang:Language) {
    this.lang=lang;
    if(this.shot&&!this.online)this.shot.visitors=visitors(lang,this.shot.valley.streets.length);
    this.mount();
    this.update();
  }
  mute(){
    this.prefs.mute=!this.prefs.mute;
    this.organ.mute(this.prefs.mute);
    this.panel.bell(this.prefs.mute);
    this.changed();
  }
  changed() {
    remember(this.prefs);
    this.update();
  }
  private toggleMap(){
    this.signs.expand(!this.signs.large);
    this.focus();
  }
  private focus(){
    if(!this.disposed)this.surface.focus({preventScroll:true});
  }
  private checkpoint(replace=false){
    if(!this.solo)return;
    const result=saveSolo(this.solo,replace);
    this.savedAt=this.solo.w.tick;
    this.savedEvent=this.solo.w.serial;
    if(result==='ok'){
      if(this.volatile)this.notice='';
      this.volatile=undefined;
      this.stored=this.solo;
      return;
    }
    // A denied write must not discard the only copy when the player opens
    // practice or goes back to the menu. A different tab's game stays intact.
    if(result==='error')this.volatile=this.stored=this.solo;
    this.notice=result==='other'?
      tr(this.lang)('В другой вкладке открыта более новая партия.','Another tab has a newer game.'):
      tr(this.lang)('Не удалось сохранить. Игра доступна до закрытия или обновления страницы.','Could not save. This game lasts until you close or reload the page.');
  }

  private enter(page:Page,shot:Snapshot){
    this.shot=shot;
    this.album=new Album();
    this.preview=true;
    this.page=page;
    this.panorama=false;
    this.watching=false;
    this.notice='';
    this.part=0;
    this.scene='';
    this.mount();
    this.play();
  }
  begin(force=false){
    const old=this.savedGame();
    if(old&&old.w.phase!=='result'&&!force){this.modal='replace';this.update();return;}
    this.start(createSolo(this.prefs),true);
  }
  private start(game:Solo,replace:boolean){
    this.archive=new Recorder();
    this.solo=game;
    this.lesson=undefined;
    this.enter('solo',{valley:game.w,me:0,visitors:visitors(this.lang,game.w.streets.length)});
    this.checkpoint(replace);
  }
  resume(){
    const game=this.savedGame();
    if(game)this.start(game,false);
  }
  again(repeat:boolean) {
    if(this.solo)this.start(createSolo(this.prefs,this.solo,repeat),true);
  }
  practice(retry=false) {
    this.checkpoint();
    this.solo=undefined;
    const prev=this.lesson;
    this.lesson=retry&&prev?lesson(prev.stage,prev.attempt+1,prev.active>=90*HZ?0:prev.active):lesson();
    this.enter('lesson',{valley:this.lesson.w,me:0,visitors:visitors(this.lang,2)});
  }
  home() {
    if(this.online)return;
    this.checkpoint();
    this.input.reset();
    this.organ.suspend(true);
    this.solo=undefined;
    this.lesson=undefined;
    this.page='menu';
    this.shot=undefined;
    this.scene='';
    this.modal='home';
    this.stored=this.savedGame();
    this.update();
  }
  continueLesson() {
    const current=this.savedGame();
    if(current&&current.w.phase!=='result')this.resume();
    else this.begin(true);
  }

  private away() {
    this.checkpoint();
    this.organ.suspend(true);
    this.last=0;
    this.live?.suspend(true);
    if(this.overlay==='run'||this.overlay==='rest'||this.overlay==='room')this.pause();
  }
  play() {
    this.modal='open';
    this.last=0;
    this.timeline.reset(performance.now());
    this.input.reset();
    this.organ.suspend(false);
    this.live?.suspend(false);
    this.focus();
    this.update();
  }
  pause() {
    if(this.page==='menu'||this.shot?.valley.phase==='result')return;
    this.modal='pause';
    this.promptUntil=0;
    this.signs.expand(false);
    this.input.reset();
    this.live?.suspend(true);
    this.organ.suspend(true);
    this.checkpoint();
    this.update();
  }
  back() {
    if(this.signs.large){this.toggleMap();return;}
    switch(this.overlay){
      case 'replay': this.leaveFilm();break;
      case 'tour': this.fly();break;
      case 'rules': case 'settings': this.modal=this.previous;this.update();break;
      case 'replace': this.home();break;
      case 'pause':this.play();break;
      case 'lessonEnd':this.home();break;
      case 'run':case 'rest':case 'room':this.pause();break;
      case 'result':if(!this.online)this.home();break;
    }
  }
  panelFor(settings:boolean) {
    this.previous=this.page==='menu'?'home':'pause';
    this.modal=settings?'settings':'rules';
    this.update();
  }
  signal(){
    if(!this.shot||this.shot.valley.phase!=='rest'||this.voteOffline)return;
    if(this.live)this.live.set({...stop,ready:true});
    else if(this.solo)this.solo.w.streets[0].ready=true;
    this.update();
  }
  featuredBridge() {
    this.part=0;
    this.preview=true;
    this.presentation=0;
    this.update();
  }
  watchFilm(slow=false){
    const clip=this.shot?.valley.episode;
    if(!clip||!['result','tour','replay'].includes(this.overlay))return;
    this.preview=false;
    this.watching=true;
    this.jumped=false;
    this.slow=slow;
    this.stopped=false;
    this.filmTime=0;
    this.last=0;
    this.scene='';
    this.tune();
    this.update();
  }
  get skipSeconds(){
    const clip=this.shot?.valley.episode;
    if(!clip?.arrival||this.filmTime*HZ+1e-8<gateFrame(clip))return 0;
    return (clip.arrival[0].tick-clip.frames[clip.frames.length-1].tick)/HZ;
  }
  get ended(){
    return !!this.shot?.valley.episode&&this.filmTime>=runningTime(this.shot.valley.episode);
  }
  private tune(){
    this.organ.reset();
    this.organ.suspend(false);
  }
  toggleFilm(){
    if(this.ended){this.watchFilm(this.slow);return;}
    this.stopped=!this.stopped;
    if(this.stopped&&this.filmTime===0)this.jumped=true;
    this.organ.suspend(this.stopped);
    this.update();
  }
  speedFilm(){
    if(this.ended){this.watchFilm(!this.slow);return;}
    this.slow=!this.slow;
    this.update();
  }
  private seek(by:number){
    this.seekFrame(by>0?Math.floor(this.filmTime*HZ+1e-6)+1:Math.ceil(this.filmTime*HZ-1e-6)-1);
  }
  seekFrame(frame:number) {
    const clip=this.shot?.valley.episode;
    if(!clip||!Number.isFinite(frame))return;
    this.filmTime=Math.max(0,Math.min(Math.round(frame)/HZ,runningTime(clip)));
    if(this.scrub)this.scrub.valueAsNumber=Math.round(this.filmTime*HZ);
    this.stopped=true;
    this.jumped=true;
    this.organ.suspend(true);
    this.update();
  }
  leaveFilm(){
    this.watching=false;
    this.scene='';
    this.tune();
    this.update();
  }
  fly(){
    this.preview=false;
    this.surface.classList.remove('wc-target');
    this.panorama=!this.panorama;
    this.ward=undefined;
    this.presentation=0;
    this.update();
  }
  district(){
    if(!this.panorama||!this.shot)return;
    this.surface.classList.remove('wc-target');
    const {valley:w,me}=this.shot;
    if(this.ward===undefined)this.ward=landmarks(w,me)[this.part]?.gate??wards(w)[0];
    else this.ward=undefined;
    this.presentation=0;
    this.update();
  }
  visit(direction:number){
    if(!this.shot)return;
    const {valley:w,me}=this.shot;
    if(this.ward!==undefined){
      const sites=wards(w);
      this.ward=sites[(sites.indexOf(this.ward)+direction+sites.length)%sites.length];
    }else{
      const count=Math.max(1,landmarks(w,me).length);
      this.part=(this.part+direction+count)%count;
      if(!this.panorama){this.presentation=0;this.preview=true;}
    }
    this.update();
  }

  private simulate(now:number){
    if(this.page==='menu'||!this.shot||this.online||this.modal!=='open')return;
    while(true){
      const input=this.timeline.next(now);
      if(!input)break;
      const w=this.shot.valley;
      if(w.phase==='result'||this.lesson?.phase==='miss'||this.lesson?.phase==='done'){
        break;
      }
      if(this.lesson) {
        const old=this.lesson.stage;
        coach(this.lesson,input);
        this.shot.valley=this.lesson.w;
        if(old!==this.lesson.stage) {
          this.timeline.reset(now);
          this.input.reset();
          this.scene='';
          this.mount();
        }
      } else if(this.solo){
        const {w,pilots}=this.solo;
        const old=w.phase;
        step(w,w.streets.map((_,i)=>i===0?input:autopilot(w,i,pilots[i])));
        this.archive.frame(w);
        this.album.frame(w);
        if(old!==w.phase&&w.phase!=='run')this.input.reset();
        if(w.tick-this.savedAt>=HZ||this.savedEvent!==w.serial||old!==w.phase)this.checkpoint();
      }
    }
  }
  private paint=(now:number)=>{
    if(this.disposed)return;
    this.frame=requestAnimationFrame(this.paint);
    if(document.hidden)return;
    const delta=this.last?(now-this.last)/1000:0;
    const run=this.overlay==='run'||this.overlay==='replay';
    // Allow every other refresh on a 144 Hz panel (72 fps). A 1/64 s
    // threshold skipped two refreshes and left 90 Hz panels at 45 fps.
    if(this.last&&delta<(run?1/94:1/32))return;
    // A renderer can be frozen without delivering a visibility event first.
    // Never replay the old held direction on top of a relief driver's trip.
    if(delta>2&&this.overlay==='run'){
      // Compiling the first view of a new valley can outlast the first
      // countdown frames. No street was moving under our control then.
      // Real visibility/freeze events always suspend, including at the start.
      if(!this.scene||this.shot?.valley.phase==='start'){
        this.input.reset();
        this.timeline.reset(now);
      }else this.away();
    }
    this.last=now;
    const dt=Math.min(.09,delta||1/60);
    if(this.live?.latest)this.shot=this.live.latest;
    if(this.live&&this.playing)this.live.set(this.input.sample());
    if(this.live&&this.shot)this.album.frame(this.shot.valley);
    this.simulate(now);
    const shot=this.shot;
    const w=shot?.valley??this.menu,seat=shot?.me??0;
    const overlay=this.overlay;
    const active=overlay==='run';
    const inMenu=!shot;
    const reduced=this.prefs.reduced;
    const end=w.phase==='rest'||w.phase==='result';
    const frozen=this.modal!=='open'&&!inMenu&&!this.online;
    const replay=overlay==='replay';
    const scene=replay?'replay':inMenu?'front':this.page+w.round+(end?w.phase:'road');
    if(this.scene!==scene){
      this.scene=scene;
      this.presentation=0;
      if(end)this.input.reset();
      this.view.cast.reset();
      this.view.lens.reset();
      this.pose.reset();
    }
    this.hud.classList.toggle('wc-replaying',replay);
    if(replay&&w.episode&&shot){
      const clip=w.episode,driver=clip.encounter.seat;
      const speed=this.slow ? .25 : 1;
      const wasAtGate=this.skipSeconds>0;
      const jump=this.jumped;
      this.jumped=false;
      if(jump) {
        rewindFilm(w,clip,Math.round(this.filmTime*HZ),reduced,this.view.lens,this.view.cast);
        this.transfer.dispose();
      }else if(!this.stopped)this.filmTime=Math.min(runningTime(clip),this.filmTime+delta*speed);
      else return;
      if(!jump&&!wasAtGate&&this.skipSeconds){
        this.view.lens.reset();
        this.view.cast.reset();
        this.transfer.dispose();
        this.organ.reset();
        this.update();
      }
      if(this.scrub){
        const index=Math.floor(this.filmTime*HZ+1e-6);
        if(this.scrub.valueAsNumber!==index)this.scrub.valueAsNumber=index;
      }
      const {w:moment,at}=projectFilm(w,clip,this.filmTime);
      this.hud.hidden=false;
      this.hud.classList.remove('wc-teach');
      this.view.prepare(moment,driver,at,jump?1/HZ:dt*speed,reduced);
      this.view.paint();
      this.panel.draw(moment,driver,shot.visitors,true);
      this.transfer.draw(moment,this.view.cast,this.view.lens,at,reduced);
      this.organ.update(moment,driver,this.view.cast);
      if(!this.stopped&&this.ended){
        this.stopped=true;
        this.organ.suspend(true);
        this.update();
      }
      return;
    }
    if(!frozen)this.presentation+=dt;
    const {view}=this, aspect=view.lens.width/view.lens.height;
    const age=this.live?Math.max(0,Math.min(4,(now-this.live.received)*HZ/1000)):this.timeline.fraction(now);
    const at=inMenu||w.phase==='result'?w.tick+this.presentation*HZ:w.tick+age;
    const input=this.input.sample(false);
    if(this.live)input.flip=this.live.predictingTurn;
    const visible=active&&this.playing?this.pose.show(w,seat,input,age,this.online,dt):w;
    const sweep=reduced?0:this.presentation;
    // The diorama can show how the featured street was actually paid.
    // Keep clocks, audio, HUD and readiness on the current match.
    const past=end&&this.preview&&!reduced&&!this.panorama
      ? this.album.show(w,this.presentation,w.phase==='result'?landmarks(w,seat)[this.part]:undefined)
      : undefined;
    const covered=end&&this.sheet?(aspect<.97?this.sheet.offsetHeight/view.lens.height:
      (this.sheet.offsetLeft+this.sheet.offsetWidth)/view.lens.width):undefined;
    let target=inMenu?greeting(sweep,aspect):
      end?tour(w,seat,sweep,aspect,this.part,this.panorama,this.ward,past?.centre,covered):undefined;
    // Once the last lesson has settled, follow the actual gate's payment
    // to the span funded by that delivery. The street is already stopped.
    if(this.lesson?.stage===3 && (this.lesson.phase==='won'||this.lesson.phase==='done')){
      const span=w.bridges.find(b=>b.opens>=0);
      if(span && w.tick-span.started>=HZ*.71) {
        target={focus:span,angle:reduced?0:-.18,height:Math.max(10.43,10.03/aspect),pitch:53};
      }
    }
    this.hud.hidden=!active;
    this.hud.classList.toggle('wc-teach',!!this.lesson);
    if(!frozen||!this.uiStamp.startsWith(overlay+'/')) {
      const crossingHint=this.lesson?.phase==='return' && (this.lesson.wide ||
        w.tick-w.streets[1].safeUntil>HZ*4);
      view.prepare(past?.moment??visible,past?.seat??seat,past?.at??at,dt,reduced,'valley',target,crossingHint);
      view.paint();
    }
    if(shot&&!inMenu) {
      if(active){
        const hint=this.promptUntil>now&&this.playing&&w.phase==='run'
          ? matchMedia('(pointer:coarse)').matches
            ? tr(this.lang)('Снова в игре · коснитесь поля заново','Back online · touch the field again')
            : tr(this.lang)('Снова в игре · нажмите стрелку заново','Back online · press a direction again')
          : '';
        const statement=this.live&&this.playing&&w.phase==='run'&&!shot.visitors[seat].relief
          ? this.receipts.observe(w,seat) : undefined;
        this.panel.draw(w,seat,shot.visitors,!!this.lesson,hint,statement);
        this.transfer.draw(visible,view.cast,view.lens,at,reduced);
        this.signs.draw(w,seat,view.lens,this.lesson,this.transfer.badges);
      }
      this.organ.update(w,seat,view.cast);
    }
    const l=this.lesson;
    const stamp=[overlay,this.page,w.phase,w.round,l?.stage,l?.phase,
      overlay==='pause'?w.streets[seat].score:'',
      !active||l||w.phase==='start'?Math.ceil(remaining(w)/HZ):'',w.streets[seat]?.row.length,
      w.phase==='rest'?w.streets.map(s=>Number(s.ready)).join(''):'',w.phase==='rest'&&this.voteOffline,
      l?price(w.streets[0].row):'',l?.wide,l?Math.ceil((w.streets[1].safeUntil-w.tick)/HZ):'',
      this.live?.link,this.notice].join('/');
    if(this.uiStamp!==stamp){
      this.uiStamp=stamp;
      this.update();
    }
  };

  close() {
    this.disposed=true;
    this.checkpoint();
    cancelAnimationFrame(this.frame);
    this.life.abort();
    this.actions?.abort();
    this.watch.disconnect();
    this.input.close();
    this.live?.close();
    this.transfer.dispose();
    this.view.dispose();
    this.organ.dispose();
    this.hud.replaceChildren();
  }
}
