import { expose } from './moments';
import { body, clamp, collide, contacts, DT, HZ, impulse, length, point, sine, span } from './contact';
import { big, EDGE, FILL, HALF_NET, MOUTH, RADIUS, REACH, scene, water, type Scene } from './resort';
import {
  available, book, cleat, duration, emit, finishLeg, load, supply, vote, type Cargo, type Order, type Voyage,
  type World,
} from './voyage';
import { free, impact, respond, strikeKeys, swim } from './swimmer';

export function inflation(age: number) {
  const x = clamp(age / FILL, 0, 1);
  return x * x * (3 - 2 * x);
}

export function lift(w: World, s: Scene, b: Cargo) {
  // The cradle retains untouched stock even in the middle of a current.
  // A real shove or displacement can still knock another find off its support.
  if (b.lastLift < 0 && !b.pushed && !w.crew.some(d => d.hook?.id === b.id) && length(b, b.rest) < 0.012 &&
      Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.w) < 0.07) return;
  const heavy = big(b.kind);
  const current = water(s, b.x, b.y);
  b.vx += DT * 1.3 * (current.x - b.vx);
  b.vy += DT * (current.y - (heavy ? 1.6 : 0.69) - 0.82 * b.vy);
  // Differential pressure is applied at the ends. A centred plume cannot manufacture spin.
  if (heavy) {
    for (const sign of [-1, 1]) {
      const tip = point(b, sign * (b.hx - 0.1), 0);
      const f = water(s, tip.x, tip.y);
      impulse(b, tip, (f.x - current.x) * DT * 0.3, (f.y - current.y) * DT * 0.31);
    }
  }
  let rising = -1;
  for (const d of w.crew) if (d.hook?.id === b.id) {
    const strength = inflation(w.tick - d.since);
    impulse(b, cleat(b, d.hook.hand), 0, strength * 1.35 * DT / b.inv);
    if (strength > 0.36) {
      b.work[d.seat] += strength * DT;
      if (b.work[d.seat] >= 0.42) b.lifted |= 1 << d.seat;
      b.lastLift = w.tick;
      if (d.since >= (w.crew[rising]?.since ?? -1e9)) rising = d.seat;
    }
  }
  // Attribute a hand-off only after an actual release, a fall and a different
  // diver's fresh pull. Two permanently attached fish turning over are not a rescue.
  if (b.releaseAt > b.fallingAt && b.vy < -0.24 && b.y > s.floor + 1.75 &&
      b.releasedBy >= 0 && (b.lifted & (1 << b.releasedBy))) {
    b.dropped = 1 << b.releasedBy; b.fallingAt = w.tick;
  }
  if (b.dropped && b.vy > 0.13 && b.y > s.floor + 1.1 && b.rescued < 0 && rising >= 0 &&
    w.crew[rising].since > b.releaseAt && rising !== b.releasedBy && w.tick - b.fallingAt < 5 * HZ) {
    b.rescued = rising;
    b.rescueSub = w.crew[rising].substitute;
    emit(w, 'rescue', b, rising, b.id);
  }
  b.w *= 1 - (heavy ? 1.45 : b.round ? 0.62 : 2.45) * DT;
  b.w = clamp(b.w, -3.1, 3.1);
  b.vx = clamp(b.vx, -5.7, 5.7);
  b.vy = clamp(b.vy, -3.6, 4.7);
  b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.w * DT;
}

function resolve(w: Voyage, s: Scene) {
  const list = w.cargo;
  for (let pass = 0; pass < 4; pass++) {
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (w.tick - b.born < 20) continue;
      const hit = pass ? undefined : (p: { x: number; y: number }, speed: number) => impact(w, b, p, speed);
      for (const wall of s.walls) {
        if (!collide(b, wall, hit)) continue;
        count++;
        if (w.lesson && !w.training && wall.style === 'beam') w.training = 1;
      }
      for (let j = 0; j < i; j++) {
        const c = list[j];
        if (w.tick - c.born < 20) continue;
        const both = hit && c.kind==='piano' ?
          (p: {x:number;y:number}, speed:number)=>{ hit(p,speed); strikeKeys(w,c,p); } : hit;
        if (collide(b,c,both)) count++;
      }
    }
    if (!count) break;
  }
}

/** Crossing is measured along the segment, before the soft cap slides a miss.
 * A crossing strictly before the last tick boundary counts, equality does not. */
export function intake(s: Scene, x: number, y: number, b: Cargo, last: boolean) {
  if (y >= MOUTH || b.y < MOUTH || b.y <= y) return;
  const f = (MOUTH - y) / (b.y - y);
  if (last && f >= 1) return;
  const xAt = x + (b.x - x) * f;
  return s.nets.find(n => Math.abs(n - xAt) < HALF_NET);
}

function recover(w: Voyage, s: Scene, b: Cargo, held: boolean) {
  if (held || Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.w) > 0.135) {
    b.still = 0;
    return;
  }
  // A fin or another falling load can knock a find off the cradle before
  // its first fish attaches. Watch displacement, including full rotations.
  if (length(b, b.rest) < 0.28 && (b.round || Math.abs(sine(b.a*.5)) < 0.12)) { b.still = 0; return; }
  // A small nudge can leave an upright find on the same berth. A nearby
  // diver can block the exact old footprint, making recovery send the find
  // across the room. Keep it here while both footprints still overlap.
  const onBerth = Math.abs(b.x - b.rest.x) < Math.min(REACH, 2 * b.hx - .08) &&
    Math.abs(b.x) + b.hx + 2 * RADIUS < EDGE &&
    Math.abs(b.y - b.rest.y) < .06 && (b.round || Math.abs(sine(b.a * .5)) < .03) &&
    s.walls.some(p => (p.style === 'floor' || p.style === 'sill' || p.style === 'plug') &&
      Math.abs(b.y - b.hy - p.y - p.hy) < .06 && Math.abs(b.x - p.x) + b.hx <= p.hx);
  if (onBerth) { b.still = 0; return; }
  // An unoccupied, flat shelf is a reusable safe point. A wedge or a corner is not.
  const horizontal = b.round || Math.abs(sine(b.a)) < 0.06;
  const shelf = s.walls.find(p => p.style === 'shelf' && !p.a && Math.abs(b.x - p.x) < p.hx - b.hx - 0.1
    && Math.abs(b.y - b.hy - p.y - p.hy) < 0.09);
  if (shelf && horizontal) {
    b.rest = { x: b.x, y: shelf.y + shelf.hy + b.hy }; b.still = 0;
    return;
  }
  if (++b.still < 6 * HZ) return;
  const places = [b.rest, b.home, ...[0, 3.2, -3.2, 6.5, -6.5, 8, -8].map(x => ({ x, y: s.floor + b.hy }))];
  for (const p of places) {
    const flat = { ...b, x: p.x, y: p.y, a: 0 };
    if (!s.walls.some(a => contacts({ ...flat, y: flat.y - 0.01 }, a))) continue;
    if (!available(w, s, flat)) continue;
    emit(w, 'reset', b, -1, b.id);
    // Same object and price, new attempt. An abandoned push must not
    // turn the next solo delivery into a shared one or claim a rescue photo.
    const next=load({ id:b.id, kind:b.kind },p.x,p.y,w.tick);
    delete b.photo; delete b.rescueSub; delete b.steerSub;
    Object.assign(b,next,{home:b.home});
    return;
  }
  b.still = 6 * HZ - 15;
}

function move(w: Voyage, s: Scene, last: boolean) {
  const previous = w.cargo.map(b => ({ x: b.x, y: b.y }));
  for (const b of w.cargo) if (w.tick - b.born >= 20) lift(w, s, b);
  resolve(w, s);
  const gate = body(s.gate, 0.24, 0.39, 0.24);
  for (let i = w.cargo.length - 1; i >= 0; i--) {
    const b = w.cargo[i], p = previous[i];
    if (w.tick - b.born < 20) continue;
    if (b.id === w.gateId && !w.open && !contacts(b, gate)) {
      w.open = true;
      emit(w, 'open', gate, -1, b.id);
    }
    expose(w,b);
    const net = intake(s, p.x, p.y, b, last);
    if (net !== undefined) {
      for (const d of w.crew) if (d.hook?.id === b.id) free(w, d, true);
      book(w, b, net);
      continue;
    }
    if (b.y >= MOUTH) { b.y = MOUTH - 0.016; b.vy = Math.min(0, b.vy); }
    // Guard against a jam between a moving mechanism and a wall.
    const half = span(b, 1, 0);
    b.x = clamp(b.x, -EDGE + half, EDGE - half);
    b.y = Math.max(b.y, s.floor + span(b, 0, 1) - 0.001);
    recover(w, s, b, w.crew.some(d => d.hook?.id === b.id));
  }
}

/** A tilted piano often pauses for a few ticks as the leg rolls around the
 * jamb. Ask for a release only after a full second against a real beam without
 * rising or improving the angle. Stop the advice as soon as the load moves. */
function teachDoor(w:Voyage,s:Scene,b:Cargo) {
  const [pilot,mate]=w.crew;
  const shared=pilot.hook?.id===b.id&&mate.hook?.id===b.id;
  const quiet=shared&&Math.abs(b.vy)<.07&&Math.abs(b.vx)<.07&&Math.abs(b.w)<.07;
  const stuck=quiet&&s.walls.some(p=>p.style==='beam'&&
    contacts(b,{...p,hx:p.hx+.018,hy:p.hy+.018}));
  if(!stuck){
    w.doorPause=undefined;
    if(!pilot.hook&&mate.hook&&(w.training===5||w.training===6))w.training=6;
    else w.training=pilot.hook||mate.hook?4:3;
    return;
  }
  const tilt=Math.abs(sine(b.a)),start=w.doorPause;
  if(!start||tilt>start.tilt+.003||b.y>start.y+.022){
    w.doorPause={tick:w.tick,tilt,y:b.y};
    w.training=4;
  }else w.training=w.tick-start.tick>=HZ?5:4;
}

/** One and only rules clock, including practice and the lesson. */
export function step(w: Voyage, orders: Order[], s = scene(w)) {
  if (w.phase === 'result') return;
  w.tick++; w.elapsed++;
  if (w.phase === 'vote') { vote(w, orders); return; }
  const last = w.elapsed >= duration(w);
  if (!w.lesson && w.elapsed === duration(w) - HZ * 25) emit(w, 'warning', { x: 0, y: MOUTH });
  if (s.warning > 0 && s.warning <= DT + 1e-6) emit(w, 'shift', { x: 0, y: 4 });
  respond(w, s, orders);
  for (const d of w.crew) swim(w, s, d);
  move(w, s, last);
  if (w.lesson && w.training >= 3 && w.cargo[0]) teachDoor(w,s,w.cargo[0]);
  if (!last) supply(w, s);
  if (last || w.remaining === 0) finishLeg(w);
}
