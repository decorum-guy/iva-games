import { drive, mind, type Mind } from './bot';
import { length } from './geometry';
import { HZ, stop, type Control, type Valley } from './model';

export type Level='easy'|'normal'|'hard';
export type Pilot = { brain: Mind; level: Level; next: number; steer: Control; think: number; round:number };

export function pilot(i:number,level:Level):Pilot {
  return {brain:mind(i,level==='easy'?'forecast':'court'),level,next:0,steer:stop,think:0,round:0};
}

/** All difficulty levels have the same maximum speed, collision and score.
 * Easier drivers look again less often, hesitate at a new choice and do
 * not predict a chase. None can inspect the next hidden draw. */
export function autopilot(w:Valley,i:number,p:Pilot):Control {
  if(w.phase!=='run')return w.phase==='rest'?{...stop,ready:true}:stop;
  if(p.round!==w.round){
    Object.assign(p,pilot(i,p.level));p.round=w.round;
  }
  if(p.level==='hard')return drive(w,i,p.brain);
  if(w.tick<p.think)return stop;
  const wobbly=p.level==='easy';
  if(w.tick<p.next && length(w.streets[i].velocity)>.02)return p.steer;
  const old=p.brain.changes;
  const input=drive(w,i,p.brain);
  const x = Math.round(input.x * 2) / 2, z = Math.round(input.z * 2) / 2;
  p.steer=wobbly ? {x,z} : {x:input.x,z:input.z};
  p.next=w.tick+(wobbly?10:4);
  if(p.brain.changes!==old) {
    p.think=w.tick+Math.round(HZ*(wobbly ? .42:.134));
    p.next=p.think;
    return input.flip?{...stop,flip:true}:stop;
  }
  return input.flip?{...p.steer,flip:true}:p.steer;
}
