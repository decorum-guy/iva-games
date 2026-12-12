import { useEffect, useRef, useState } from 'react';
import '@fontsource-variable/cormorant-garamond';
import { advance, GOAL, REACH, restore, retry, voyage } from './core/river';
import type { Run, Signal } from './core/river';
import { createScene } from './scene';
import { RiverSound } from './sound';
import './style.css';

const prefix='iva.moonwake.1.';
function read(key:string){try{return localStorage.getItem(key);}catch{return null;}}
function write(key:string,value:string|null){
  try{if(value===null) localStorage.removeItem(key); else localStorage.setItem(key,value);}catch{ /* Private mode. */ }
}
const load=()=>restore(read(prefix+'run'));
type Mode='home'|'play'|'pause'|'ending'|'win'|'short'|'help'|'lost'|'unavailable';
const glyphs = {
  back:'M21 12H3m8 8-8-8 8-8', go:'M3 12h18m-8-8 8 8-8 8',
  on:'M3 9v6h4l5 4V5L7 9z M15 8q4 4 0 8 M18 5q7 7 0 14',
  off:'M3 9v6h4l5 4V5L7 9z M16 9l6 6m-6 0 6-6',
  gate:'M2 4q10 3 20 0M3 7q9 2 18 0M4 12h16M8 8 7 21m9-13 1 13M12 9v3',
  fire:'M8 3h8M8 5q-8 6 0 12h8q8-6 0-12z M8 19h8m-4 0v3M10 5q-4 6 0 12m4 0q4-6 0-12',
  rock:'M12 2 6 10l3 11h6l3-11zM12 2l-1 8 1 11 2-11zM6 10h12',
  pause:'M8 5v14m8-14v14', help:'M8 8a4 4 0 1 1 7 2.5c-1.6 1.5-3 1.5-3 4m0 4h.01',
};
function Icon({name}:{name:keyof typeof glyphs}){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={name==='pause'?3:1.55} aria-hidden="true"><path d={glyphs[name]}/></svg>;
}
function Seal(){
  return <svg className="mw-seal" viewBox="0 0 110 64" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
    <path d="M37 39a21 21 0 1 1 36 0M13 44q13-8 33-1t34-1q11-4 19 0M25 51q9-4 25 0t29-1M46 58q10 3 21 0"/>
    <path d="M55 13q1 14 12 15-11 0-12 13-1-12-12-13 11-2 12-15M21 21q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6M86 10q0 7 6 7-6 0-6 7 0-7-6-7 6 0 6-7" fill="currentColor"/>
  </svg>;
}

export default function Game(){
  const [en,setEn]=useState(()=>read('iva.portal.language')==='en');
  const t=(ru:string,eng:string)=>en?eng:ru;
  const [muted,setMuted]=useState(()=>read(prefix+'mute')==='yes');
  const [best,setBest]=useState(()=>Number(read(prefix+'best'))||0);
  const [mode,setMode]=useState<Mode>('home');
  const [saved,setSaved]=useState(load);
  const [run,setRun]=useState(voyage);
  const [message,setMessage]=useState<Signal|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const controller=useRef<ReturnType<typeof mount>|null>(null);
  const title=t('Лунный след','Moonwake');
  const stages=[t('Цветущие берега','Blossom banks'),t('Нефритовый плёс','Jade waters'),t('Последний рассвет','Last dawn')];
  useEffect(()=>{
    document.documentElement.lang=en?'en':'ru';
    document.title=title+' · Iva Games';
  },[title,en]);

  function mount(el:HTMLCanvasElement){
    const scene=createScene(el);
    const sound=new RiverSound();
    let state:Mode='home',r=voyage(),silent=muted;
    let last=0,id=0,hud=0,checkpoint=0,endDelay=0,feedback=0;
    const keys=new Set<string>();
    let target:number|null=null, finger:number|null=null;
    const save=(value:Run|null)=>{
      setSaved(value?{...value}:null);
      write(prefix+'run',value?JSON.stringify(value):null);
    };
    function change(next:Mode){
      keys.clear();target=null;finger=null;
      setMessage(null);
      state=next;
      setMode(next);
      setRun({...r});
      sound.set(!silent && (next==='play'||next==='ending'||next==='win'));
      if(next==='pause'||next==='lost') save(r);
    }
    function play(value?:Run){
      if(value) r={...value};
      last=performance.now();
      save(r);
      change('play');
    }
    function signal(s:Signal){
      scene.signal(s,r);
      sound.cue(s,r.chain);
      if(s==='short'){
        save(retry(r)); change('short');
      }else if(s==='win'){
        save(null);
        setBest(old=>{
          const record=Math.max(old,r.score);
          write(prefix+'best',String(record));return record;
        });
        endDelay=2.2;
        change('ending');
      }else if(s==='gate'||s==='rock'||s==='fire'){
        feedback=s==='gate'?1.9:.82;
        setMessage(s);
      }
      setRun({...r});
    }
    function tick(now:number){
      const dt=Math.max(0,Math.min(.1,(now-last)/1000));
      last=now;
      id=requestAnimationFrame(tick);
      if(document.hidden||state==='lost') return;
      if(state==='play'){
        const direction=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
        advance(r,dt,direction,target,signal);
        sound.turn(r.vx);
        hud+=dt; checkpoint+=dt;
        if(feedback>0 && (feedback-=dt)<=0) setMessage(null);
        if(hud>.1){ setRun({...r}); hud=0; }
        if(checkpoint>1.5 && r.distance<REACH){ write(prefix+'run',JSON.stringify(r));checkpoint=0; }
      }
      if(state==='ending' && (endDelay-=dt)<=0) change('win');
      if(state==='pause' && el.clientWidth===el.width/devicePixelRatio && el.clientHeight===el.height/devicePixelRatio) return;
      scene.frame(state==='pause'?0:dt,r,state==='home'||state==='help',state==='play',state==='ending'||state==='win');
    }
    function key(e:KeyboardEvent){
      if(e.altKey||e.ctrlKey||e.metaKey) return;
      if(e.code==='Escape' && !e.repeat){
        if(state==='pause') play();
        else if(state==='play') change('pause');
        else if(state==='help') change('home');
        return;
      }
      if(state==='play' && ['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code)){
        e.preventDefault();target=null;keys.add(e.code);
      }
    }
    const release=(e:KeyboardEvent)=>keys.delete(e.code);
    const steer=(e:PointerEvent)=>{
      if(state==='play' && finger===e.pointerId){
        keys.clear();
        target=scene.steer(e.clientX,e.clientY);
      }
    };
    const down=(e:PointerEvent)=>{
      if(state!=='play'||!e.isPrimary||e.button!==0) return;
      finger=e.pointerId;
      el.setPointerCapture(finger);
      steer(e);
    };
    const up=(e:PointerEvent)=>{if(e.pointerId===finger)finger=null;};
    const pause=()=>{if(state==='play') change('pause');};
    const visibility=()=>{
      if(document.hidden) {pause();sound.set(false);}
      else last=performance.now();
    };
    const lose=(e:Event)=>{
      e.preventDefault();
      if(state==='play') pause();
      state='lost';setMode('lost');sound.set(false);
    };
    const recover=()=>{r=load()??voyage();change(load()?'pause':'home');};
    window.addEventListener('keydown',key);
    window.addEventListener('keyup',release);
    window.addEventListener('blur',pause);
    window.addEventListener('pagehide',pause);
    document.addEventListener('visibilitychange',visibility);
    el.addEventListener('pointerdown',down);
    el.addEventListener('pointermove',steer);
    el.addEventListener('lostpointercapture',up);
    el.addEventListener('webglcontextlost',lose);
    el.addEventListener('webglcontextrestored',recover);
    id=requestAnimationFrame(tick);
    return {change,play,mute(value:boolean){
      silent=value;
      sound.set(!value&&state!=='pause');
    },destroy(){
      cancelAnimationFrame(id);
      window.removeEventListener('keydown',key);
      window.removeEventListener('keyup',release);
      window.removeEventListener('blur',pause);
      window.removeEventListener('pagehide',pause);
      document.removeEventListener('visibilitychange',visibility);
      el.removeEventListener('pointerdown',down);
      el.removeEventListener('pointermove',steer);
      el.removeEventListener('lostpointercapture',up);
      el.removeEventListener('webglcontextlost',lose);
      el.removeEventListener('webglcontextrestored',recover);
      sound.close();scene.dispose();
    }};
  }
  useEffect(()=>{
    let live=true;
    const frame=requestAnimationFrame(()=>{
      if(!live||!canvas.current)return;
      try{controller.current=mount(canvas.current);}
      catch(error){console.error(error);setMode('unavailable');}
    });
    return ()=>{live=false;cancelAnimationFrame(frame);controller.current?.destroy();controller.current=null;};
  },[]);
  const change=(next:Mode)=>controller.current?.change(next);
  const play=(r?:Run)=>controller.current?.play(r);
  const home=mode==='home',active=mode==='play';
  const soundButton=<button className="mw-icon" aria-label={muted?t('Включить звук','Sound on'):t('Выключить звук','Mute')} onClick={()=>{
    write(prefix+'mute',!muted?'yes':'no');setMuted(!muted);controller.current?.mute(!muted);
  }}><Icon name={muted?'off':'on'}/></button>;
  const directions=t('Ведите лодку пальцем, мышью или стрелками ← →','Steer by touch, mouse or ← →');
  return <main className={'mw mw-'+mode}>
    <canvas ref={canvas} aria-label={t('Лодка на ночной реке','Boat on the night river')}/>
    <div className="mw-shade"/>
    {(home||active)&&<header>
      {home?<a href="/games"><Icon name="back"/> Iva Games</a>:<div className="mw-count"><Icon name="fire"/><b>{run.fires}</b><span>/ {GOAL}</span></div>}
      {active&&<div className="mw-river">
        <span>{stages[run.stage]}</span>
        <div><i style={{width:((run.stage+run.distance/REACH)/3)*100+'%'}}/>
        {[0,1,2].map(n=><em key={n} className={run.stage>n||run.stage===n&&run.fires>=GOAL?'lit':''}><Icon name="gate"/></em>)}</div>
      </div>}
      <nav>{home&&<button className="mw-icon" onClick={()=>{write('iva.portal.language',en?'ru':'en');setEn(!en);}}>{en?'RU':'EN'}</button>}
      {soundButton}
      {active&&<button className="mw-icon" aria-label={t('Пауза','Pause')} onClick={()=>change('pause')}><Icon name="pause"/></button>}</nav>
    </header>}
    {home&&<section className="mw-intro">
      <div className="mw-title"><Seal/><h1>{en?'Moonwake':<>Лунный <br/>след</>}</h1></div>
      <div className="mw-call">
        <p>{t('Соберите свет для трёх ворот','Gather light for three gates')}</p>
        <button className="mw-gold" onClick={()=>play(saved??voyage())}>{saved?t('Продолжить','Continue'):t('В путь','Set sail')}<Icon name="go"/></button>
        <button className="mw-text" onClick={()=>change('help')}>{t('Как играть','How to play')}</button>
      </div>
    </section>}
    {home&&best>0&&<div className="mw-record">{t('Рекорд','Best')} · {best}</div>}
    {active&&<>
      <div className="mw-score">{run.score}{run.chain>1&&<span>{t('Серия','Streak')} × {run.chain}</span>}</div>
      <div className="mw-note" role="status">{message==='gate'?t('Ворота зажглись','Gate lit'):message==='rock'?t('Кристалл гасит огонь','Crystals drain light'):
        run.distance<20&&run.stage===0?directions:run.stage===0&&run.distance<48?t('Соберите 6 золотых фонарей','Collect 6 golden lanterns'):
        run.stage===0&&run.distance<68?t('Обходите кристаллы','Avoid the crystals'):run.distance>131?(run.fires>=GOAL?t('Света хватит','Enough light'):t('Мало света','Not enough light')):''}</div>
    </>}
    {!home&&!active&&mode!=='ending'&&<section className="mw-dialog">
      <Seal/>
      {mode==='help'?<>
        <h2>{t('Как играть','How to play')}</h2>
        <p>{directions}</p>
        <div className="mw-rule"><Icon name="fire"/>{t('Соберите хотя бы 6 фонарей перед каждыми воротами. За серию получите больше очков.','Gather at least 6 lanterns before each gate. Keep a streak for extra points.')}</div>
        <div className="mw-rule"><Icon name="rock"/>{t('Кристалл гасит один огонь и прерывает серию.','A crystal costs one light and breaks your streak.')}</div>
        <button className="mw-gold" onClick={()=>play(saved??voyage())}>{saved?t('Продолжить','Continue'):t('В путь','Set sail')}<Icon name="go"/></button>
      </>:mode==='pause'?<>
        <h2>{t('Пауза','Paused')}</h2>
        <p>{stages[run.stage]} · {run.fires} / {GOAL}</p><p>{directions}</p>
        <button className="mw-gold" onClick={()=>play()}>{t('Продолжить','Resume')}<Icon name="go"/></button>
      </>:mode==='win'||mode==='short'?<>
        <h2>{mode==='win'?t('Река засияла','The river shines'):t('Мало света','Not enough light')}</h2>
        <p>{mode==='win'?t('Зажжены все трое ворот','All three gates are lit'):t('У ворот','At the gate')+' · '+run.fires+' / '+GOAL}</p>
        <p>{mode==='win'?t('Фонари','Lanterns')+' · '+(run.carried+run.fires)+' / 36   ·   '+t('Серия','Streak')+' × '+run.longest:
          t('Соберите 6 фонарей. Обходите кристаллы.','Gather 6 lanterns. Avoid crystals.')}</p>
        {mode==='win'&&<strong>{run.score} · {t('Рекорд','Best')} {best}</strong>}
        <button className="mw-gold" onClick={()=>play(mode==='win'?voyage():retry(run))}>{mode==='win'?t('Ещё раз','Play again'):t('Повторить участок','Retry reach')}<Icon name="go"/></button>
      </>:<>
        <h2>{mode==='lost'?t('Возвращаемся на реку','Returning to the river'):t('Нужен WebGL 2','WebGL 2 required')}</h2>
        <p>{t('Включите аппаратное ускорение в браузере или откройте игру в другом браузере.','Enable hardware acceleration or try another browser.')}</p>
        <button className="mw-gold" onClick={()=>location.reload()}>{t('Обновить','Reload')}</button>
      </>}
      {mode==='lost'||mode==='unavailable'?<a href="/games">Iva Games</a>:<button className="mw-text" onClick={()=>change('home')}>{t('В меню','Menu')}</button>}
    </section>}
  </main>;
}
