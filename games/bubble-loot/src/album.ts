import { diver, load, type World } from './voyage';
import { worth } from './resort';
import { priority, type Photo } from './moments';

export function front(w:World) {
  return w.album?.reduce<Photo|undefined>((best,p)=>!best||priority(p)>priority(best)?p:best,undefined);
}

/** Develop the exposure against its original district at the recorded time.
 * It is a read-only viewer. Never run another simulation step for an album. */
export function pose(w:World,p:Photo):World {
  const sales=w.sales.filter(s=>s.tick<p.tick);
  return {
    ...w,phase:'dive',tick:p.tick,elapsed:p.elapsed,leg:p.leg,route:p.route,open:p.open,inherited:p.inherited,
    gateId:p.leg*100+1,bank:sales.reduce((sum,s)=>sum+worth(s.kind),0),sales,cues:[],routeLog:w.routeLog.slice(0,p.leg),
    crew:p.divers.map(([x,y,vx,vy,dx,dy,face,cooldown,strokeX,strokeY,id,hand,since,cover],i)=>({
      ...diver({name:w.crew[i].name,bot:w.crew[i].bot},i,x,y),vx,vy,dx,dy,face,cooldown,strokeX,strokeY,since,
      hook:id?{id,hand}:null,substitute:!!cover,
    })),
    cargo:p.objects.map(([id,kind,x,y,vx,vy,a,spin,born,lastImpact,lastLift])=>({
      ...load({id,kind},x,y,born),vx,vy,a,w:spin,lastImpact,lastLift,
    })),
  };
}
