/** Metres, seconds, Y up. Collision coordinates are also used by the meshes and pilot. */
export type Point = { x: number; y: number };
export type Box = Point & { a: number; hx: number; hy: number; round?: boolean };
export type Body = Box & { vx: number; vy: number; w: number; inv: number; spin: number };
export type Contact = Point & { nx: number; ny: number; depth: number };
export const HZ = 60;
export const DT = 1 / HZ;
export const clamp = (x: number, lo: number, hi: number) => x < lo ? lo : x > hi ? hi : x;
// The same contact may settle twice against a corner during one tick. Native
// trig on two V8 versions differed by one ulp here and eventually changed a
// sale on playback. Use the same polynomial and operation order on both sides.
// Reduce to ±pi/4, using a split quarter turn to preserve small residuals.
// For |x| <= pi/4 the omitted x^17/17! term is below 5e-17.
function circular(a:number,quarter:number) {
  if(a===0)return quarter;
  const n=Math.round(a/(Math.PI/2));
  const x=(a-n*1.5707963267341256)-n*6.077100506506192e-11;
  const z=x*x;
  const q=(n+quarter)&3;
  const v=q&1 ?
    1+z*(-1/2+z*(1/24+z*(-1/720+z*(1/40320+z*(-1/3628800+
      z*(1/479001600+z*(-1/87178291200+z/20922789888000))))))) :
    x*(1+z*(-1/6+z*(1/120+z*(-1/5040+z*(1/362880+z*(-1/39916800+
      z*(1/6227020800-z/1307674368000)))))));
  return q&2 ? -v : v;
}
export const sine = (a:number)=>circular(a,0);
export const cosine = (a:number)=>circular(a,1);
export const distance = (x:number,y:number)=>Math.sqrt(x*x+y*y);
export const length = (p: Point, q: Point) => distance(p.x - q.x, p.y - q.y);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function point(p: Box, u: number, v: number): Point {
  const c = cosine(p.a), s = sine(p.a);
  return { x: p.x + c * u - s * v, y: p.y + s * u + c * v };
}

export function local(p: Box, q: Point): Point {
  const c = cosine(p.a), s = sine(p.a), x = q.x - p.x, y = q.y - p.y;
  return { x: x * c + y * s, y: y * c - x * s };
}

export function span(p: Box, x: number, y: number) {
  if (p.round) return p.hx;
  const c = cosine(p.a), s = sine(p.a);
  return Math.abs(x * c + y * s) * p.hx + Math.abs(y * c - x * s) * p.hy;
}

export function body(x: number, y: number, hx: number, hy: number, inv = 0, round = false): Body {
  return { x, y, a: 0, hx, hy, round, vx: 0, vy: 0, w: 0, inv,
    spin: round ? 2 * inv / (hx * hx) : 3 * inv / (hx * hx + hy * hy) };
}

/** Closest point on a solid, with a signed distance even from the inside. */
export function surface(p: Box, q: Point) {
  if (p.round) {
    const d = length(p, q), nx = d ? (q.x - p.x) / d : 1, ny = d ? (q.y - p.y) / d : 0;
    return { x: p.x + nx * p.hx, y: p.y + ny * p.hx, nx, ny, distance: d - p.hx };
  }
  const { x, y } = local(p, q);
  let u = clamp(x, -p.hx, p.hx), v = clamp(y, -p.hy, p.hy);
  const c = cosine(p.a), s = sine(p.a);
  let nx = x - u, ny = y - v, d = Math.sqrt(nx * nx + ny * ny);
  if (d) { nx /= d; ny /= d; }
  else if (p.hx - Math.abs(x) < p.hy - Math.abs(y)) {
    nx = x < 0 ? -1 : 1; u = nx * p.hx; d = Math.abs(x) - p.hx;
  } else {
    ny = y < 0 ? -1 : 1; v = ny * p.hy; d = Math.abs(y) - p.hy;
  }
  return { x: p.x + c * u - s * v, y: p.y + s * u + c * v,
    nx: c * nx - s * ny, ny: s * nx + c * ny, distance: d };
}

/** Slab intersection. The same wall blocks sight, hooks and stroke impulses. */
export function blocked(p: Point, q: Point, walls: readonly Box[], padding = 0) {
  for (const w of walls) {
    const r = w.hx + w.hy + padding;
    if (Math.max(p.x, q.x) < w.x - r || Math.min(p.x, q.x) > w.x + r ||
        Math.max(p.y, q.y) < w.y - r || Math.min(p.y, q.y) > w.y + r) continue;
    const a = local(w, p), b = local(w, q);
    const dx = b.x - a.x, dy = b.y - a.y, hx = w.hx + padding, hy = w.hy + padding;
    let lo = 0, hi = 1;
    if (Math.abs(dx) < 1e-8) { if (Math.abs(a.x) > hx) continue; }
    else {
      const t = (-hx - a.x) / dx, u = (hx - a.x) / dx;
      lo = Math.max(lo, Math.min(t, u)); hi = Math.min(hi, Math.max(t, u));
    }
    if (Math.abs(dy) < 1e-8) { if (Math.abs(a.y) > hy) continue; }
    else {
      const t = (-hy - a.y) / dy, u = (hy - a.y) / dy;
      lo = Math.max(lo, Math.min(t, u)); hi = Math.min(hi, Math.max(t, u));
    }
    if (lo <= hi) return true;
  }
  return false;
}

/** SAT and clipping of the incident edge against both ends of the reference face.
 * A flat load on two ledges has two real contacts, not one torque at its centre. */
export function contacts(a: Box, b: Box): Contact[] | undefined {
  const dx = a.x - b.x, dy = a.y - b.y;
  const r = a.hx + a.hy + b.hx + b.hy;
  if (Math.abs(dx) > r || Math.abs(dy) > r) return;
  if (a.round || b.round) {
    const circle = a.round ? a : b, other = a.round ? b : a;
    const h = surface(other, circle);
    if (h.distance >= circle.hx) return;
    const sign = circle === a ? 1 : -1;
    return [{ x: h.x, y: h.y, nx: h.nx * sign, ny: h.ny * sign, depth: circle.hx - h.distance }];
  }
  const ac = cosine(a.a), as = sine(a.a), bc = cosine(b.a), bs = sine(b.a);
  const c = Math.abs(ac * bc + as * bs), s = Math.abs(ac * bs - as * bc);
  const x = dx * ac + dy * as, y = dy * ac - dx * as;
  const u = dx * bc + dy * bs, v = dy * bc - dx * bs;
  const ax = a.hx + b.hx * c + b.hy * s - Math.abs(x);
  const ay = a.hy + b.hy * c + b.hx * s - Math.abs(y);
  const bx = b.hx + a.hx * c + a.hy * s - Math.abs(u);
  const by = b.hy + a.hy * c + a.hx * s - Math.abs(v);
  const depth = Math.min(ax, ay, bx, by);
  if (depth <= 0) return;
  const isB = depth === bx || depth === by;
  const ref = isB ? b : a, other = isB ? a : b;
  const first = isB ? depth === bx : depth === ax;
  const rc = isB ? bc : ac, rs = isB ? bs : as;
  const oc = isB ? ac : bc, os = isB ? as : bs;
  const sign = ((isB ? first ? u : v : first ? -x : -y) < 0 ? -1 : 1);
  // From reference to incident, then return normals consistently from b to a.
  const nx = sign * (first ? rc : -rs), ny = sign * (first ? rs : rc);
  const h = first ? ref.hx : ref.hy, t = first ? ref.hy : ref.hx;
  const ox = nx * oc + ny * os, oy = ny * oc - nx * os;
  const primary = Math.abs(ox) > Math.abs(oy);
  const face = (primary ? other.hx : other.hy) * ((primary ? ox : oy) < 0 ? 1 : -1);
  const cx = other.x + face * (primary ? oc : -os), cy = other.y + face * (primary ? os : oc);
  const ex = primary ? -os : oc, ey = primary ? oc : os;
  const width = primary ? other.hy : other.hx;
  const along = (cx - ref.x) * -ny + (cy - ref.y) * nx;
  const step = -ex * ny + ey * nx;
  const l = (-t - along) / step, m = (t - along) / step;
  const low = Math.max(-width, Math.min(l, m)), high = Math.min(width, Math.max(l, m));
  const result: Contact[] = [];
  for (let i = 0; i < 2; i++) {
    if (i && high - low < 1e-6) break;
    const edge = i ? high : low;
    const px = cx + ex * edge, py = cy + ey * edge;
    const d = h - ((px - ref.x) * nx + (py - ref.y) * ny);
    if (d >= -1e-6) result.push({ x: px + nx * d * 0.5, y: py + ny * d * 0.5,
      nx: isB ? nx : -nx, ny: isB ? ny : -ny, depth: d });
  }
  return result.length ? result : undefined;
}

export function impulse(b: Body, at: Point, x: number, y: number) {
  b.vx += b.inv * x;
  b.vy += b.inv * y;
  b.w += b.spin * ((at.x - b.x) * y - (at.y - b.y) * x);
}

function relative(a: Body, b: Body, p: Point, nx: number, ny: number) {
  return (a.vx - b.vx - (p.y - a.y) * a.w + (p.y - b.y) * b.w) * nx +
    (a.vy - b.vy + (p.x - a.x) * a.w - (p.x - b.x) * b.w) * ny;
}

function mass(a: Body, b: Body, p: Point, nx: number, ny: number) {
  const ra = (p.x - a.x) * ny - (p.y - a.y) * nx;
  const rb = (p.x - b.x) * ny - (p.y - b.y) * nx;
  return a.inv + b.inv + ra * ra * a.spin + rb * rb * b.spin;
}

/** Non-penetration and Coulomb friction. Kinematic machinery has velocity but zero inverse mass. */
export function collide(a: Body, b: Body, hit?: (p: Contact, speed: number) => void) {
  const points = contacts(a, b);
  if (!points) return false;
  let deepest = points[0];
  const friction = a.round || b.round ? 0.52 : 0.23;
  for (const p of points) {
    const { nx, ny } = p;
    if (p.depth > deepest.depth) deepest = p;
    const speed = -relative(a, b, p, nx, ny);
    if (speed <= 0) continue;
    if (hit && speed > 0.35) hit(p, speed);
    const force = speed * (speed > 0.48 ? 1.14 : 1) / mass(a, b, p, nx, ny);
    impulse(a, p, nx * force, ny * force);
    if (b.inv) impulse(b, p, -nx * force, -ny * force);
    const slide = clamp(-relative(a, b, p, -ny, nx) / mass(a, b, p, -ny, nx), -friction * force, friction * force);
    impulse(a, p, -ny * slide, nx * slide);
    if (b.inv) impulse(b, p, ny * slide, -nx * slide);
  }
  const correction = Math.max(0, deepest.depth - 0.0004) * 0.88 / (a.inv + b.inv);
  a.x += correction * deepest.nx * a.inv;
  a.y += correction * deepest.ny * a.inv;
  if (b.inv) {
    b.x -= correction * deepest.nx * b.inv;
    b.y -= correction * deepest.ny * b.inv;
  }
  return true;
}
