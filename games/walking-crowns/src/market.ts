import {
  HZ, REISSUE, elapsed, record, type Draw, type Family, type House,
  type Point, type Wanderer, type World,
} from './model';
import { dist2, point, pos } from './geometry';
import { ford, gates, LINE, network, pads, plaza, walkable } from './valley';

function roll(w: World) {
  w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0;
  return w.rng / 4294967296;
}

function triple(w: World): Family[] {
  const values: Family[] = [0, 1, 2];
  for (let k = values.length - 1; k > 0; k--) {
    const j = Math.floor(roll(w) * (k + 1));
    [values[k], values[j]] = [values[j], values[k]];
  }
  return values;
}

function house(w: World, family: Family, p: Point): Wanderer {
  return { family, id: ++w.serialHouse, ...pos(p) };
}

export function start(layout: number, seat: number, count: number) {
  const side = seat % 2 ? 1 : -1;
  const offset = count === 2 ? 0 : (seat < 2 ? 1.15 : -1.15);
  return point(side * (ford(layout) + offset), 9);
}

/** Symmetric initial timings. Extra houses go beyond the first choice,
 * exactly count+1 of every family. Crowns do not enter these counts. */
export function market(w: World) {
  w.free = [];
  w.pending = [];
  w.bag = [];
  const n = w.streets.length, f = ford(w.layout);
  const order=triple(w);
  const [a,b,c]:Family[]=w.round===5?[0,1,2]:order;
  for (const sign of [-1, 1]) {
    const x = f * sign;
    // Swap two equidistant stalls for the parade. The west gate starts
    // with a bakery stream, the east with mills, before the first redraw.
    const swap=w.round===5&&sign===1;
    // In a duel, both equally distant third-family stalls face the
    // shared island. The two starting fords stay open to either side.
    const flank = n === 2 ? -sign : sign;
    w.free.push(house(w, swap?b:a, point(x, -8)), house(w, swap?a:b, point(x, 26)),
      house(w, c, point(x + flank * 17, 9)));
    if (n === 4 || (n === 3 && sign < 0)) w.free.push(house(w, c, point(x - sign * 17, 9)));
  }
  const ends = [point(-39, -22), point(39, -22), point(0, -32), point(-40, 30),
    point(40, 30), point(-17, -29), point(17, -29)];
  const missing = [c, ...Array.from({ length: n - 1 }, () => [a, b]).flat()];
  for (let i = 0; i < missing.length; i++) w.free.push(house(w, missing[i], ends[i]));
  w.next = [];
  if (w.round === 4) advertise(w,0,w.tick+39*HZ);
}

// Each night market has two rows. Unsold houses stay where they were,
// and normal draws never occupy an advertised stall.
export const stalls=[0,3.66].map(dz=>pads.flatMap(p=>
  [-3.5,0,3.5].map(dx=>point(p.x+dx,p.z+dz))));
const reserved=stalls.flat();
function advertise(w:World,wave:number,due:number) {
  const order=[...triple(w),...triple(w)];
  for(const [j,p] of stalls[wave].entries())
    w.next.push({...house(w,order[j],p),due,special:true});
}

const sites: Point[] = [];
for (const z of [-30, -24, -16, -6.5, 6, 12, 24, 31]) {
  for (let x = -42; x <= 42; x += 7) sites.push(point(x + (z === 12 ? 2 : 0), z));
}

function vacant(w: World, p: Point, id: number, gap: number, players: number) {
  return !(w.round===4&&reserved.some(h=>dist2(h,p)<3.35**2)) &&
    !w.free.some(h => dist2(h, p) < gap ** 2) &&
    !w.pending.some(h => h.id !== id && dist2(h, p) < gap ** 2) &&
    !w.streets.some(s => s.row.some(h => dist2(h, p) < players ** 2));
}
function position(w: World, h: House) {
  const boxes = network(w).boxes;
  let best: Point | undefined, top = -Infinity;
  for (const p of sites) {
    if (!walkable(boxes, p, 1.1) || plaza(p) ||
        gates.some(x => (x - p.x) ** 2 + (LINE - p.z) ** 2 < 13 ** 2)) continue;
    if (!vacant(w, p, h.id, 5, 5.5)) continue;
    // The last fair sends different streams down the two banks.
    const stream = w.round === 5 && (h.family === 0 ? p.x < 0 : h.family === 1 ? p.x > 0 : Math.abs(p.x) < 20);
    const scatter = Math.min(20, ...w.free.map(o => Math.sqrt(dist2(o, p))));
    // Give one in three tickets a preference for the shared road. Still
    // require the same clearance, anti-camping and announced preview.
    const shared = w.streets.length === 2 && h.id % 3 === 0 && Math.abs(p.x) < 10 && p.z > 3 && p.z < 15;
    const score = (shared ? 15 : 0) + scatter + roll(w) * 11 + (stream ? 8 : 0) + (p.z > 3 ? 5 : 0);
    if (score > top) {
      best = p;
      top = score;
    }
  }
  if (best) return best;
  return sites.find(p => walkable(boxes, p, 0.8) && !plaza(p) && (p.z > 4 || Math.abs(p.x) > 24)
    && vacant(w, p, h.id, 2.5, 2.7));
}
export function queue(w: World) {
  if (w.training) return;
  if (!w.bag.length) w.bag = triple(w);
  // A draw comes from shuffled triples. When the last member of a
  // family has gone, advance that family in the queue, preserving every
  // displaced ticket. Never alter a preview already shown to the players.
  const absent = ([0, 1, 2] as Family[]).find(f =>
    !w.free.some(h => h.family === f && !h.boat) && !w.pending.some(h => h.family === f));
  if (absent !== undefined && !w.bag.includes(absent)) w.bag.push(...triple(w));
  const family = w.bag.splice(absent === undefined ? 0 : w.bag.indexOf(absent), 1)[0];
  const next = house(w, family, point(0, 0));
  const location = position(w, next);
  if (!location) throw new Error('No vacant market lot');
  w.pending.push({ ...next, ...location, due: w.tick + REISSUE });
  updatePreview(w);
}

function updatePreview(w: World) {
  w.next = w.next.filter(h => h.special);
  if (w.pending.length) w.next.push({ ...w.pending[0] });
}

export function release(w: World) {
  const time = elapsed(w);
  let dirty = false;
  while (w.pending[0]?.due <= w.tick) {
    const h = w.pending.shift()!;
    const p = vacant(w, h, h.id, 3.5, 3) ? h : position(w, h);
    if (p) w.free.push({ family: h.family, id: h.id, ...pos(p) });
    else {
      h.due++;
      w.pending.unshift(h);
      break;
    }
    dirty = true;
  }
  if (w.round === 4) {
    if (time === 155 * HZ) advertise(w,1,w.tick+15*HZ);
    const arrived = (h: Draw) => h.special && h.due <= w.tick;
    if (w.next.some(arrived)) {
      for (const h of w.next.filter(arrived)) w.free.push({ ...pos(h), family: h.family, id: h.id });
      w.next = w.next.filter(h => !arrived(h));
      record(w, -1, { kind: 'market' });
    }
  }
  if (dirty) updatePreview(w);
  // Visible boats cross under both causeways. A walker can take a passenger
  // only from a real deck. A missed boat leaves the valley without a reward.
  if (w.round === 3 && time > 0 && time % (11 * HZ) === 0) {
    const k = time / (11 * HZ);
    const direction = k % 2 ? 1 : -1;
    w.free.push({ ...house(w, (k % 3) as Family, point(-45 * direction, k % 2 ? 0 : 18)), boat: direction });
  }
}
export function sail(w: World) {
  for (let i = w.free.length - 1; i >= 0; i--) {
    const h = w.free[i];
    if (!h.boat) continue;
    h.x += h.boat * 3 / HZ;
    if (Math.abs(h.x) > 46) w.free.splice(i, 1);
  }
}
