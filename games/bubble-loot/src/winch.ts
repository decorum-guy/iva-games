import { clamp, HZ } from './contact';
import { dimensions, MOUTH } from './resort';
import type { Sale } from './voyage';

export const WINCH_TIME=1.19;

/** Once the latch closes, the find can no longer hit a swimmer or be sold again.
 * The winch continues from its measured pose and linear/angular velocities.
 * Closed-form critical damping keeps this motion identical at any render rate. */
export function winch(sale:Sale,tick:number) {
  const [hx,hy]=dimensions(sale.kind);
  const t=Math.max(0,(tick-sale.tick)/HZ);
  const spring=(p:number,v:number,rest:number,damping:number)=>{
    const gap=p-rest;
    return rest+(gap+(v+gap*damping)*t)*Math.exp(-damping*t);
  };
  const a=spring(sale.a,sale.spin,sale.a,8.1);
  const sin=Math.abs(Math.sin(a)), cos=Math.abs(Math.cos(a));
  const half=sale.kind==='cheese'||sale.kind==='buoy'?hy:hx*sin+hy*cos;
  const x=spring(sale.x,sale.vx,sale.net,10.6);
  const lift=spring(sale.y,Math.max(0,sale.vy),MOUTH+half+.69,9.76);
  // Only fold the load into the deck once even its low corner clears the lip.
  const u=lift-half<MOUTH+.34 ? 0 : clamp((t-.48)/(WINCH_TIME-.48),0,1);
  const fold=u*u*(3-2*u);
  // Stay inside the rear panel as the deck takes over the model.
  const scale=1-fold*.999;
  return {x,y:lift+.75*fold,z:-.32*fold,a,scale,height:half*scale,width:(hx*cos+hy*sin)*scale};
}
