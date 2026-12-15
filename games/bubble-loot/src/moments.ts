import type { Kind, Route } from './resort';
import type { Cargo, World } from './voyage';

type Swimmer = [x:number, y:number, vx:number, vy:number, dx:number, dy:number,
  face:number, cooldown:number, strokeX:number, strokeY:number, id:number, hand:number, since:number, cover:number];
type ObjectPose = [id:number, kind:Kind, x:number, y:number, vx:number, vy:number, a:number, spin:number,
  born:number, lastImpact:number, lastLift:number];
export type Occasion = 'lift'|'pair'|'steer'|'rescue';
export type Photo = {
  tick:number; elapsed:number; leg:number; route:Route; inherited:boolean; open:boolean;
  event:Occasion; hero:number; mate:number; divers:Swimmer[]; objects:ObjectPose[];
};

const round = (x:number)=>Math.round(x*1e4)/1e4;
const rank: Record<Occasion,number>={lift:1,pair:2,steer:3,rescue:4};
export const priority = (p:Photo)=>rank[p.event];

/** Store one exposure with a moving item. No rendering, account records, stock,
 * controls or network identifiers are part of the photograph. Only objects
 * subsequently latched by the net can contribute a picture to the ship's log. */
export function expose(w:World,b:Cargo) {
  if(w.lesson||b.lastLift<0)return;
  const previous=b.photo;
  let event:Occasion, hero=-1, mate=-1;
  if(b.rescued>=0){
    if(previous?.event==='rescue')return;
    event='rescue';hero=b.rescued;
  }else if(b.steered>=0){
    if(previous?.event==='steer'&&previous.hero===b.steered&&
      !!previous.divers[b.steered][13]===!!b.steerSub)return;
    event='steer';hero=b.steered;
  }else{
    if(previous?.event==='pair'||b.vy<.18||!b.lifted)return;
    for(const d of w.crew)if(d.hook?.id===b.id&&w.tick-d.since>=30){
      if(hero<0)hero=d.seat;
      else mate=d.seat;
    }
    if(hero<0||mate<0&&previous)return;
    event=mate>=0?'pair':'lift';
  }
  b.photo={
    event,hero,mate,leg:w.leg,route:w.route,open:w.open,inherited:w.inherited,tick:w.tick,elapsed:w.elapsed,
    divers:w.crew.map(d=>[round(d.x),round(d.y),round(d.vx),round(d.vy),round(d.dx),round(d.dy),
      d.face,d.cooldown,round(d.strokeX),round(d.strokeY),d.hook?.id??0,d.hook?.hand??0,d.since,Number(d.substitute)]),
    objects:[b,...w.cargo.filter(v=>v!==b)].map(v=>[v.id,v.kind,round(v.x),round(v.y),round(v.vx),round(v.vy),
      round(v.a),round(v.w),v.born,v.lastImpact,v.lastLift]),
  };
}

export function printPhoto(w:World,b:Cargo) {
  const shot=b.photo;
  if(!shot)return;
  const album=w.album??=[];
  const old=album.at(-1);
  if(!old||old.leg!==w.leg)album.push(shot);
  else if(priority(shot)>priority(old))album[album.length-1]=shot;
}

/** Make a detached copy at result time, never in the 15 Hz diving stream. */
export function develop(p:Photo):Photo {
  return {event:p.event,hero:p.hero,mate:p.mate,leg:p.leg,tick:p.tick,elapsed:p.elapsed,route:p.route,
    inherited:p.inherited,open:p.open,divers:p.divers.map(d=>[...d]),objects:p.objects.map(b=>[...b])};
}

export function validPhoto(p:Photo,w:World,kinds:Kind[]) {
  const n=w.crew.length;
  return !!p&&Number.isInteger(p.leg)&&p.leg>=0&&p.leg<=w.leg&&Number.isInteger(p.tick)&&p.tick>=0&&p.tick<=w.tick&&
    Number.isInteger(p.elapsed)&&p.elapsed>=0&&p.elapsed<=p.tick&&Math.abs(p.route)===1&&
    Object.hasOwn(rank,p.event)&&Number.isInteger(p.hero)&&p.hero>=0&&p.hero<n&&
    Number.isInteger(p.mate)&&p.mate>=-1&&p.mate<n&&p.divers.length===n&&p.divers.every(d=>d.length===14&&d.every(Number.isFinite))&&
    p.objects.length>0&&p.objects.length<=8&&p.objects.every(b=>b.length===11&&kinds.includes(b[1])&&
      b.every((v,i)=>i===1||Number.isFinite(v)));
}
