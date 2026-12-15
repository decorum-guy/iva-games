import { validPhoto } from './moments';
import type { Voyage, World } from './voyage';
import { DURATION, LARGE, SMALL, worth, type Kind } from './resort';
import { HZ } from './contact';
import type { Lang } from './words';

const PREFIX='iva.bubble-loot.1.';
const kinds:Kind[]=[...LARGE,...SMALL,'cheese'];
const trip=PREFIX+'voyage';
const maxBytes=315_000;

export function decode(value:string|null):Voyage|undefined {
  try {
    if(!value||value.length>maxBytes)return;
    const {version,w}=JSON.parse(value) as {version:number;w:Voyage};
    if(version!==1||!w||w.lesson!==false||!['dive','vote'].includes(w.phase)||!Number.isInteger(w.leg)||
      w.leg<0||w.leg>5||(w.leg===5&&w.phase==='vote')||!Number.isSafeInteger(w.seed)||
      !Number.isSafeInteger(w.tick)||w.tick<0||w.tick>35*60*HZ||!Number.isInteger(w.elapsed)||
      w.elapsed<0||w.elapsed>=HZ*(w.phase==='vote'?30:DURATION[w.leg])||Math.abs(w.route)!==1)return;
    const n=w.crew.length;
    if(n<2||n>4||w.goal!==84*n||w.gold!==94*n||w.brain.length!==n||
      w.cargo.length>8||w.stock.length>8*n||w.sales.length>n*48||w.routeLog.length!==w.leg+Number(w.phase==='vote')||
      w.remaining!==w.cargo.length+w.stock.length||w.cues.length>24)return;
    const finite=(...numbers:number[])=>numbers.every(Number.isFinite);
    if(!finite(w.bank,w.serial,w.gateId,w.nextGoods,w.nextHeavy,w.locked))return;
    if(w.routeLog.some(r=>!r||Math.abs(r.route)!==1||typeof r.open!=='boolean'||
      !finite(r.start,r.end,r.bank)||r.start<0||r.end<r.start||r.end>w.tick||r.bank<0||r.bank>w.bank))return;
    if(w.crew.some((d,i)=>d.seat!==i||d.bot!==(i!==0)||typeof d.name!=='string'||
      !finite(d.x,d.y,d.vx,d.vy,d.dx,d.dy,d.face,d.strokeX,d.strokeY,d.since,d.cooldown,d.recall)||
      d.hook&&(!w.cargo.some(b=>b.id===d.hook!.id)||![0,1].includes(d.hook.hand))))return;
    if(w.cargo.some(b=>!finite(b.x,b.y,b.a,b.w,b.vx,b.vy,b.hx,b.hy,b.home.x,b.home.y,b.rest.x,b.rest.y,b.inv,b.born)||
      b.work.length!==4||b.effort.length!==4))return;
    if(w.cargo.some(b=>b.photo&&(!validPhoto(b.photo,w,kinds)||b.photo.objects[0][0]!==b.id)))return;
    if(w.album&&(w.album.length>6||w.album.some(p=>!validPhoto(p,w,kinds)||
      !w.sales.some(s=>s.id===p.objects[0][0]&&s.leg===p.leg))))return;
    if(w.brain.some(b=>!finite(b.plan,b.reply,b.lastAction,b.until,b.stuck,b.seen.x,b.seen.y)))return;
    const all=[...w.stock,...w.cargo,...w.sales];
    if(all.some(b=>!kinds.includes(b.kind)||!Number.isInteger(b.id))||new Set(all.map(b=>b.id)).size!==all.length)return;
    if(w.bank!==w.sales.reduce((sum,s)=>sum+worth(s.kind),0)||w.sales.some(s=>!finite(s.tick,s.x,s.y,s.net,s.a,s.spin)))return;
    return w;
  }catch{return;}
}
export function encode(w:Voyage) {
  if(w.lesson||w.phase==='result')throw Error('Only ongoing local voyages have a save slot');
  return JSON.stringify({version:1,w});
}

function get(key:string) {
  try{return localStorage.getItem(key);}catch{return null;}
}
function set(key:string,value:string|null){
  try{
    if(value===null)localStorage.removeItem(key);
    else localStorage.setItem(key,value);
    return true;
  }catch{return false;}
}

/** One practice voyage for this browser. The lesson and the shared room never
 * enter that slot. An older tab cannot overwrite a more recent continue. */
export class Logbook {
  private known=get(trip);
  private last=-1;
  private n=0;
  private phase='';
  state:'ok'|'full'|'changed'|'damaged'='ok';
  get saved(){return decode(this.known);}
  get outdated(){return get(trip)!==this.known;}
  constructor(){
    if(this.known&&!this.saved)this.state='damaged';
  }
  refresh() {
    this.known=get(trip);
    this.state=this.known&&!this.saved?'damaged':'ok';
    this.last=-1;
  }
  remember(w:Voyage,force=false) {
    if(w.lesson||this.state==='changed')return;
    if(!force&&this.last<=w.tick&&w.tick-this.last<HZ*3&&this.n===w.sales.length&&this.phase===w.phase)return;
    this.last=w.tick;this.n=w.sales.length;this.phase=w.phase;
    if(this.outdated){this.state='changed';return;}
    const value=w.phase==='result'?null:encode(w);
    if(!set(trip,value)){this.state='full';return;}
    this.known=value;
    this.state='ok';
  }
}

export function record(w:World) {
  const best=Number(get(PREFIX+'best.'+w.crew.length));
  const high=Number.isSafeInteger(best)&&best>=0&&best<=w.crew.length*156?best:0;
  if(!w.lesson&&w.phase==='result'&&w.bank>high) {
    set(PREFIX+'best.'+w.crew.length,String(w.bank));
    return w.bank;
  }
  return high;
}
export function preferences(lang:Lang) {
  const saved=get(PREFIX+'lang');
  return {muted:get(PREFIX+'mute')==='on',lang:saved==='ru'||saved==='en'?saved:lang};
}
export function language(lang:Lang){set(PREFIX+'lang',lang);}
export function silence(muted:boolean){set(PREFIX+'mute',muted?'on':'off');}

export function practiceCrew(count:number,lang:Lang){
  const ru=lang==='ru';
  return Array.from({length:count},(_,i)=>({
    name: i===0 ? (ru?'Ты':'You') : (ru?'Бот ':'Bot ')+
      (ru?['','Кнопка','Стёпа','Молли']:['','Pip','Finn','Molly'])[i],
    bot:i>0,
  }));
}
