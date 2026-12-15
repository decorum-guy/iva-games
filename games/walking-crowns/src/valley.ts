import { HZ, SPACE, elapsed, parade, type Gate, type Point, type Span, type Valley } from './model';
import { add, clamp, dist, dist2, point, sub, unit } from './geometry';

/** Bounds for the middle of a pair of shoes. All surfaces use metres. */
export const X = 46, Z = 34, LINE = -10, GAP = 2.55;
export const gates = [-8, 8, 0];
export const rivers = [0, 18];
export const WATER = 2.85;
export const winds = [-8, 8];
// Both alleys first show the direction in still air. All seats can reach
// their first free house before a westbound runner gets a tailwind.
export const STILL = 4 * HZ;
export const windy = (w: Valley) => (w.round === 3 || w.round === 4) &&
  (w.phase === 'rest' || elapsed(w) >= STILL);
export const pools = [point(-30, 8.5), point(30, 8.5)];
export const pads = [point(-13, 27), point(13, 27)];
export const ford = (layout: number) => [22, 24, 20][layout % 3];
export const gatePoint = (gate: Gate, z = LINE) => point(gates[gate], z);
export const directions = (w: Valley) => w.round === 4 && elapsed(w) >= 140 * HZ ? -1 : 1;
export const flow = (w: Valley, side: number) => (side === 0 ? 1 : -1) * directions(w);
export const flood = (w: Valley) => w.round === 2 && elapsed(w) >= 10 * HZ;
export type Box = { left: number; top: number; right: number; bottom: number };
export const box = (left: number, top: number, right: number, bottom: number): Box =>
  ({ left, top, right, bottom });
// The capital, timing, scoring and start triangle stay the same. A rematch
// can instead move both junctions of the inner road and the orchard forks.
const groves = [
  [
    box(-34,-22,-28,-13), box(28,-22,34,-13),
    box(-14,5,-10,7), box(10,5,14,7),
    box(-33,24,-29,28), box(29,24,33,28),
    box(-4,-30,4,-26),
  ],
  [
    box(-33,-21,-29,-15), box(29,-21,33,-15),
    box(-10,5,-4,7), box(4,5,10,7),
    box(-4,11,4,13), box(-3,-29,3,-25),
    box(-36,22,-30,26), box(30,22,36,26),
    box(-8,23,8,25),
  ],
  [
    box(-35,-18,-29,-14), box(29,-18,35,-14),
    box(-27,-27,-21,-23), box(21,-27,27,-23),
    box(-16,11,-10,13), box(10,11,16,13),
    box(-3,5,3,7), box(-4,-29,4,-27),
    box(-15,22,-9,24), box(9,22,15,24),
  ],
];
export const orchards=(layout:number)=>groves[layout];

const sites=[
  [[8,0],[8,18],[35,0],[34,18],[3,0]],
  [[13,0],[15,18],[35,0],[34,18],[3,0]],
  [[8.3,0],[5,18],[29,0],[31,18],[3.1,0]],
];
export function spans(layout: number): Span[] {
  const positions=sites[layout];
  return positions.flatMap(([offset, z], i) => ([-1, 1] as const).map((sign, j) => ({
    index: 2 * i + j, round: i + 1, gate: j as 0 | 1, x: offset * sign, z,
    width: 4.4, started: -1, opens: -1, authors: [], passages: [],
  })));
}
export const open = (w: Valley, b: Span) => b.opens >= 0 && b.opens <= w.tick;
export function permanent(layout: number) {
  const f = ford(layout);
  const routes=rivers.flatMap(z => [-f, f].map(x => ({ x, z, width: 5.5 })));
  // A centre crossing in the south splits around a low island of trees.
  // The river beside the capital still needs the two founders.
  if(layout===1)routes.push({x:0,z:18,width:5});
  // Outer causeways offer a route through the jam fringe without
  // spending an inner bridge. The first pair still saves the central run.
  if(layout===2)for(const x of [-36,36])routes.push({x,z:0,width:5});
  return routes;
}
export function bridgeAt(w: Valley, p: Point) {
  return w.bridges.find(b => open(w, b) && Math.abs(b.x - p.x) <= b.width / 2 && Math.abs(b.z - p.z) <= WATER);
}
export function ramparts(center: boolean) {
  const walls = [
    box(-14, -23, 14, -21.8), box(-14, -22, -12.8, LINE),
    box(12.8, -22, 14, LINE), box(-14, LINE - 1.1, -8 - GAP, LINE),
    box(8 + GAP, LINE - 1.1, 14, LINE),
  ];
  if (center) walls.push(box(-8 + GAP, LINE - 1.1, -GAP, LINE), box(GAP, LINE - 1.1, 8 - GAP, LINE));
  else walls.push(box(-8 + GAP, LINE - 1.1, 8 - GAP, LINE));
  return walls;
}
export function plaza(p: Point) {
  return Math.abs(p.x) < 14 && p.z <= LINE && p.z > -23;
}
export function peace(w: Valley, p: Point) {
  if (plaza(p)) return true;
  return p.z >= LINE && p.z <= LINE + SPACE &&
    gates.some((x, i) => (i !== 2 || parade(w)) && Math.abs(p.x - x) <= GAP);
}
export function arriving(w: Valley, a: Point, b: Point) {
  if (!(a.z > LINE && b.z <= LINE)) return -1;
  const x = a.x + (b.x - a.x) * (LINE - a.z) / (b.z - a.z);
  return gates.findIndex((g, i) => Math.abs(x - g) <= GAP && (i < 2 || parade(w)));
}

function obstacles(w: Valley): Box[] {
  const list = [...orchards(w.layout), ...ramparts(parade(w))];
  const all = [...permanent(w.layout), ...w.bridges.filter(b => open(w, b))];
  for (const z of rivers) {
    let edge = -X - 2;
    for (const b of all.filter(b => b.z === z).sort((a, b) => a.x - b.x)) {
      list.push(box(edge, z - WATER, b.x - b.width / 2, z + WATER));
      edge = b.x + b.width / 2;
    }
    list.push(box(edge, z - WATER, X + 2, z + WATER));
  }
  return list;
}
export const inside = (p: Point, b: Box, margin = 0) =>
  p.x > b.left - margin && p.x < b.right + margin && p.z > b.top - margin && p.z < b.bottom + margin;
export function walkable(boxes: Box[], p: Point, margin = 0) {
  return Math.abs(p.x) <= X - margin && Math.abs(p.z) <= Z - margin && !boxes.some(b => inside(p, b, margin));
}
/** Open rectangles, so motion along the very edge is valid. */
export function sight(boxes: Box[], a: Point, b: Point) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (let i = 0; i < boxes.length; i++) {
    const r = boxes[i];
    if ((a.x <= r.left && b.x <= r.left) || (a.x >= r.right && b.x >= r.right) ||
        (a.z <= r.top && b.z <= r.top) || (a.z >= r.bottom && b.z >= r.bottom)) continue;
    const h = dx === 0 ? -Infinity : ((dx > 0 ? r.left : r.right) - a.x) / dx;
    const k = dz === 0 ? -Infinity : ((dz > 0 ? r.top : r.bottom) - a.z) / dz;
    const m = dx === 0 ? Infinity : ((dx > 0 ? r.right : r.left) - a.x) / dx;
    const n = dz === 0 ? Infinity : ((dz > 0 ? r.bottom : r.top) - a.z) / dz;
    if (Math.max(0, h, k) < Math.min(1, m, n) - 1e-10) return false;
  }
  return true;
}
/** Accept the swept diagonal or slide along one axis. Never cut a corner. */
export function slide(boxes: Box[], a: Point, delta: Point) {
  const b = point(clamp(a.x + delta.x, -X, X), clamp(a.z + delta.z, -Z, Z));
  if (sight(boxes, a, b)) return b;
  const x = point(b.x, a.z), z = point(a.x, b.z);
  if (Math.abs(delta.z) > Math.abs(delta.x) && sight(boxes, a, z)) return z;
  if (sight(boxes, a, x)) return x;
  if (sight(boxes, a, z)) return z;
  return point(a.x, a.z);
}

export const roadZ = (x: number) => 10 + Math.sin(x * 0.21) * 1.25;
export const paved = (layout: number, p: Point) =>
  Math.abs(Math.abs(p.x) - ford(layout)) < 1.9 || Math.abs(p.z - roadZ(p.x)) < 1.6;
export function terrain(w: Valley, p: Point, dir: Point) {
  if (flood(w) && !paved(w.layout, p) && pools.some(c => dist2(c, p) < 8.5 ** 2)) return 0.75;
  if (windy(w) && Math.abs(p.x) < 42) {
    for (let i = 0; i < 2; i++) {
      if (Math.abs(p.z - winds[i]) < 1.9) {
        const wind = dir.x * flow(w, i);
        return 1 + (wind > 0 ? 0.34 : 0.14) * wind;
      }
    }
  }
  return 1;
}

export type Route = { via: Point; distance: number };
type Network = {
  boxes: Box[];
  nodes: Point[];
  distances: Float64Array;
  routes: Int16Array;
};
function build(w: Valley): Network {
  const boxes = obstacles(w);
  const nodes: Point[] = [];
  for (const b of boxes) {
    for (const x of [b.left - 0.32, b.right + 0.32]) {
      for (const z of [b.top - 0.32, b.bottom + 0.32]) {
        const p = point(x, z);
        if (walkable(boxes, p, 0.05)) nodes.push(p);
      }
    }
  }
  const n = nodes.length;
  const distances = new Float64Array(n * n).fill(Infinity);
  const routes = new Int16Array(n * n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    if (!sight(boxes, nodes[i], nodes[j])) continue;
    distances[i * n + j] = distances[j * n + i] = dist(nodes[i], nodes[j]);
    routes[i * n + j] = j;
    routes[j * n + i] = i;
  }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const ik = distances[i * n + k];
    if (ik === Infinity) continue;
    for (let j = 0; j < n; j++) {
      const proposed = ik + distances[k * n + j];
      if (proposed < distances[i * n + j]) {
        distances[i * n + j] = proposed;
        routes[i * n + j] = routes[i * n + k];
      }
    }
  }
  return { boxes, nodes, distances, routes };
}
// Topology is shared by all clients and bots. A starting drawbridge is still water.
const cache = new Map<number, Network>();
export function network(w: Valley) {
  let key = (w.layout << 11) | (Number(parade(w)) << 10);
  for (const b of w.bridges) if (open(w, b)) key |= 1 << b.index;
  let graph = cache.get(key);
  if (!graph) {
    if (cache.size >= 48) cache.delete(cache.keys().next().value!);
    graph = build(w);
    cache.set(key, graph);
  }
  return graph;
}
export function routesFrom(w: Valley, p: Point) {
  const { nodes, distances, boxes, routes } = network(w);
  const n = nodes.length;
  let costs: Float64Array | undefined;
  let first: Int16Array;
  return (goal: Point, trace?: Point[]): Route => {
    if (sight(boxes, p, goal)) return { via: goal, distance: dist(p, goal) };
    if (!costs) {
      costs = new Float64Array(n).fill(Infinity);
      first = new Int16Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        if (!sight(boxes, p, nodes[i])) continue;
        const to = dist(p, nodes[i]);
        for (let j = 0; j < n; j++) {
          const d = to + distances[i * n + j];
          if (d < costs[j]) {
            costs[j] = d;
            first[j] = i;
          }
        }
      }
    }
    let distance = Infinity, end = -1;
    for (let j = 0; j < n; j++) {
      const d = costs[j] + dist(nodes[j], goal);
      if (d < distance && sight(boxes, nodes[j], goal)) {
        end = j;
        distance = d;
      }
    }
    if (end < 0) return { via: p, distance };
    const start = first[end];
    if (trace) {
      let i = start;
      for (let k = 0; i >= 0 && k < n; k++) {
        trace.push(nodes[i]);
        if (i === end) break;
        i = routes[i * n + end];
      }
    }
    return { via: nodes[start], distance };
  };
}
export function nearest(w: Valley, p: Point, route = routesFrom(w, p)) {
  let best = { via: p, distance: Infinity, gate: 0 as Gate };
  const n = parade(w) ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const gate = i as Gate;
    const goal = gatePoint(gate, plaza(p) ? LINE + 2 : LINE - 0.7);
    const r = route(goal);
    if (r.distance < best.distance) best = { ...r, gate };
  }
  return best;
}
export function toward(a: Point, b: Point, speed = 1) {
  return add(a, unit(sub(b, a), Math.min(speed, dist(a, b))));
}
