import { clamp, HZ, lerp, type Point } from './contact';
import { COOLDOWN, MOUTH, scene, type Scene } from './resort';
import { separate, swim } from './swimmer';
import type { Cargo, Diver, World } from './voyage';
import type { Edge } from './wire';

function advance(
  p:{x:number;y:number;vx:number;vy:number},
  old:typeof p|undefined, lag:number, dt:number,
) {
  const x=p.x+p.vx*lag, y=p.y+p.vy*lag;
  if(!old||Math.abs(old.x-x)+Math.abs(old.y-y)>1.65||dt>.17)return {...p,x,y};
  const f=1-Math.exp(-dt*23);
  return {...p,x:lerp(old.x+p.vx*dt,x,f),y:lerp(old.y+p.vy*dt,y,f)};
}
function drift(b:Cargo,old:Cargo|undefined,lag:number,dt:number) {
  if(!old||old.born!==b.born||old.kind!==b.kind)return b;
  const p=advance(b,old,lag,dt);
  const a=lerp(old.a+b.w*dt,b.a+b.w*lag,1-Math.exp(-dt*22));
  // Do not show a sale or a disappeared item until the server actually caught it.
  return {...b,x:p.x,y:Math.min(p.y,MOUTH-.001),a:Math.abs(a-b.a)>.42?b.a:a};
}

function direct(w:World,s:Scene,d:Diver,axis:Point,stroke:boolean) {
  d.dx=axis.x;d.dy=axis.y;
  if(Math.abs(d.dx)>.08)d.face=Math.sign(d.dx);
  if(w.phase==='vote'){
    d.vx+=(axis.x*3.4-d.vx)*.14; d.vy+=(axis.y*3.4-d.vy)*.14;
    d.x=clamp(d.x+d.vx/HZ,-3.9,3.9);
    d.y=clamp(d.y+d.vy/HZ,2.2,6.7);
    return;
  }
  d.cooldown=Math.max(0,d.cooldown-1);
  if(stroke&&!d.cooldown){
    const len=Math.hypot(axis.x,axis.y);
    d.strokeX=len>.08?axis.x/len:d.face;
    d.strokeY=len>.08?axis.y/len:0;
    d.cooldown=COOLDOWN;
    d.vx+=d.strokeX*5.2;d.vy+=d.strokeY*5.2;
  }
  swim(w,s,d,false);
}

/** Fixed substeps on exactly one local suit. Its speculative contact cannot
 * move a load, spend a fish, award a coin or make a sound on another client. */
export class Smoothing {
  private last?:World;
  private part=0;
  private burst=0;
  reset() {this.last=undefined;this.part=0;this.burst=0;}
  sample(w:World,me:number,seconds:number,age:number,roundTrip:number,axis:Point,pending:Edge[]):World {
    if(w.phase==='result')return w;
    const dt=clamp(seconds,0,.2), lag=clamp(age+roundTrip*.45,0,.115);
    const prev=this.last;
    const stable=prev&&prev.phase===w.phase&&prev.leg===w.leg&&prev.seed===w.seed&&age<.48&&dt<.17;
    // A snapshot can arrive one or two render ticks ahead of schedule.
    // Hold the presentation clock there until the forecast catches up. The
    // authoritative events and the already accepted actions never rewind.
    const ahead=Math.min(6,Math.max(lag*HZ,(prev?.tick??0)-w.tick));
    const view:World={...w,tick:w.tick+ahead,elapsed:w.elapsed+ahead,
      cargo:w.cargo.map(b=>drift(b,stable?prev.cargo.find(c=>c.id===b.id):undefined,lag,dt)),
      crew:w.crew.map((p,i)=>{
        const q=advance(p,stable?prev.crew[i]:undefined,lag,dt);
        return {...p,x:q.x,y:q.y};
      }),
    };
    const source=w.crew[me], old=stable?prev.crew[me]:undefined;
    if(old&&!source.substitute&&!old.substitute) {
      const s=scene(view);
      const local={...source,x:old.x,y:old.y,vx:old.vx,vy:old.vy};
      this.part+=dt*HZ;
      const n=Math.floor(this.part);
      this.part-=n;
      const stroke=pending.find(e=>e.stroke&&e.no>this.burst);
      if(n&&stroke)this.burst=stroke.no;
      if(pending.some(e=>e.stroke&&e.no<=this.burst))local.cooldown=old.cooldown;
      for(let j=0;j<n;j++)
        direct(view,s,local,j===0&&stroke?stroke:axis,!!stroke&&j===0);
      // Reconcile against a short lookahead from the latest acknowledgement.
      const prediction={...source};
      const h=clamp(Math.round((age+roundTrip)*HZ),0,11);
      for(let i=0;i<h;i++)direct(view,s,prediction,axis,Boolean(i===0&&pending.some(e=>e.stroke)));
      const gap=Math.hypot(prediction.x-local.x,prediction.y-local.y);
      const f=gap>1.55?1:1-Math.exp(-dt*(gap>.53?21:8.5));
      local.x=lerp(local.x,prediction.x,f);local.y=lerp(local.y,prediction.y,f);
      local.vx=lerp(local.vx,prediction.vx,f);local.vy=lerp(local.vy,prediction.vy,f);
      if(w.phase==='dive')separate(local,s);
      view.crew[me]=local;
    }else{
      this.part=0;
    }
    this.last=view;
    return view;
  }
}
