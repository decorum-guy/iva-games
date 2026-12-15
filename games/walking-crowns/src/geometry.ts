import type { Point } from './model';

export const point = (x: number, z: number): Point => ({ x, z });
export const pos = (a: Point) => point(a.x, a.z);
export const sub = (a: Point, b: Point) => point(a.x - b.x, a.z - b.z);
export const add = (a: Point, b: Point, factor = 1) => point(a.x + factor * b.x, a.z + factor * b.z);
export const lerp = (a: Point, b: Point, t: number) => point(a.x + t * (b.x - a.x), a.z + t * (b.z - a.z));
export const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;
export const cross = (a: Point, b: Point) => a.x * b.z - a.z * b.x;
export const dist2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const dist = (a: Point, b: Point) => Math.sqrt(dist2(a, b));
export const length = (p: Point) => Math.sqrt(p.x * p.x + p.z * p.z);
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export function unit(p: Point, scale = 1): Point {
  const n = length(p);
  return n > 1e-8 ? point(p.x * scale / n, p.z * scale / n) : point(0, 0);
}

/** First time a moving crown reaches a (possibly moving) free house. */
export function touch(p: Point, q: Point, a: Point, b: Point, radius: number) {
  const t = sub(p, a), v = sub(sub(q, b), t);
  const c = dot(t, t) - radius * radius;
  if (c <= 0) return 0;
  const d = dot(t, v), k = dot(v, v), disc = d * d - k * c;
  if (d >= 0 || disc < 0 || k < 1e-14) return Infinity;
  const root = c / (-d + Math.sqrt(disc));
  return root <= 1 ? root : Infinity;
}

/**
 * Swept point vs swept cloth edge. Solve cross(P(t)-A(t), B(t)-A(t))=0,
 * then test the longitudinal coordinate. No distance-only capture. Half-open
 * (0,1] assigns a contact on a tick boundary exactly once. A tangent misses.
 */
export function crossing(p: Point, q: Point, a: Point, b: Point, c: Point, d: Point) {
  const u = sub(p, a), v = sub(sub(q, c), u);
  const r = sub(b, a), s = sub(sub(d, c), r);
  const A = cross(v, s), B = cross(u, s) + cross(v, r), C = cross(u, r);
  const test = (t: number) => {
    if (!(t > 1e-9 && t <= 1 + 1e-9)) return Infinity;
    const edge = add(r, s, t), h = dot(edge, edge), along = dot(add(u, v, t), edge);
    return h > 1e-10 && along >= -1e-9 && along <= h + 1e-9 ? Math.min(t, 1) : Infinity;
  };
  if (Math.abs(A) < 1e-12) return Math.abs(B) < 1e-12 ? Infinity : test(-C / B);
  const disc = B * B - 4 * A * C;
  if (disc <= 1e-15) return Infinity;
  const n = -0.5 * (B + Math.sign(B || 1) * Math.sqrt(disc));
  return Math.min(test(n / A), test(C / n));
}

export function along(line: Point[], distance: number) {
  for (let i = 1; i < line.length; i++) {
    const d = dist(line[i - 1], line[i]);
    if (d >= distance && d > 1e-9) return lerp(line[i - 1], line[i], distance / d);
    distance -= d;
  }
  return pos(line[line.length - 1]);
}
export function arc(line: Point[]) {
  let total = 0;
  for (let i = 1; i < line.length; i++) total += dist(line[i - 1], line[i]);
  return total;
}
/** Remove only redundant collinear knots. A cusp is important on reversal. */
export function pushKnot(line: Point[], p: Point) {
  const n = line.length;
  if (n && dist2(line[n - 1], p) < 1e-14) return;
  if (n > 1) {
    const a = sub(line[n - 1], line[n - 2]), b = sub(p, line[n - 1]);
    if (dot(a, b) > 0 && Math.abs(cross(a, b)) < 1e-10) line.pop();
  }
  line.push(pos(p));
}
