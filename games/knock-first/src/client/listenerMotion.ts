/** Presentation-only continuation of an observed attack. A disappearing personal
 * view immediately drops it; no enemy position or future outcome is retained. */
export interface ListenerAttackMotion { remaining:number; wasLunging:boolean }
export function advanceListenerAttack(previous:ListenerAttackMotion,visible:boolean,lunging:boolean,delta:number):ListenerAttackMotion {
  if(!visible)return {remaining:0,wasLunging:false};
  return {remaining:lunging && !previous.wasLunging ? .85 : Math.max(0,previous.remaining-delta),wasLunging:lunging};
}
