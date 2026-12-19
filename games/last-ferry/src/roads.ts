// Metres east, north, up. Heading is clockwise from north.
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export type XY = { x: number; z: number };
export type Point = XY & { y: number };
export type Pose = Point & { a: number };
export const dist = (u: XY, v: XY) => Math.hypot(u.x - v.x, u.z - v.z);
export function offset(p: Pose, s: number, d = 0) {
  const c = Math.cos(p.a),
    l = Math.sin(p.a);
  return { ...p, x: p.x + c * d + l * s, z: p.z + c * s - l * d };
}
export function relative(p: Pose, v: XY) {
  const x = v.x - p.x,
    z = v.z - p.z,
    c = Math.cos(p.a),
    l = Math.sin(p.a);
  return { d: x * c - z * l, s: x * l + z * c };
}
type Node = [number, number, number];
type Region = {
  nodes: Record<string, Node>;
  links: Record<string, Node[]>;
  routes: string[];
  laps: number[];
};
export const gulf: Region = {
  nodes: {
    A: [0, 0, 5],
    B: [640, 540, 5],
    C: [2010, 540, 16],
    D: [2920, -420, 53],
    E: [2010, -1600, 76],
    F: [540, -1600, 12],
    G: [0, -780, 6],
    H: [960, -420, 13],
    J: [2010, -420, 35],
  },
  links: {
    AB: [
      [0, 115, 5],
      [80, 238, 5],
      [305, 265, 7],
      [396, 473, 6],
      [504, 540, 5],
    ],
    BC: [
      [775, 540, 5],
      [1140, 640, 9],
      [1420, 497, 12],
      [1740, 540, 16],
    ],
    CD: [
      [2250, 540, 16],
      [2480, 340, 27],
      [2750, 490, 48],
      [2950, 235, 52],
      [2830, 70, 44],
      [2920, -190, 53],
    ],
    DE: [
      [2920, -615, 53],
      [2800, -780, 66],
      [2480, -670, 86],
      [2390, -830, 93],
      [2700, -1010, 109],
      [2810, -1170, 112],
      [2550, -1210, 102],
      [2400, -1440, 89],
      [2250, -1600, 76],
    ],
    EF: [
      [1770, -1600, 76],
      [1590, -1390, 61],
      [1420, -1510, 53],
      [1240, -1710, 38],
      [820, -1600, 12],
    ],
    FG: [
      [360, -1600, 12],
      [60, -1450, 7],
      [-110, -1240, 6],
      [0, -980, 6],
    ],
    GA: [
      [0, -610, 6],
      [-90, -410, 9],
      [0, -180, 5],
    ],
    BH: [
      [756, 540, 5],
      [980, 295, 9],
      [855, 30, 16],
      [960, -240, 13],
    ],
    HG: [
      [960, -625, 13],
      [790, -825, 8],
      [470, -720, 6],
      [310, -945, 6],
      [125, -975, 6],
      [0, -864, 6],
    ],
    EJ: [
      [1910, -1600, 76],
      [1770, -1430, 94],
      [1700, -1160, 78],
      [2010, -1300, 61],
      [2190, -1010, 54],
      [2010, -710, 35],
    ],
    CJ: [
      [2010, 360, 16],
      [1810, 80, 32],
      [2010, -225, 35],
    ],
    DJ: [
      [2680, -420, 53],
      [2300, -420, 35],
    ],
    JH: [
      [1780, -420, 35],
      [1450, -250, 22],
      [1120, -420, 13],
    ],
    FH: [
      [540, -1420, 12],
      [730, -1260, 18],
      [560, -1040, 26],
      [690, -580, 28],
      [820, -420, 13],
    ],
  },
  routes: ['ABCDEFGA', 'CDEJC', 'ABHGA'],
  laps: [1, 1, 2],
};
export const HALF = 8.2;
export type Sample = Pose & { s: number; id: string; u: number };
export type Path = { p: Sample[]; length: number };
function path(points: Sample[]): Path {
  let s = 0;
  const p = points.map((v, i) => {
    if (i) s += dist(points[i - 1], v);
    return { ...v, s };
  });
  return { p, length: s };
}
export function at(r: Path, s: number, d = 0): Sample {
  const p = r.p;
  let lo = 0,
    hi = p.length - 1;
  while (hi > lo + 1) {
    const m = (lo + hi) >> 1;
    if (p[m].s <= s) lo = m;
    else hi = m;
  }
  const v = p[lo],
    w = p[hi],
    t = clamp((s - v.s) / (w.s - v.s));
  const a = v.a + angle(w.a - v.a) * t;
  return {
    x: mix(v.x, w.x, t) + Math.cos(a) * d,
    z: mix(v.z, w.z, t) - Math.sin(a) * d,
    y: mix(v.y, w.y, t),
    a,
    s,
    id: v.id,
    u: w.id === v.id ? mix(v.u, w.u, t) : v.u,
  };
}
// Quadratic corner fillets and straight connecting spans, sampled every ~3 m.
function road(id: string, nodes: Node[]) {
  const p: Sample[] = [];
  function add([x, z, y]: Node) {
    const prev = p.at(-1);
    if (prev && dist(prev, { x, z }) < 0.001) return;
    p.push({ x, z, y, a: 0, id, s: 0, u: prev ? prev.u + dist(prev, { x, z }) : 0 });
  }
  const blend = (u: Node, v: Node, t: number) => u.map((x, j) => mix(x, v[j], t)) as Node;
  const len = (u: Node, v: Node) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  let last = nodes[0];
  add(last);
  for (let i = 1; i < nodes.length; i++) {
    const q = nodes[i],
      next = nodes[i + 1],
      prev = nodes[i - 1];
    const r = next ? 0.47 * Math.min(len(prev, q), len(q, next)) : 0;
    const a = blend(q, prev, r / len(prev, q));
    const n = Math.ceil(len(a, last) / 3);
    for (let j = 1; j <= n; j++) add(blend(last, a, j / n));
    if (!next) break;
    const b = blend(q, next, r / len(q, next)),
      m = Math.ceil((2 * r) / 3);
    for (let j = 1; j <= m; j++) {
      const t = j / m;
      add(blend(blend(a, q, t), blend(q, b, t), t));
    }
    last = b;
  }
  p.forEach((v, i) => {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(i + 1, p.length - 1)];
    v.a = Math.atan2(b.x - a.x, b.z - a.z);
  });
  return path(p);
}
export function join(routes: Path[]) {
  return path(routes.flatMap((r, i) => (i === routes.length - 1 ? r.p : r.p.slice(0, -1))));
}
export function reverse(r: Path) {
  return path(
    r.p
      .slice()
      .reverse()
      .map((v) => ({ ...v, a: v.a + Math.PI })),
  );
}
export type Segment = { v: Sample; w: Sample };
export function project(pos: Point, segments: Segment[]) {
  let best = Infinity,
    hit!: Sample,
    d = 0;
  for (const { v, w } of segments) {
    const dx = w.x - v.x,
      dz = w.z - v.z,
      x = pos.x - v.x,
      z = pos.z - v.z;
    const f = clamp((x * dx + z * dz) / (dx * dx + dz * dz));
    const h = mix(v.y, w.y, f);
    const error = (x - f * dx) ** 2 + (z - f * dz) ** 2 + 4 * (pos.y - h) ** 2;
    if (error >= best) continue;
    best = error;
    const a = Math.atan2(dx, dz);
    hit = { x: v.x + f * dx, z: v.z + f * dz, y: h, a, s: mix(v.s, w.s, f), id: v.id, u: mix(v.u, w.u, f) };
    d = (x * dz - z * dx) / Math.hypot(dx, dz);
  }
  return { hit, d, error: Math.sqrt(best) };
}
export function segments(r: Path) {
  return r.p.slice(1).map((w, i) => ({ v: r.p[i], w }));
}
const key = (x: number, z: number) => Math.floor(x / 32) * 10000 + Math.floor(z / 32);
export function network(region: Region) {
  const roads: Record<string, Path> = {},
    direct: Record<string, Path> = {};
  const grid = new Map<number, Segment[]>();
  for (const [id, n] of Object.entries(region.links)) {
    const r = (roads[id] = direct[id] = road(id, [region.nodes[id[0]], ...n, region.nodes[id[1]]]));
    direct[id[1] + id[0]] = reverse(r);
    for (const e of segments(r)) {
      for (let x = -1; x <= 1; x++)
        for (let z = -1; z <= 1; z++) {
          const k = key(e.v.x, e.v.z) + 10000 * x + z;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k)!.push(e);
        }
    }
  }
  const nearest = (p: Point) => project(p, grid.get(key(p.x, p.z)) ?? []);
  function route(ids: string) {
    return join([...ids.slice(1)].map((c, i) => direct[ids[i] + c]));
  }
  // Floyd-Warshall over junctions. Include partial first and last roads.
  const via = { ...direct };
  for (const k of Object.keys(region.nodes))
    for (const i of Object.keys(region.nodes))
      for (const j of Object.keys(region.nodes)) {
        if (i === j || !via[i + k] || !via[k + j]) continue;
        if ((via[i + j]?.length ?? Infinity) > via[i + k].length + via[k + j].length)
          via[i + j] = join([via[i + k], via[k + j]]);
      }
  function navigate(a: Sample, b: Sample) {
    const options: Path[] = [];
    function slice(p: Sample, q: Sample) {
      const r = roads[p.id],
        lo = Math.min(p.u, q.u),
        hi = Math.max(p.u, q.u);
      const span = path([at(r, lo), ...r.p.filter((v) => v.s > lo + 0.001 && v.s < hi - 0.001), at(r, hi)]);
      return p.u > q.u ? reverse(span) : span;
    }
    if (a.id === b.id) options.push(slice(a, b));
    for (const i of a.id)
      for (const j of b.id) {
        const end = (p: Sample, k: string) => at(roads[p.id], p.id[0] === k ? 0 : roads[p.id].length);
        options.push(
          join(
            [slice(a, end(a, i)), ...(i === j ? [] : [via[i + j]]), slice(end(b, j), b)].filter(
              (r) => r.length > 0.001,
            ),
          ),
        );
      }
    return options.filter((r) => r.p.length > 1).sort((u, v) => u.length - v.length)[0];
  }
  return { roads, direct, nearest, navigate, route };
}
export const city = network(gulf);
export const tracks = gulf.routes.map((id, i) => {
  const lap = city.route(id),
    laps = gulf.laps[i],
    line = join(Array(laps).fill(lap));
  return { line, lap, laps, id };
});
export function tunnel(p: Sample) {
  return p.id === 'BC' ? clamp(Math.min(p.u - 486, 934 - p.u) / 16) : 0;
}
export function water(p: Sample, d: number) {
  const s = p.u;
  const pool = (center: number, side: number, w: number) =>
    clamp((1 - ((s - center) / 32) ** 2 - ((d - side) / w) ** 2) * 4);
  return Math.max(pool(140, -3, 2.9), pool(387, 4.2, 2.8), pool(735, -2, 5) * (1 - tunnel(p)));
}
