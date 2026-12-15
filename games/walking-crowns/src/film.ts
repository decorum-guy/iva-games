import { HZ, type Body, type Family, type House, type Point, type Span, type Street, type Tale,
  type Valley, type Wanderer, type World } from './model';
import { clamp, lerp } from './geometry';

/** One short, server-observed crossing, retained for the final panorama.
 * Public poses only. A house has the same ID through the passage, theft,
 * coronation and delivery. A replay has no controls, RNG or simulation. */
type Shoe=[id:number,family:Family,x:number,z:number,yaw:number];
type March=[safe:number,charge:number,score:number,vx:number,vz:number,row:Shoe[],bends:number[][]];
type HouseMark=[id:number,family:Family,x:number,z:number,boat:number];
type Still={tick:number;rows:March[];free:HouseMark[];changes:Tale[];districts:Valley['districts']};
type Moment=NonNullable<Span['story']>;
export type Episode={
  span:number;
  encounter:Moment;
  rank:number;
  round:number;
  until:number;
  frames:Still[];
  // A separate shot only when the same house was paid for after a detour.
  // Never interpolate across the missing seconds.
  arrival?:Still[];
};
const fixed=(n:number)=>Math.round(n*100);
const unpack=(n:number)=>n/100;
export type Sequence=Pick<Episode,'frames'|'round'|'until'|'arrival'>;
export function capture(w:Valley,since:number):Still {
  return {
    tick:w.tick,
    rows:w.streets.map(s=>[
      s.safeUntil,s.turnAt,s.score,fixed(s.velocity.x),fixed(s.velocity.z),
      s.row.map(h=>[h.id,h.family,fixed(h.x),fixed(h.z),fixed(h.yaw)]),
      s.bends.map(b=>b.flatMap(p=>[fixed(p.x),fixed(p.z)])),
    ]),
    free:w.free.map(h=>[h.id,h.family,fixed(h.x),fixed(h.z),h.boat??0]),
    changes:w.events.filter(e=>e.tick>since),
    districts:w.districts.map(d=>({...d,counts:[...d.counts]})),
  };
}

export function matchesCargo(m:Moment,king:House,sold:House[]) {
  const cargo=m.caught;
  return cargo ? sold.some(h=>h.id===cargo.id) : king.id===m.king.id;
}

export function merit(m:Moment) {
  // Editorial priority only. A real counter and a linked gate receipt
  // tell more of the street's story than a turn near an approaching rival.
  return (m.kind==='save'?18:m.kind==='steal'?25:0) + m.value + (m.paid?5:0) +
    (m.kind==='save'&&m.caught?34:0);
}
export function rememberAt(b:Span,story:Moment) {
  if(!b.story || merit(story)>merit(b.story))b.story=story;
}

const leadIn=42, follow=102;
const deliveryWindow = 8 * HZ;
export class Recorder {
  private ring:Still[]=[];
  private previous=0;
  private active?:Episode;
  private roll=-1;
  frame(w:World,relief?:(seat:number)=>boolean) {
    // Remember who was driving when the incident actually occurred. Current
    // presence after a reload or at the podium cannot answer that question.
    if(relief){
      for(let j=w.events.length-1;j>=0&&w.events[j].tick===w.tick;j--){
        const e=w.events[j];
        if(e.seat>=0&&relief(e.seat))e.relief=true;
        if((e.kind==='cut'||e.kind==='flip')&&e.opponent>=0&&relief(e.opponent))e.opponentRelief=true;
        if(e.kind==='deliver'&&e.span>=0&&e.relief){
          const author=w.bridges[e.span].authors.find(a=>a.seat===e.seat);
          if(author)author.relief=true;
        }
      }
    }
    // A longer detour can end at a gate after the short clip has ended.
    // Link the eventual receipt by the recorded encounter, never by seat alone.
    if(w.episode&&!w.episode.encounter.paidAt) {
      const current=w.bridges[w.episode.span].story;
      if(current?.paidAt&&current.tick===w.episode.encounter.tick){
        w.episode.encounter={...current};
        w.episode.rank=merit(current);
      }
    }
    if(w.phase==='result'||w.phase==='rest') {
      if(w.episode?.encounter.paidAt===w.tick)this.atGate(w,capture(w,this.previous));
      if(this.active && w.bridges[this.active.span].story?.paidAt===w.tick)
        this.active.frames.push(capture(w,this.previous));
      this.finish(w);
      this.ring.length=0;
      return;
    }
    if(w.phase!=='run'||w.tick<this.previous)return;
    if(!w.bridges.some(b=>b.started>=0))return;
    if(w.round!==this.roll) {
      this.previous=w.tick-1;
      this.ring=[];
      this.roll=w.round;
    }
    let choice:Span | undefined;
    for(const b of w.bridges) {
      const m=b.story;
      if(!m)continue;
      if(m.tick===w.tick) {
        if(relief?.(m.seat))m.relief=true;
        if(m.opponent>=0&&relief?.(m.opponent))m.opponentRelief=true;
      }else if(!m.caught||w.tick-m.tick>2*HZ||!w.events.some(e=>
        e.tick===w.tick&&e.kind==='cut'&&e.seat===m.seat&&e.house.id===m.caught?.id))continue;
      if(!choice||merit(m)>merit(choice.story!))choice=b;
    }
    // Record all transfers on the exact accepted tick. Between events the
    // film stores centimetre keyframes, not speculative client prediction.
    const changed=w.events.at(-1)?.tick===w.tick;
    if(w.tick%3&&!changed&&!choice)return;
    const frame=capture(w,this.previous);
    this.atGate(w,frame);
    this.previous=w.tick;
    this.ring.push(frame);
    while(this.ring[0].tick<w.tick-leadIn-2*HZ)this.ring.shift();
    const encounter=choice?.story;
    if(choice&&encounter&&merit(encounter)>Math.max(w.episode?.rank??-1,this.active?.rank??-1)){
      this.active={span:choice.index,encounter:{...encounter},rank:merit(encounter),
        round:w.round,until:w.until,frames:this.ring.filter(f=>f.tick>=encounter.tick-leadIn)};
    }else if(this.active) {
      this.active.frames.push(frame);
      if(w.tick-this.active.encounter.tick>=follow&&!this.followToGate(w,this.active))this.finish(w);
    }
  }
  private atGate(w:World,frame:Still) {
    // A gate event can arrive after the continuous shot is complete. Keep
    // the actual approach and one second of arrivals even over a restart.
    const film=w.episode, paid=film?.encounter.paidAt;
    if(!film||!paid||frame.tick<paid||frame.tick>paid+HZ+2||film.round!==w.round)return;
    const tail=film.arrival??film.frames;
    const last=tail[tail.length-1].tick;
    if(last>=frame.tick||last>=paid+HZ)return;
    let next:Episode;
    if(last<paid) {
      if(frame.tick!==paid||!frame.changes.some(e=>e.tick===paid&&e.kind==='deliver'&&
        e.seat===film.encounter.seat&&matchesCargo(film.encounter,e.king,e.sold)))return;
      const after=[...this.ring.filter(f=>f.tick>last),frame];
      next=after[0].tick-last<=3
        ? {...film,frames:film.frames.concat(after)}
        : {...film,arrival:after.filter(f=>f.tick>=paid-HZ)};
    }else if(film.arrival)next={...film,arrival:tail.concat(frame)};
    else next={...film,frames:tail.concat(frame)};
    if(pack(next))w.episode=next;
  }
  private followToGate(w:World, movie:Episode) {
    // At a far bridge the cut can precede the till by several seconds.
    // Follow this king and this house. Never wait for an unrelated sale.
    const action=movie.encounter;
    const story=w.bridges[movie.span].story;
    if(story?.tick!==action.tick||story.ended||!action.caught)return false;
    if(story.paidAt)return w.tick<story.paidAt+HZ;
    const row=w.streets[action.seat].row;
    return w.tick-action.tick<deliveryWindow && row.some(h=>h.id===action.caught!.id);
  }
  private finish(w:World){
    const movie=this.active;
    if(!movie)return;
    this.active=undefined;
    const info=w.bridges[movie.span].story;
    if(info?.tick===movie.encounter.tick)movie.encounter={...info};
    movie.rank=merit(movie.encounter);
    // A long wait or another theft keeps just the short crossing.
    if(!movie.encounter.paidAt){
      // If the player built a more valuable street on the return trip,
      // keep that turn before cutting ahead to the eventual receipt.
      const m=movie.encounter;
      let end=m.tick+follow;
      if(m.caught)for(const f of movie.frames) {
        if(f.tick>end-HZ&&f.changes.some(e=>e.kind==='flip'&&e.seat===m.seat&&e.value>e.before)&&
          f.rows[m.seat][5].some(h=>h[0]===m.caught!.id))end=f.tick+HZ;
      }
      const last=movie.frames.findIndex(f=>f.tick>=end);
      if(last>=0)movie.frames.length=last+1;
    }
    if(movie.frames.length>1&&pack(movie))w.episode=movie;
  }
}

// Keep the public recording well below the transport limit. Never thin a
// contact, the ends of either shot, or the defining moment of the story.
function pack(movie:Episode) {
  while(JSON.stringify(movie).length>145000) {
    let removed=0;
    const thin=(frames:Still[])=>{
      let j=0;
      const kept=frames.filter((f,i)=>i===0||i===frames.length-1||f.changes.length>0||
        f.tick===movie.encounter.tick||++j%2===0);
      removed+=frames.length-kept.length;
      return kept;
    };
    movie.frames=thin(movie.frames);
    if(movie.arrival)movie.arrival=thin(movie.arrival);
    if(!removed)return false;
  }
  return true;
}

function home([id,family,x,z,yaw]:Shoe):Body {
  return {id,family,x:unpack(x),z:unpack(z),yaw:unpack(yaw),travel:0};
}
function march([safeUntil,turnAt,score,vx,vz,parts,bends]:March):Street {
  return {
    row:parts.map(home),safeUntil,turnAt,score,velocity:{x:unpack(vx),z:unpack(vz)},
    wake:[],ready:false,returns:0,sets:0,taken:0,lost:0,night:0,roundStart:0,
    bends:bends.map(line=>{
      const points:Point[]=[];
      for(let j=0;j<line.length;j+=2)points.push({x:unpack(line[j]),z:unpack(line[j+1])});
      return points;
    }),
  };
}
function house([id,family,x,z,boat]:HouseMark):Wanderer {
  return {id,family,x:unpack(x),z:unpack(z),boat:boat||undefined};
}

const duration=(frames:Still[])=>frames[frames.length-1].tick-frames[0].tick;
export const gateFrame=(e:Sequence)=>e.arrival ? duration(e.frames)+1 : Infinity;
export const lastFrame=(e:Sequence)=>e.arrival ? gateFrame(e)+duration(e.arrival) : duration(e.frames);
export const runningTime=(e:Sequence)=>lastFrame(e)/HZ;

/** Interpolate position by house identity, not street index. No blended
 * flag, score or ownership. These all change on the original server tick. */
export function projectFilm(recap:Valley,e:Sequence,seconds:number) {
  const offset=seconds*HZ+1e-8;
  const start=offset>=gateFrame(e)?gateFrame(e):0;
  const frames=start&&e.arrival?e.arrival:e.frames;
  const max=frames.length-1;
  const at=clamp(frames[0].tick+offset-start,frames[0].tick,frames[max].tick);
  let i=0;
  while(i<max&&frames[i+1].tick<=at)i++;
  const first=frames[i],next=frames[Math.min(i+1,max)];
  const p=first===next?0:(at-first.tick)/(next.tick-first.tick);
  const ahead=new Map<number,Point>();
  for(const s of next.rows)for(const h of s[5])ahead.set(h[0],home(h));
  for(const h of next.free)ahead.set(h[0],house(h));
  const animate=(item:House&Point)=>{
    const goal=ahead.get(item.id);
    if(goal)Object.assign(item,lerp(item,goal,p));
  };
  const streets=first.rows.map(march),free=first.free.map(house);
  for(const s of streets)s.row.forEach(animate);
  free.forEach(animate);
  const events=frames.slice(0,i+1).flatMap(f=>f.changes);
  const bridges=recap.bridges.map(b=>b.started<=at?b:
    {...b,authors:[],opens:-1,started:-1,story:undefined,passages:[]});
  const w:Valley={layout:recap.layout,tick:Math.floor(at),phase:'run',until:e.until,round:e.round,
    streets,bridges,free,events,priority:0,serial:events.at(-1)?.serial??0,next:[],
    districts:first.districts,highlight:null};
  return {w,at};
}
