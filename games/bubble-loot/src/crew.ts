import { HZ, length, span } from './contact';
import { big, closestNet, dice, MOUTH, scene, type Scene } from './resort';
import {
  cargoOf, cleat, emit, holder, still, type Brain, type Cargo, type Diver, type Order, type Target, type Voyage,
  type World,
} from './voyage';
import { approach, guide, preferWing, seek } from './pilot';
import { normalize, reachable, target } from './swimmer';
import { step } from './dive';

export type Policy = 'crew' | 'light' | 'gold' | 'bullion' | 'apart' | 'nearest' | 'pump' | 'wait' | 'random' | 'blind' | 'relay';
export const automated = (d: Diver) => d.bot || d.substitute;

// A called grip has one helper. Keep that assignment for the five-second
// signal, even as the swimmers cross. A busy crew member can finish a lift
// while an idle one starts towards the indicated end.
function assign(w:Voyage) {
  const claimed=new Set<number>();
  const callers=w.crew.filter(p=>!automated(p)&&p.ping&&p.ping.tick+5*HZ>w.tick)
    .sort((a,b)=>a.ping!.tick-b.ping!.tick||a.seat-b.seat);
  for(const person of callers){
    const ping=person.ping!;
    if(ping.helper!==undefined&&w.crew[ping.helper]&&automated(w.crew[ping.helper])) {
      claimed.add(ping.helper);
      continue;
    }
    const b=cargoOf(w,ping.id), point=b?cleat(b,ping.hand):ping;
    let helper=-1,cost=Infinity;
    for(const d of w.crew)if(automated(d)&&!claimed.has(d.seat)) {
      const job=d.hook;
      const penalty=job?(job.id===b?.id?job.hand===ping.hand?-70:25:40):0;
      const plan=w.brain[d.seat].goal;
      const onCourse=plan?.id===ping.id&&plan.hand===ping.hand?4:0;
      const k=length(d,point)+penalty-onCourse;
      if(k<cost){cost=k;helper=d.seat;}
    }
    ping.helper=helper;
    if(helper>=0)claimed.add(helper);
  }
  for(const d of w.crew){
    const brain=w.brain[d.seat];
    if(!automated(d)||d.hook||!brain.goal)continue;
    if(callers.some(p=>p.ping!.helper!==d.seat&&p.ping!.id===brain.goal!.id))
      brain.goal=null;
  }
}
function signal(w: World, d: Diver) {
  return w.crew.find(p=>p.seat!==d.seat&&!automated(p)&&p.ping?.helper===d.seat&&p.ping.tick+5*HZ>w.tick);
}

/** Someone beside a grip has time to choose it. In particular, standing at
 * the starting lamp or at one end of the gate must not count as a request
 * for two bots to finish the job. A named gesture always overrides courtesy. */
function leaveSpace(w:World,b:Cargo,hand:number) {
  const grip=cleat(b,hand);
  for(const d of w.crew) {
    if(automated(d)||d.hook)continue;
    const dist=length(d,grip);
    const approaching=(grip.x-d.x)*d.dx+(grip.y-d.y)*d.dy>.09;
    if(dist>(approaching?2.45:1.75)||(!approaching&&w.elapsed>6*HZ&&dist>1.2))continue;
    if(!big(b.kind)||dist<=length(d,cleat(b,1-hand)))return true;
  }
  return false;
}

function task(w: World, s: Scene, d: Diver, brains: Brain[], policy: Policy, suggested?: Target|null): Target | null {
  let best: Target | null = null, price = Infinity;
  const brain = brains[d.seat];
  const freeBots = w.crew.filter(p => automated(p) && !p.hook && p.seat !== d.seat);
  const partner = w.crew.some(p => !automated(p));
  for (const b of w.cargo) {
    const heavy = big(b.kind);
    const held = w.crew.filter(p => p.hook?.id === b.id);
    const requested = b.id === suggested?.id;
    const called=w.crew.some(p=>!automated(p)&&p.ping?.id===b.id&&p.ping.helper!==d.seat&&p.ping.tick+HZ*5>w.tick);
    if(called&&!requested)continue;
    const other = w.crew.filter(p => p.seat !== d.seat && automated(p) && !p.hook &&
      brains[p.seat].goal?.id === b.id && brains[p.seat].until > w.tick);
    if (w.lesson && (!heavy || !held.length && !requested)) continue;
    if (policy === 'light' && heavy || (policy === 'gold' || policy === 'bullion') && !heavy) continue;
    if (policy === 'apart' && (heavy || (d.seat % 2 ? b.x < 0 : b.x >= 0))) continue;
    const together = policy === 'crew' || policy === 'gold' || policy === 'relay';
    // In a mixed crew people choose the two-person haul by pinging, approaching,
    // or taking a grip. This keeps the player at the heart of the salvage.
    if (heavy && partner && !requested && !held.length &&
        !w.crew.some(p => !automated(p) && length(p, b) < (freeBots.length ? 2.57 : 1.95))) continue;
    if (heavy && !held.length && !requested && !other.length && together && policy !== 'gold' &&
       freeBots.length && freeBots.every(p => brains[p.seat].goal && brains[p.seat].until > w.tick)) continue;
    for (let h = 0; h <= Number(heavy); h++) {
      if (holder(w, b.id, h)) continue;
      if (partner && !requested && leaveSpace(w,b,h)) continue;
      if (together && other.some(p => brains[p.seat].goal?.hand === h)) continue;
      let cost = length(d, cleat(b, h));
      if (together) {
        const toNet = Math.abs(b.x - closestNet(s.nets, b.x));
        cost += 0.63 * toNet + (MOUTH - b.y) * 0.24;
        if (heavy) cost += b.id === w.gateId && !w.open ? -8 : -0.65;
        if (held.length || other.length) cost -= 16;
        if (requested) cost -= h===suggested.hand?45:32;
        if (b.vy < -0.25 && b.y > 2.45) cost -= 6;
        if (policy === 'relay' && (b.lifted & (1 << d.seat)) && b.dropped) cost += 4;
      }
      if (brain.help === b.id && w.tick - brain.lastAction < HZ * 7 && !requested) cost += 32;
      if (cost < price) { best = { id: b.id, hand: h }; price = cost; }
    }
  }
  return best;
}

/** Keep a raised end for a swimmer actually coming for the low ring.
 * Bot intentions expire. A held key against the wrong side of a wall
 * counts only while the swimmer is also making progress. */
function incoming(w: World, brains: Brain[], d: Diver, b: Cargo) {
  if (!d.hook) return false;
  const hand = 1 - d.hook.hand;
  const q = cleat(b, hand);
  return w.crew.some(p => {
    if (p === d || p.hook) return false;
    if (automated(p)) {
      const helper = brains[p.seat];
      return helper.goal?.id === b.id && helper.goal.hand === hand && helper.until >= w.tick;
    }
    const x = q.x - p.x, y = q.y - p.y;
    return (x * p.dx + y * p.dy > 0.1 && x * p.vx + y * p.vy > 0.2) || length(p, q) < 1.6;
  });
}

function pitch(w: World, b: Cargo) {
  return w.leg === 2 && !w.lesson && !preferWing(b) && b.y > -0.75 && b.y < 3.25 &&
    Math.abs(b.x) < 2.15 && span(b, 1, 0) > 0.84;
}

function tutor(w: World, s: Scene, d: Diver, brain: Brain) {
  const b = w.cargo[0];
  if (w.training < 3 || !b) return still();
  const ping = w.crew[0].ping;
  if (ping && ping.tick > brain.reply) {
    brain.reply = ping.tick;
    brain.until = w.tick + 5 * HZ;
    emit(w, 'reply', d, d.seat, b.id, 1);
  }
  if (d.hook) {
    // Wait with the raised end while the player corrects a jam. A push from
    // outside is useful above the door, but would overwrite the decision below.
    if (b.y > 5.9 && Math.abs(b.x) > 1.17) return guide(w, s, d, b);
    return still();
  }
  if (brain.until < w.tick || brain.reply < 0) return still();
  const hand = w.crew[0].hook?.hand === 1 ? 0 : 1;
  if (reachable(w, s, d, b, hand)) return { ...still(), fish: true, aim: { id: b.id, hand } };
  return seek(w, s, d, approach(d, b, hand, s));
}

function order(w: World, s: Scene, d: Diver, brains: Brain[], policy: Policy): Order {
  const brain = brains[d.seat];
  if (w.lesson) return tutor(w, s, d, brain);
  if (w.phase === 'vote') {
    const humans = w.crew.filter(p => !automated(p));
    if (humans.length && w.elapsed < 4 * HZ) return still();
    const majority = humans.reduce((sum, p) => sum + p.vote, 0);
    const side = Math.sign(majority) || (dice(w.seed, 47 + w.leg + d.seat) < 0.5 ? -1 : 1);
    return { x: side, y: 0 };
  }
  if (policy === 'blind') return { ...still(), fish: w.tick % 32 === 0 };
  if (policy === 'wait') return seek(w, s, d, { x: closestNet(s.nets, d.x), y: MOUTH - 0.28 });
  if (policy === 'random') {
    const n = Math.floor(w.tick / 42) * 7 + d.seat * 101;
    const angle = dice(w.seed, n) * 2 * Math.PI;
    return { x: Math.cos(angle), y: Math.sin(angle), stroke: w.tick % 42 === 1,
      fish: w.tick % 42 === 0 && dice(w.seed, n + 1) < 0.37 };
  }
  const cue = signal(w, d), requested = cue?.ping;
  const newPing = requested && requested.tick > brain.reply;
  const period = brain.period ?? 7;
  if (!newPing && (w.elapsed + d.seat * 3) % period) return { x: d.dx, y: d.dy };
  if (newPing) {
    brain.reply = requested.tick;
    if (requested.id >= 0 && cargoOf(w, requested.id)) {
      brain.goal = null;
      emit(w, 'reply', d, d.seat, requested.id, requested.hand);
    }
  }
  const active = d.hook && cargoOf(w, d.hook.id);
  if (active) {
    if (length(active, brain.seen) > 0.32) {
      brain.seen = { x: active.x, y: active.y }; brain.stuck = 0;
    } else brain.stuck += period;
    const mate = w.crew.find(p => p.seat !== d.seat && p.hook?.id === active.id);
    // Give the newly attached pair time to inflate before judging a blockage.
    // Time alone at a ring is not time jammed with a partner.
    if (mate && mate.since > d.since && w.tick - mate.since <= period) {
      brain.seen = { x: active.x, y: active.y };
      brain.stuck = 0;
    }
    const second = mate && (mate.since < d.since || (mate.since === d.since && mate.seat < d.seat));
    const change = requested && requested.id >= 0 && requested.id !== active.id && cargoOf(w, requested.id);
    const tilt = policy !== 'bullion' && pitch(w, active) && mate && (second || !automated(mate)) && brain.stuck > HZ * 1.3;
    const stalled = brain.stuck > HZ * (mate ? second ? 5 : 10 : 9);
    // Allow one more six-second approach, never an indefinite reservation.
    const meeting = stalled && !mate && big(active.kind) && active.y < active.rest.y + 1.65 &&
      brain.stuck <= HZ * 15 && incoming(w, brains, d, active);
    const handoff = policy === 'relay' && !big(active.kind) && active.y > 4 &&
      !active.dropped && w.crew.some(p => p !== d && !p.hook && length(active, p) < 3.25);
    if ((change && !mate || tilt || (stalled && !meeting) || handoff) && w.tick - d.since > 38) {
      brain.goal = null; brain.help = tilt ? -1 : active.id; brain.lastAction = w.tick;
      return { ...still(), fish: true };
    }
    if (policy === 'nearest' || policy === 'pump' || policy === 'bullion') {
      const net = closestNet(s.nets, active.x);
      const dir = normalize(net - d.x, MOUTH - d.y);
      return { ...dir, stroke: policy === 'pump' };
    }
    if (big(active.kind) && !mate && active.y < active.rest.y + 1.65) {
      // Do not launch the exposed shoulder away from a teammate swimming down to the low grip.
      const side = d.x < active.x ? -1 : 1;
      return seek(w, s, d, { x: active.x + side * 1.88, y: active.rest.y + 1.95 }, active, 0.74);
    }
    return guide(w, s, d, active, Boolean(second && mate && automated(mate)));
  }
  if (requested && requested.id < 0) return seek(w, s, d, requested);
  if (requested) {
    const load = cargoOf(w, requested.id);
    if (load && w.crew.filter(p => p.hook?.id === load.id).length === (big(load.kind) ? 2 : 1)) {
      return guide(w, s, d, load);
    }
  }
  if (brain.goal && (w.tick > brain.until || !cargoOf(w, brain.goal.id) ||
      holder(w, brain.goal.id, brain.goal.hand))) brain.goal = null;
  if (!brain.goal || w.crew.some(p => p.hook && p.hook.id !== brain.goal?.id &&
      !automated(p) && big(cargoOf(w, p.hook.id)!.kind) && !holder(w, p.hook.id, 1 - p.hook.hand))) {
    brain.goal = task(w, s, d, brains, policy, requested);
    brain.until = w.tick + 6 * HZ; brain.stuck = 0;
  }
  const goal = brain.goal;
  const b = goal && cargoOf(w, goal.id);
  if(goal&&b&&b.id!==requested?.id&&leaveSpace(w,b,goal.hand)){
    brain.goal=null;
    return still();
  }
  if (!goal || !b) {
    if (!w.lesson && w.elapsed > 20 * HZ && w.elapsed % (38 * HZ) < period && w.cargo.some(b => big(b.kind))) {
      return { ...still(), ping: { id: w.cargo.find(b => big(b.kind))!.id, hand: 0 } };
    }
    return still();
  }
  const first = w.crew.find(p => p.hook?.id === b.id);
  const lean = big(b.kind) && pitch(w, b) && policy !== 'pump' && policy !== 'nearest' && policy !== 'bullion';
  const keepLow = lean && (first || brains.some((a, i) => i < d.seat && a.goal?.id === b.id));
  const contact = reachable(w, s, d, b, goal.hand);
  if (!keepLow && !d.recall && contact) {
    const p = cleat(b, goal.hand);
    const v = normalize(p.x - d.x, p.y - d.y);
    const chosen = target(w, s, d, v);
    if (chosen && chosen.id === b.id && chosen.hand === goal.hand) {
      brain.lastAction = w.tick; brain.stuck = 0;
      brain.seen = { x: b.x, y: b.y };
      return { ...still(), fish: true, aim: chosen };
    }
  }
  const p = approach(d, b, goal.hand, s);
  if (keepLow && contact) return still();
  const move = seek(w, s, d, p, big(b.kind) ? undefined : b, keepLow ? 0.72 : 0.9);
  return { ...move, stroke: policy === 'pump' };
}

/** A bot receives the visible situation and its own team's short-term intentions.
 * No pointer to a hidden stock row, no velocity edits, no teleporting. */
export function orders(w: Voyage, players: (Order | undefined)[] = [], policy: Policy = 'crew', s = scene(w)): Order[] {
  if(!w.lesson&&w.phase==='dive'&&w.crew.some(p=>!automated(p)&&p.ping))assign(w);
  return w.crew.map((d, i) => players[i] ?? (automated(d) ? order(w, s, d, w.brain, policy) : still()));
}

export function tick(w: Voyage, players?: (Order | undefined)[], policy?: Policy) {
  const s = scene(w);
  step(w, orders(w, players, policy, s), s);
}
