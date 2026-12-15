import { capture, projectFilm, runningTime, type Sequence } from './film';
import { HZ, type Point, type Span, type Tale, type Valley } from './model';
import { gatePoint } from './valley';

type Shot = Sequence & { event:Tale; end:number };
const founded = (e:Tale) => e.kind==='deliver' && e.span>=0;
const lead=HZ;
const length=4*HZ;

/** Short client-only views of real public play. The principal crossing
 * lives on the server. A new tab can always show that crossing, but never
 * invents the founding delivery when the approach was not observed. */
export class Album {
  private ring:Sequence['frames']=[];
  private openings=new Map<number,Shot>();
  private highlight?:Shot;
  private active:Shot[]=[];
  private sampled=-1;
  private seen=-1;
  private serial=-1;
  private round=-1;

  frame(w:Valley) {
    if(w.phase!=='run'||w.tick===this.seen)return;
    const rewind=w.tick<this.seen;
    if(rewind)this.openings.clear();
    if(w.round!==this.round||rewind||w.tick-this.seen>HZ/2){
      this.active=[];
      this.ring=[];
      this.sampled=w.tick-1;
      if(this.round!==w.round||rewind)this.highlight=undefined;
      this.round=w.round;
      this.serial=-1;
    }
    this.seen=w.tick;
    if(w.serial===this.serial&&w.tick-this.sampled<3)return;
    const frame=capture(w,this.sampled);
    this.serial=w.serial;
    this.sampled=w.tick;
    this.ring.push(frame);
    while(this.ring[0].tick<w.tick-lead-3)this.ring.shift();
    this.active=this.active.filter(clip=>{
      clip.frames.push(frame);
      return w.tick<clip.end;
    });
    for(const event of frame.changes){
      const best=event.serial===w.highlight?.serial;
      const founding=founded(event);
      if(!best&&!founding)continue;
      if(event.tick-this.ring[0].tick<HZ*.22)continue;
      const clip:Shot={round:w.round,until:w.until,event,end:event.tick+length,
        frames:this.ring.slice()};
      if(best)this.highlight=clip;
      if(event.kind==='deliver'&&founding&&!this.openings.has(event.span))this.openings.set(event.span,clip);
      this.active.push(clip);
    }
  }

  show(w:Valley, seconds:number, span?:Span) {
    const clip=w.phase==='rest'?this.highlight:span&&this.openings.get(span.index);
    if(!clip||clip.frames.length<2||seconds>=runningTime(clip)||
      clip.frames[clip.frames.length-1].tick<clip.event.tick+HZ*.5)return;
    if(w.phase==='rest'&&clip.event.serial!==w.highlight?.serial)return;
    if(w.phase==='result'&&span?.started!==clip.event.tick)return;
    const event=clip.event;
    const {w:moment,at}=projectFilm(w,clip,seconds);
    const age=at-event.tick;
    let centre:Point;
    if(event.kind==='deliver'){
      centre=gatePoint(event.gate,-9.6);
      if(event.span>=0&&age>=.79*HZ)centre=w.bridges[event.span];
    }else if(event.kind==='cut')centre=event.at;
    else if(event.kind==='flip')centre=event.to;
    else return;
    return {moment,seat:event.seat,at,centre};
  }
}
