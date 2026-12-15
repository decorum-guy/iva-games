import { printPhoto, type Photo } from './moments';
import { body, contacts, HZ, length, point, type Body, type Point } from './contact';
import {
  big, crossing, dice, dimensions, DURATION, LARGE, REACH, scene, SMALL, worth, type Kind, type Passage,
  type Route, type Scene,
} from './resort';

export type Seat = { name: string; bot: boolean };
export type Target = { id: number; hand: number };
export type Mark = Point & Target & { tick: number; helper?: number };
export type Order = Point & {
  fish?: boolean;
  aim?: Target;
  stroke?: boolean;
  ping?: Target | true;
};
export const still = (): Order => ({ x: 0, y: 0 });
export type Diver = Point & Seat & {
  seat: number; vx: number; vy: number; dx: number; dy: number;
  face: number; cooldown: number; strokeX: number; strokeY: number; strokeHit: number;
  hook: Target | null; since: number; recall: number; ping: Mark | null;
  substitute: boolean; vote: number; // -1 left, 1 right, 0 undecided
};
export type Cargo = Body & {
  id: number; kind: Kind; born: number; home: Point; rest: Point; still: number;
  pushed: number; lifted: number; dropped: number; rescued: number;
  work: number[]; effort: number[]; fallingAt: number; firstLift: number;
  steered: number; releaseAt: number; releasedBy: number;
  photo?: Photo;
  rescueSub?:boolean; steerSub?:boolean;
  lastLift: number; lastImpact: number; lastKey: number; lastSeat: number;
};
export type Sale = {
  id: number; kind: Kind; tick: number; leg: number; by: number; team: number;
  rescued: number; steered: number; x: number; y:number; a: number; net: number; started: number;
  vx:number; vy:number; spin:number; sub?:number;
};
export type CueType = 'hook' | 'miss' | 'busy' | 'release' | 'stroke' | 'bump' | 'note' |
  'open' | 'reset' | 'ping' | 'catch' | 'rescue' | 'warning' | 'shift' | 'refill' | 'reply';
export type Cue = Point & {
  cover?: boolean; type: CueType; tick: number; serial: number; seat: number; cargo: number; size: number;
};
export type Supply = { id: number; kind: Kind };
export type Trip = { route: Route; open: boolean; start: number; end: number; bank: number };
export type World = Passage & {
  tick: number; phase: 'dive' | 'vote' | 'result'; bank: number; goal: number; gold: number;
  routeLog: Trip[]; crew: Diver[]; cargo: Cargo[]; sales: Sale[]; cues: Cue[];
  album?: Photo[];
  serial: number; gateId: number; locked: number; remaining: number; training: number;
};
export type Voyage = World & {
  stock: Supply[]; nextGoods: number; nextHeavy: number;
  brain: Brain[];
  // A local lesson observation, never carried over to a voyage or sent on the wire.
  doorPause?: { tick:number; tilt:number; y:number };
};
export type Brain = {
  period?: number;
  goal: Target | null; until: number; reply: number; plan: number; steer: number; stuck: number;
  seen: Point; help: number; lastAction: number;
};

export function emit(w: World, type: CueType, p: Point, seat = -1, cargo = -1, size = 0) {
  w.cues.push({ type, x: p.x, y: p.y, seat, cargo, size, ...(w.crew[seat]?.substitute?{cover:true}:{}), tick: w.tick, serial: ++w.serial });
  if (w.cues.length > 24) w.cues.shift();
}

export function cargoOf(w: World, id: number) {
  return w.cargo.find(c => c.id === id);
}

export function cleat(b: Cargo, hand: number) {
  return big(b.kind) ? point(b, (hand ? 1 : -1) * (b.hx - 0.13), 0) : point(b, 0, b.hy - 0.09);
}

export function holder(w: World, id: number, hand: number) {
  return w.crew.find(d => d.hook?.id === id && d.hook.hand === hand);
}

export function diver(s: Seat, i: number, x: number, y: number): Diver {
  return { ...s, seat: i, x, y, vx: 0, vy: 0, dx: 0, dy: 0, face: x > 0 ? -1 : 1,
    cooldown: 0, strokeX: 0, strokeY: 0, strokeHit: -1,
    hook: null, since: -100, recall: 0, ping: null, vote: 0, substitute: false };
}

export function load(s: Supply, x: number, y: number, tick = -180): Cargo {
  const [hx, hy] = dimensions(s.kind);
  return { ...body(x, y, hx, hy, big(s.kind) ? 1 : 1.65, s.kind === 'cheese' || s.kind === 'buoy'),
    ...s, home: { x, y }, rest: { x, y }, born: tick, still: 0,
    pushed: 0, lifted: 0, dropped: 0, rescued: -1, lastLift: -1, firstLift: -1,
    work: [0,0,0,0], effort: [0,0,0,0], fallingAt: -1, steered: -1, releaseAt: -1, releasedBy: -1,
    lastImpact: -200, lastKey: -200, lastSeat: -1 };
}

export function listStock(n: number, leg: number, seed: number) {
  const stock: Supply[] = [];
  for (let i = 0; i < 2 * n; i++) {
    const kind = i === 0 ? LARGE[leg] : leg === 5 && i === 1 ? 'piano' :
      LARGE[(leg + i + Math.floor(4 * dice(seed, i + leg * 100))) % 5];
    stock.push({ id: leg * 100 + i + 1, kind });
  }
  for (let i = 0; i < 6 * n; i++) {
    const kind = leg === 4 && i % 4 === 1 ? 'cheese' : i === 0 ? SMALL[leg] :
      SMALL[(leg + i + Math.floor(4 * dice(seed, i + 50 + leg * 100))) % SMALL.length];
    stock.push({ id: leg * 100 + i + 31, kind });
  }
  return stock;
}

export function available(w: World, s: Scene, load: Cargo, margin = 0.05) {
  // Keep the bottom tangent, including the circular buoy. A sub-micron overlap
  // from subtracting the raised floor must not disqualify an entire stock row.
  const b = { ...load, hx: load.hx + margin, hy: load.hy + margin, y: load.y + margin + 1e-6 };
  return !s.walls.some(p => contacts(b, p)) &&
    !w.cargo.some(c => c.id !== b.id && contacts(b, c)) &&
    !w.crew.some(d => Math.abs(d.x - b.x) < b.hx + 0.42 && Math.abs(d.y - b.y) < b.hy + 0.42);
}

/** The wall niches alternate. A blocked niche never destroys an object or stacks it inside another. */
function restock(w: Voyage, s: Scene, heavy: boolean, start: boolean) {
  const entry = w.stock.find(v => big(v.kind) === heavy);
  if (!entry) return false;
  const [hx, hy] = dimensions(entry.kind);
  const pos = w.route * (entry.id % 2 ? -1 : 1);
  const first = entry.id === w.gateId;
  const top = first || (start && !heavy && entry.id % 100 < 31 + w.crew.length);
  const candidates = first ? [0] : top ? [3.15, -3.15, 4.38, -4.38] :
    heavy ? [6.82, -6.82, 3.8, -3.8, 0] :
    [3.15, -3.15, 5.52, -5.52, 7.61, -7.61, 2.16, -2.16, 6.72, -6.72, 4.18, -4.18];
  const offset = top ? 0 : Math.floor(dice(w.seed, entry.id + 300) * candidates.length);
  for (let j = 0; j < candidates.length; j++) {
    const x = candidates[(j + offset) % candidates.length] * pos;
    let y = (top ? 0 : s.floor) + hy;
    if (!top && !heavy && entry.id % 4 === 2) {
      const shelf = s.walls.find(b => b.style === 'shelf' && b.y < 0 && Math.abs(b.x - x) + hx < b.hx && !b.a);
      if (shelf) y = shelf.y + shelf.hy + hy;
    }
    const b = load(entry, x, y, start ? -180 : w.tick);
    if (!available(w, s, b)) continue;
    w.cargo.push(b);
    w.stock.splice(w.stock.indexOf(entry), 1);
    if (!start) emit(w, 'refill', b, -1, b.id);
    return true;
  }
  return false;
}

export function supply(w: Voyage, s: Scene, start = false) {
  if (w.lesson || !w.stock.length) return;
  for (const heavy of [true, false]) {
    const when = heavy ? 'nextHeavy' : 'nextGoods';
    // The usual loading interval can overlap other work. When the last
    // object leaves, start the next arrival immediately, still from its niche.
    if (!start && w.cargo.length && w[when] > w.tick) continue;
    const capacity = heavy ? (w.crew.length === 4 || w.leg === 5 ? 2 : 1) : w.crew.length + 2;
    let vacancies = capacity - w.cargo.filter(b => big(b.kind) === heavy).length;
    while (vacancies-- > 0) {
      const ok = restock(w, s, heavy, start);
      if (!start || !ok) break;
    }
    w[when] = w.tick + (start ? 1 : HZ);
  }
  w.remaining = w.stock.length + w.cargo.length;
}

export function embark(w: Voyage, leg: number, route: Route, inherit: boolean) {
  w.leg = leg; w.route = route; w.inherited = inherit; w.phase = 'dive';
  w.elapsed = 0; w.open = false; w.cargo = []; w.cues = []; w.locked = 0;
  w.gateId = leg * 100 + 1;
  w.stock = w.lesson ? [] : listStock(w.crew.length, leg, w.seed);
  const previous = w.crew;
  w.crew = [];
  w.brain = previous.map(() => ({ goal: null, until: 0, reply: -1, plan: 0, steer: 0, stuck: 0,
    seen: { x: 0, y: 0 }, help: -1, lastAction: -100 }));
  if (w.lesson) {
    w.cargo.push(load({ kind: 'flamingo', id: 31 }, -2.88, 0.6));
    w.remaining = 2;
  } else {
    // Reserve room for the full initial crew even while their swimmers have not entered.
    w.crew = previous.map((d, i) => diver(d, i, 0, 7.9));
    supply(w, scene(w), true);
  }
  w.crew = previous.map(({ name, bot }, i) => {
    const x = w.lesson ? (i ? 2.85 : -2.9) : route * [-3.15, 1.35, -1.35, 3.15][i];
    // A low cake and a high lamp have different rings. Enter within reach
    // of the actual free grip, leaving room for the helmet above the safe.
    if(w.lesson)return diver({ name,bot },i,x,i?1.93:1.78);
    const outer=i===0||i===3;
    const find=outer?w.cargo.find(b=>b.x===x&&b.y>=0):w.cargo[0];
    const y=find?Math.min(1.93,cleat(find,Number(!outer&&x>0)).y+REACH-(outer ? .1 : .18)):1.93;
    return diver({name,bot},i,x,y);
  });
}

export function voyage(seats: Seat[], seed: number, lesson = false): Voyage {
  if (seats.length < 2 || seats.length > 4) throw Error('Crew size');
  const w: Voyage = {
    seed: seed >>> 0, leg: 0, route: 1, open: false, inherited: false, elapsed: 0, lesson,
    tick: 0, phase: 'dive', bank: 0, goal: lesson ? 9 : seats.length * 84, gold: seats.length * 94,
    routeLog: [], crew: seats.map((s, i) => diver(s, i, 0, 0)), cargo: [], sales: [], cues: [], serial: 0,
    gateId: 1, locked: 0, remaining: 0, training: 0, stock: [], nextGoods: 0, nextHeavy: 0, brain: [],
  };
  embark(w, 0, 1, false);
  return w;
}

export function duration(w: World) {
  return (w.phase === 'vote' ? 30 : w.lesson ? 80 : DURATION[w.leg]) * HZ;
}

export function finishLeg(w: Voyage) {
  w.routeLog.push({ route: w.route, open: w.open, bank: w.bank, start: w.tick - w.elapsed, end: w.tick });
  w.phase = w.lesson || w.leg === 5 ? 'result' : 'vote';
  w.elapsed = 0;
  w.locked = 0;
  for (const d of w.crew) {
    d.hook = null; d.recall = 0; d.ping = null;
    d.dx = 0; d.dy = 0; d.cooldown = 0;
    d.x = 0; d.y = 3.25 + 0.84 * d.seat; d.vx = 0; d.vy = 0; d.vote = 0;
  }
}

export function vote(w: Voyage, orders: Order[]) {
  let changed = false;
  for (const d of w.crew) {
    const o = orders[d.seat];
    d.vx += (o.x * 3.4 - d.vx) * 0.14;
    d.vy += (o.y * 3.4 - d.vy) * 0.14;
    d.x = Math.min(3.9, Math.max(-3.9, d.x + d.vx / HZ));
    d.y = Math.min(6.7, Math.max(2.2, d.y + d.vy / HZ));
    d.dx = o.x; d.dy = o.y;
    if (o.x) d.face = Math.sign(o.x);
    const v = Math.abs(d.x) < 1.62 ? 0 : Math.sign(d.x);
    if (d.vote !== v) changed = true;
    d.vote = v;
  }
  const votes = w.crew.map(d => d.vote);
  w.locked = votes.every(Boolean) && !changed ? w.locked + 1 : 0;
  if (w.elapsed >= duration(w) || (w.elapsed >= 13 * HZ && w.locked >= 3 * HZ)) {
    embark(w, w.leg + 1, crossing(votes, w.leg, w.seed), w.open);
  }
}

export function voteTime(w:World) {
  const normal=duration(w)-w.elapsed;
  if(w.phase!=='vote'||w.crew.some(d=>d.vote===0))return normal;
  return Math.min(normal,Math.max(13*HZ-w.elapsed,3*HZ-w.locked));
}

export function book(w: Voyage, b: Cargo, net: number) {
  const price = worth(b.kind);
  w.sales.push({ id: b.id, kind: b.kind, tick: w.tick, leg: w.leg, by: b.lastSeat,
    team: b.pushed | b.lifted, rescued: b.rescued, steered: b.steered,
    ...(b.rescueSub||b.steerSub?{sub:Number(!!b.rescueSub)+2*Number(!!b.steerSub)}:{}),
    started: b.firstLift, x: b.x, y: b.y, a: b.a, net, vx:b.vx, vy:b.vy, spin:b.w });
  printPhoto(w,b);
  for(const d of w.crew)if(d.ping?.id===b.id)d.ping=null;
  emit(w, 'catch', b, b.lastSeat, b.id, price);
  w.bank += price;
  w.cargo.splice(w.cargo.indexOf(b), 1);
  w.remaining--;
  if (big(b.kind)) w.nextHeavy = w.tick + 2 * HZ;
  else w.nextGoods = w.tick + Math.round(1.25 * HZ);
  if (w.lesson && !big(b.kind)) {
    // The second exercise is the real opera door on the cross-current seed.
    // Preserve the clock, the first receipt and the same controls. No scripted win.
    w.training = 3;
    w.leg = 2; w.seed = 223; w.open = false; w.inherited = false; w.route = 1;
    w.gateId = 201;
    w.cargo.push(load({ kind: 'piano', id: 201 }, 0, 0.5));
    w.crew = w.crew.map(({ name, bot }, i) => diver({ name, bot }, i, i ? 1.37 : -1.37, 1.06));
    w.brain[1].reply = -1;
  }
}

export function peopleIn(mask: number) {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
}

export function nearest(w: World, p: Point) {
  let best: Cargo | undefined, min = Infinity;
  for (const b of w.cargo) {
    const d = length(b, p);
    if (d < min) { min = d; best = b; }
  }
  return best;
}
