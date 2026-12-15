import { clamp, dist2, length, lerp } from './geometry';
import { HZ, type Body, type Control, type Point, type Valley } from './model';
import { move, turn } from './procession';
import { network, sight } from './valley';

/** A short visual look-ahead using the same slide and path integration.
 * The copy has no market or score logic. The HUD, audio, receipts, and
 * save file always read the last authoritative frame. */
export class Pose {
  private last=new Map<number,Point>();
  private serial=-1;
  private tick=-1;
  private round=-1;
  private flight?:{ from:Body; to:number; age:number };

  reset() {
    this.last.clear();
    this.flight=undefined;
    this.tick=this.serial=this.round=-1;
  }
  // A local arc has one launch and one landing. Take its start from the
  // last painted roof. New snapshots can correct the destination, but
  // may not restart the arc or put the crown back on the old king.
  private transfer(frame:Valley,me:number,at:number,dt:number,predicted:boolean) {
    if(!this.flight&&!predicted)return;
    for(let i=frame.events.length-1;i>=0;i--){
      const e=frame.events[i];
      if(e.kind!=='flip'||e.seat!==me)continue;
      if(predicted&&(!this.flight||this.flight.to!==e.to.id)){
        this.flight={from:{...e.from,...this.last.get(e.from.id)},to:e.to.id,age:0};
      }else if(this.flight&&this.flight.to===e.to.id&&this.flight.from.id===e.from.id){
        this.flight.age=Math.min(HZ,this.flight.age+dt*HZ);
      }else break;
      // Replace only in the render copy. The recording and HUD still
      // receive the unmodified event and the real charge deadline.
      frame.events[i]={...e,from:this.flight.from,tick:at-this.flight.age};
      if(!predicted&&at-e.tick>HZ*.6&&this.flight.age>HZ*.6)this.flight=undefined;
      return;
    }
    this.flight=undefined;
  }
  show(w:Valley, me:number, control:Control, age:number, online:boolean, dt:number) {
    if(w.phase!=='run'){this.reset();return w;}
    if(w.tick<this.tick || w.tick>this.tick+HZ/2 || w.serial<this.serial || w.round!==this.round)this.reset();
    this.serial=w.serial;
    this.tick=w.tick;
    this.round=w.round;
    const frame:Valley={...w,streets:structuredClone(w.streets),events:w.events.slice()};
    const boxes=network(w).boxes;
    const advance=clamp(age+(online ? .84 : 0),0,online?4:1);
    const steps=Math.max(1,Math.ceil(advance));
    const fraction=advance-steps+1;
    const seen=new Map<number,Point>();
    const smooth=1-Math.exp(-dt*39);
    for(let i=0;i<frame.streets.length;i++) {
      const row=frame.streets[i];
      const input=i===me ? control : length(row.velocity)>.01 ? row.velocity : {x:0,z:0};
      frame.tick=w.tick+1;
      if(online&&i===me){
        const predicted=!!control.flip&&turn(frame,i);
        this.transfer(frame,me,w.tick+age,dt,predicted);
        frame.serial=w.serial;
      }
      let before:Body[]=row.row;
      for(let j=0;j<steps;j++){
        if(j===steps-1)before=row.row.map(h=>({...h}));
        move(frame,row,input);
      }
      row.row.forEach((h,j)=>{
        const was=before[j];
        const p=lerp(was,h,fraction);
        h.travel=was.travel+(h.travel-was.travel)*fraction;
        const old=this.last.get(h.id);
        const blend=online&&old&&dist2(old,p)<1.9&&sight(boxes,old,p);
        const end=blend?lerp(old,p,smooth):p;
        h.x=end.x;
        h.z=end.z;
        seen.set(h.id,end);
      });
    }
    this.last=seen;
    frame.tick=w.tick;
    return frame;
  }
}
