import { develop, type Photo } from './moments';
import { load, type Diver, type Order, type Sale, type World } from './voyage';
import type { Kind } from './resort';
import { HZ } from './contact';

export const GAME = 'bubble-loot', WIRE = 'bubble-loot-live@1';
export const RULES = 'bubble-loot@1', CONTENT = 'bubble-loot-content@1';

export type Edge = Order & { no: number };
/** Latest axes may supersede each other at the portal. Discrete presses are
 * resent (in order) up to the authoritative, consumed gesture number. */
export type Controls = {
  x: number; y: number; leg: number; phase: World['phase']; tick: number;
  paid: number; rest: boolean; edges: Edge[];
};
export type Rematch = 'same' | 'new';
type PublicCargo = [id:number, kind:Kind, x:number, y:number, vx:number, vy:number, a:number, spin:number,
  born:number, still:number, impact:number, lastLift:number];
type PublicSale = [id:number, kind:Kind, x:number, y:number, vx:number, vy:number, a:number, spin:number,
  tick:number, leg:number, by:number, team:number, rescued:number, steered:number, net:number, started:number, sub:number];
type Visible = Pick<World, 'tick'|'leg'|'phase'|'seed'|'bank'|'goal'|'gold'|'route'|'open'|'inherited'|'elapsed'|
  'locked'|'remaining'|'serial'|'cues'|'crew'|'routeLog'|'gateId'>;
export type DiveView = Visible & {
  me: number; ack: number; after: number; cargo: PublicCargo[]; sales: PublicSale[];
  votes?: (Rematch|null)[]; album?:Photo[];
};
const round = (n: number) => Math.round(n * 10000) / 10000;

function publicDiver(d: Diver): Diver {
  return {
    name:d.name, bot:d.bot, seat:d.seat, substitute:d.substitute,
    x:round(d.x), y:round(d.y), vx:round(d.vx), vy:round(d.vy),
    dx:round(d.dx), dy:round(d.dy), face:d.face, cooldown:d.cooldown,
    strokeX:round(d.strokeX), strokeY:round(d.strokeY), strokeHit:d.strokeHit,
    hook:d.hook && {id:d.hook.id,hand:d.hook.hand}, since:d.since, recall:d.recall,
    ping:d.ping && {id:d.ping.id,hand:d.ping.hand,x:round(d.ping.x),y:round(d.ping.y),tick:d.ping.tick},
    vote:d.vote,
  };
}

function packSale(s: Sale):PublicSale {
  return [s.id,s.kind,round(s.x),round(s.y),round(s.vx),round(s.vy),round(s.a),round(s.spin),
    s.tick,s.leg,s.by,s.team,s.rescued,s.steered,s.net,s.started,s.sub??0];
}
function unpackSale([id,kind,x,y,vx,vy,a,spin,tick,leg,by,team,rescued,steered,net,started,sub]: PublicSale):Sale {
  return {id,kind,x,y,vx,vy,a,spin,tick,leg,by,team,rescued,steered,net,started,...(sub?{sub}:{})};
}

/** Whitelist the shared water. Slot indices are local to this voyage. No account
 * identifiers, inventory, bot intentions or connection data belong in the view. */
export function project(w: World, me: number, ack=0, paid=0, votes?: (Rematch|null)[]):DiveView {
  const after = paid<=w.sales.length ? paid : 0;
  return {
    me, ack, after, tick:w.tick, leg:w.leg, phase:w.phase, seed:w.seed,
    bank:w.bank, goal:w.goal, gold:w.gold, route:w.route, open:w.open, inherited:w.inherited,
    elapsed:w.elapsed, locked:w.locked, remaining:w.remaining, serial:w.serial, gateId:w.gateId,
    crew:w.crew.map(publicDiver),
    cargo:w.cargo.map(b=>[b.id,b.kind,round(b.x),round(b.y),round(b.vx),round(b.vy),
      round(b.a),round(b.w),b.born,b.still,b.lastImpact,b.lastLift]),
    sales:w.sales.slice(after).map(packSale),
    cues:w.cues.filter(c=>w.tick-c.tick<3*HZ).map(c=>({
      ...(c.cover?{cover:true}:{}),type:c.type,tick:c.tick,serial:c.serial,x:round(c.x),y:round(c.y),seat:c.seat,cargo:c.cargo,size:round(c.size),
    })),
    routeLog:w.routeLog.map(r=>({...r})),
    ...(w.phase==='result'&&w.album ? {album:w.album.map(develop)} : {}),
    ...(w.phase==='result'&&votes ? {votes:[...votes]} : {}),
  };
}

/** The next packet fills any missing receipts. Never display a new balance with
 * a gap in its journal. Partially acknowledged prefixes can safely overlap. */
export function unpack(view: DiveView, prior: Sale[]=[]): World|undefined {
  const {after,cargo,sales}=view;
  if(after>prior.length)return;
  return {
    tick:view.tick,leg:view.leg,phase:view.phase,seed:view.seed,bank:view.bank,goal:view.goal,gold:view.gold,
    route:view.route,open:view.open,inherited:view.inherited,elapsed:view.elapsed,locked:view.locked,
    remaining:view.remaining,serial:view.serial,cues:view.cues,crew:view.crew,routeLog:view.routeLog,gateId:view.gateId,
    album:view.album,lesson:false,training:0,
    sales:after===prior.length && sales.length===0 ? prior : prior.slice(0,after).concat(sales.map(unpackSale)),
    cargo:cargo.map(([id,kind,x,y,vx,vy,a,w,born,still,lastImpact,lastLift])=>({
      ...load({id,kind},x,y,born),vx,vy,a,w,still,lastImpact,lastLift,
    })),
  };
}
