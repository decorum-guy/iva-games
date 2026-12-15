import { clamp, HZ } from '../src/contact';
import { Helm } from '../src/helm';
import { Hud } from '../src/hud';
import { Marks } from '../src/marks';
import { Sound } from '../src/orchestra';
import { scene } from '../src/resort';
import { Stage } from '../src/stage';
import { tr, type Lang } from '../src/words';
import { source } from './take';
import './watch.css';

window.addEventListener('error',()=>{
  const text=document.createElement('p');
  text.textContent='Не удалось прочитать повтор · Cannot read this recording';
  document.body.replaceChildren(text);
},{once:true});

const button=(id:string)=>document.querySelector<HTMLButtonElement>('#'+id)!;
const canvas=document.querySelector<HTMLCanvasElement>('#gl')!;
const ink=document.querySelector<HTMLCanvasElement>('#ink')!;
const overlay=document.querySelector<HTMLElement>('#hud')!;
const area=document.querySelector('main')!;
const output=document.querySelector('output')!;
const scrub=document.querySelector('input')!;
const play=button('play'),speed=button('speed'),seat=button('seat'),translate=button('lang');
const volume=new Sound(false);
const rates=[1,.5,.25,2];
const noop=()=>undefined;
let lang:Lang='ru',me=0,rate=0,playing=false,then=0,lastPaint=-1,closed=false;
volume.prepare();
const [stage,take]=await Promise.all([Stage.mount(canvas),fetch('/take').then(r=>r.json()).then(source)]);
const {first,end,at}=take;
// The link can point at a particular pickup from a particular seat.
function bookmark(){
  const opts=new URLSearchParams(location.hash.slice(1));
  const tick=Number(opts.get('tick')),seat=Number(opts.get('seat'));
  const next=Number.isSafeInteger(tick)?clamp(tick,first,end):first;
  me=Number.isInteger(seat)?clamp(seat-1,0,at(next).crew.length-1):0;
  return next;
}
let time=bookmark();
const marks=new Marks(ink);
const helm=new Helm(canvas,{flip:toggle,mute,sound:noop,changed:noop,focus:noop,pick:noop,hidden:b=>{if(b)pause();},playing:()=>false});
const hud=new Hud(overlay,{press:noop,pause:toggle,sound:mute,focus:noop});
overlay.querySelectorAll<HTMLButtonElement>('.bl-keys button').forEach(b=>b.disabled=true);
scrub.min=String(first);scrub.max=String(end);
const resize=()=>{
  const {clientWidth:w,clientHeight:h}=area;
  stage.resize(w,h,devicePixelRatio);marks.resize(w,h,devicePixelRatio);
  paint(.5);
};
function paint(dt:number){
  const w=at(Math.floor(time));
  const s=scene(w);
  stage.draw(w,s,me,dt);
  const palace=w.phase==='result';
  ink.style.display=overlay.style.display=palace?'none':'';
  if(!palace){
    marks.draw(w,s,me,stage.lens,helm,lang,false,stage.fish,stage.suits,
      hand=>hud.draw(w,s,me,hand,lang,false,volume.muted));
  }
  if(playing)volume.draw(w,me,s);
  const tick=Math.floor(time);
  output.textContent=(tick-first)/HZ>=60?
    Math.floor((tick-first)/(60*HZ))+':'+String(Math.floor((tick-first)/HZ)%60).padStart(2,'0')+' · '+tick:
    ((tick-first)/HZ).toFixed(2)+' s · '+tick;
  if(palace)output.textContent=w.bank+' / '+w.goal+' · '+tick;
  scrub.value=String(tick);
  seat.textContent='№'+(me+1);
  const t=tr(lang);
  play.textContent=playing?t('Пауза','Pause'):t('Пуск','Play');
  seat.title=t('Сменить водолаза','Change diver');
  scrub.setAttribute('aria-label',t('Такт','Tick'));
  translate.textContent=t('EN','RU');
  lastPaint=tick;
}
function pause(){
  playing=false;volume.focus(false);
  paint(0);
}
function toggle(){
  if(playing){pause();return;}
  if(time>=end)time=first;
  volume.focus(true);volume.unlock();playing=true;then=performance.now();
  paint(.02);
}
function mute(){
  volume.toggle();paint(0);
}
function seek(to:number){
  playing=false;volume.focus(false);
  const gap=to-time;
  if(gap<0)hud.reset();
  time=clamp(to,first,end);
  paint(Math.abs(gap)>5?.5:Math.abs(gap)/HZ);
}
function frame(now:number){
  if(closed)return;
  requestAnimationFrame(frame);
  if(!playing)return;
  const dt=clamp((now-then)*.001,0,.2)*rates[rate];
  then=now;
  time=Math.min(end,time+dt*HZ);
  if(Math.floor(time)>lastPaint)paint((Math.floor(time)-lastPaint)/HZ);
  if(time>=end)pause();
}
function swap(){
  me=(me+1)%at(Math.floor(time)).crew.length;
  paint(.5);
}
play.onclick=toggle;
speed.onclick=()=>{rate=(rate+1)%rates.length;speed.textContent=rates[rate]+'×';};
seat.onclick=swap;
translate.onclick=()=>{
  document.documentElement.lang=lang=lang==='ru'?'en':'ru';
  paint(0);
};
scrub.oninput=()=>seek(scrub.valueAsNumber);
window.addEventListener('hashchange',()=>seek(bookmark()));
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  switch(e.code){
    case 'KeyV':if(!e.repeat)document.body.classList.toggle('film');break;
    case 'Space':if(!e.repeat)toggle();break;
    case 'ArrowLeft':case 'ArrowRight':
      seek(Math.floor(time)+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?HZ:1));break;
    case 'Tab':return;
    case 'Digit1':case 'Digit2':case 'Digit3':case 'Digit4':
      me=Math.min(Number(e.code.slice(5)),at(Math.floor(time)).crew.length)-1;paint(.5);break;
    default:return;
  }
  e.preventDefault();
});
const resizeObserver=new ResizeObserver(resize);
resizeObserver.observe(area);
window.addEventListener('pagehide',()=>{
  closed=true;
  helm.close();volume.close();resizeObserver.disconnect();stage.close();
},{once:true});
resize();
void document.fonts.ready.then(()=>{if(!closed)paint(0);});
requestAnimationFrame(frame);
