import { blocked, clamp, distance, DT, HZ, impulse, length, local, surface, type Point } from './contact';
import { big, closestNet, COOLDOWN, EDGE, HALF_NET, MOUTH, RADIUS, REACH, RECALL, water, type Scene } from './resort';
import {
  cargoOf, cleat, emit, holder, type Cargo, type Diver, type Order, type Target, type World,
} from './voyage';

export function normalize(x: number, y: number) {
  const scale = 1 / Math.max(1, Math.sqrt(x * x + y * y));
  return { x: x * scale, y: y * scale };
}

export function reachable(w: World, s: Scene, d: Diver, b: Cargo, hand: number) {
  if (hand < 0 || hand > Number(big(b.kind)) || w.tick - b.born < 24) return false;
  const p = cleat(b, hand);
  // The helper's fish can dart down after a moving lower grip. On the flat the
  // two handles keep their normal reach. There is still no hook through a sill.
  const dive = big(b.kind) && holder(w, b.id, 1 - hand)
    ? 0.68 * clamp((b.y - p.y - 0.12) / 0.5, 0, 1) : 0;
  return length(d, p) <= REACH + dive && !blocked(d, p, s.walls);
}

/** Shared by the preview ring and the authority. No re-targeting on a lost race. */
export function target(w: World, s: Scene, d: Diver, direction: Point): Target | undefined {
  let selected: Target | undefined, min = Infinity;
  for (const b of w.cargo) {
    for (let hand = 0; hand <= Number(big(b.kind)); hand++) {
      if (holder(w, b.id, hand) || !reachable(w, s, d, b, hand)) continue;
      const p = cleat(b, hand);
      const dist = length(d, p);
      const dot = ((p.x - d.x) * direction.x + (p.y - d.y) * direction.y) / Math.max(0.2, dist);
      const cost = dist - 0.53 * dot;
      if (cost < min) { min = cost; selected = { id: b.id, hand }; }
    }
  }
  return selected;
}

export function free(w: World, d: Diver, automatic = false) {
  if (!d.hook) return;
  const b = cargoOf(w, d.hook.id);
  if (b && !automatic) {
    b.releaseAt = w.tick; b.releasedBy = d.seat;
    emit(w, 'release', cleat(b, d.hook.hand), d.seat, b.id);
    if (w.lesson && w.training === 1) w.training = 2;
  }
  d.hook = null;
  d.recall = RECALL;
}

function hook(w: World, s: Scene, d: Diver, aim?: Target) {
  if (d.hook) { free(w, d); return; }
  if (d.recall > 0) return;
  const b = aim && cargoOf(w, aim.id);
  if (!aim || !b || !reachable(w, s, d, b, aim.hand)) {
    emit(w, 'miss', d, d.seat);
    return;
  }
  if (holder(w, b.id, aim.hand)) {
    emit(w, 'busy', cleat(b, 1 - aim.hand), d.seat, b.id, 1 - aim.hand);
    return;
  }
  d.hook = { id: b.id, hand: aim.hand };
  d.since = w.tick;
  emit(w, 'hook', cleat(b, aim.hand), d.seat, b.id, aim.hand);
  b.lastSeat = d.seat;
  b.lastLift = w.tick;
  if (b.firstLift < 0) b.firstLift = w.tick;
}

/** Resolve all candidate hands against the same starting state, then arbitrate once. */
export function respond(w: World, s: Scene, orders: Order[]) {
  const aims = w.crew.map((d, i) => {
    const o = orders[i];
    if (d.cooldown > 0) d.cooldown--;
    if (d.recall > 0) d.recall--;
    if (d.ping && d.ping.tick + 5 * HZ <= w.tick) d.ping = null;
    const axis = normalize(o.x, o.y);
    d.dx = axis.x; d.dy = axis.y;
    if (Math.abs(d.dx) > 0.08) d.face = Math.sign(d.dx);
    if (o.ping && (!d.ping || d.ping.tick + 32 <= w.tick)) {
      let mark = o.ping === true ? d.hook || target(w, s, d, axis) : o.ping;
      const b = mark && cargoOf(w, mark.id);
      if (!mark || !b || mark.hand < 0 || mark.hand > Number(big(b.kind))) mark = { id: -1, hand: -1 };
      // Calling from an occupied grip asks for the other end. A tap on an
      // unclaimed handle keeps its identity while the whole object rolls.
      if(b&&mark.id>=0&&big(b.kind)&&holder(w,b.id,mark.hand)&&!holder(w,b.id,1-mark.hand)){
        mark={id:b.id,hand:1-mark.hand};
      }
      const ping = mark.id >= 0 && b ? cleat(b, mark.hand) : d;
      d.ping = { ...mark, x: ping.x, y: ping.y, tick: w.tick };
      emit(w, 'ping', ping, i, mark.id, mark.hand);
    }
    if (o.stroke && !d.cooldown) {
      const l = distance(d.dx, d.dy);
      d.strokeX = l > 0.08 ? d.dx / l : d.face;
      d.strokeY = l > 0.08 ? d.dy / l : 0;
      d.cooldown = COOLDOWN;
      d.strokeHit = -1;
      d.vx += d.strokeX * 5.2; d.vy += d.strokeY * 5.2;
      emit(w, 'stroke', d, i);
    }
    return o.fish ? o.aim ?? target(w, s, d, axis) : undefined;
  });
  for (let j = 0; j < w.crew.length; j++) {
    const i = (w.tick + j) % w.crew.length;
    if (orders[i].fish) hook(w, s, w.crew[i], aims[i]);
  }
}

export function strikeKeys(w: World, b: Cargo, p: Point) {
  if (b.kind !== 'piano' || w.tick - b.lastKey <= 17) return;
  const key = local(b, p);
  // Match the keybed and Ivory0…Ivory12 hinge centres in art/opera.py.
  // A leg, the pedals and the right-hand tail cannot play a note.
  if (key.x >= -.108 || key.y < .038) return;
  const index = clamp(Math.round((key.x+.751)/.0834)+6,0,12);
  emit(w, 'note', p, -1, b.id, 1-index/12);
  b.lastKey = w.tick;
}

export function impact(w: World, b: Cargo, p: Point, force: number) {
  strikeKeys(w,b,p);
  if (w.tick - b.lastImpact > 16 && force > 0.44) {
    emit(w, 'bump', p, -1, b.id, force);
    b.lastImpact = w.tick;
  }
}

function touch(w: World, s: Scene, d: Diver, b: Cargo, act: boolean) {
  if (Math.abs(d.x - b.x) > b.hx + b.hy + 0.5 || Math.abs(d.y - b.y) > b.hx + b.hy + 0.5) return;
  const h = surface(b, d);
  if (h.distance > RADIUS + 0.05 || blocked(d, h, s.walls)) return;
  const nx = h.nx, ny = h.ny;
  const contact = RADIUS - h.distance;
  const approach = -(d.vx - b.vx) * nx - (d.vy - b.vy) * ny;
  if (contact > 0) {
    const destination = { x: d.x + contact * nx, y: d.y + contact * ny };
    if (s.walls.some(p => surface(p, destination).distance < RADIUS - 0.0001) ||
        blocked(d, destination, s.walls)) {
      // The load is closing the gap. A full normal correction would move the
      // centre of a helmet to the far side of the beam. Slip along the hull
      // toward the nearer free end, a fin stroke at a time, staying on this side.
      const t = -(d.x - b.x) * ny + (d.y - b.y) * nx;
      const dir = (Math.abs(t) < 0.01 ? -d.face : Math.sign(t)) || 1;
      const slip = Math.min(0.081, 0.045 + contact);
      d.x -= dir * ny * slip; d.y += dir * nx * slip;
    } else {
      d.x = destination.x; d.y = destination.y;
    }
    if (approach > 0) { d.vx += nx * approach; d.vy += ny * approach; }
  }
  if (!act || w.tick - b.born < 24) return;
  const thrust = d.cooldown > COOLDOWN - 12 && d.strokeHit < 0 &&
    d.strokeX * nx + d.strokeY * ny < -0.15 && contact > -0.018;
  const swim = Math.max(0, -nx * d.dx - ny * d.dy);
  if (contact >= -0.012 && approach > 0.34) impact(w, b, h, approach * 0.32);
  if (!thrust && (swim < 0.12 || contact < -0.01)) return;
  const fx = thrust ? d.strokeX * 2.45 : -nx * swim * 2.7 * DT;
  // A fin can turn the lid. It cannot replace a second bladder by holding Up.
  const fy = thrust ? d.strokeY * (big(b.kind) ? 0.17 : 1.35) : -ny * swim * (big(b.kind) ? 0.076 : 1.55) * DT;
  impulse(b, h, fx, fy);
  if (thrust) {
    d.strokeHit = b.id;
    impact(w, b, h, 2.3);
  }
  b.effort[d.seat] += distance(fx, fy) * b.inv;
  if (thrust || b.effort[d.seat] >= 0.37) {
    b.pushed |= 1 << d.seat;
    b.lastSeat = d.seat;
    const gap = closestNet(s.nets, b.x) - b.x;
    if (b.y > MOUTH - 2.4 && Math.abs(gap) > HALF_NET && fx * gap > 0 &&
        (b.lifted & ~(1 << d.seat))) {
      b.steered = d.seat;
      b.steerSub = d.substitute;
    }
  }
}

export function separate(d: Diver, s: Scene) {
  for (const p of s.walls) {
    if (Math.abs(d.y - p.y) > p.hx + p.hy + RADIUS) continue;
    const h = surface(p, d);
    if (h.distance >= RADIUS) continue;
    const speed = h.nx * (d.vx - p.vx + p.w * (h.y - p.y)) + h.ny * (d.vy - p.vy - p.w * (h.x - p.x));
    d.x += (RADIUS - h.distance) * h.nx; d.y += (RADIUS - h.distance) * h.ny;
    if (speed < 0) { d.vx -= h.nx * speed; d.vy -= h.ny * speed; }
  }
  d.x = clamp(d.x, RADIUS - EDGE, EDGE - RADIUS);
  d.y = clamp(d.y, s.floor + RADIUS, MOUTH + 0.15);
}

export function swim(w: World, s: Scene, d: Diver, act = true) {
  const current = water(s, d.x, d.y);
  const damping = (d.cooldown > COOLDOWN - 10 ? 5 : 10) * DT;
  d.vx += (d.dx * 3.38 + current.x * 0.6 - d.vx) * damping;
  d.vy += (d.dy * 3.38 + current.y * 0.75 - d.vy) * damping;
  d.x += d.vx * DT; d.y += d.vy * DT;
  separate(d, s);
  for (const b of w.cargo) if (w.tick - b.born >= 20) touch(w, s, d, b, act);
  separate(d, s);
}
