import {
  HZ, SPACE, TURN, body, price, record, speed, type Body, type Control,
  type House, type Point, type Street, type Valley,
} from './model';
import { add, along, arc, crossing, dist, dist2, dot, length, lerp, point, pos, pushKnot, sub, unit } from './geometry';
import { network, peace, routesFrom, sight, slide, terrain } from './valley';

export function street(king: House, start: Point, yaw = 0): Street {
  return {
    row: [body(king, start, yaw)], bends: [], wake: [], velocity: point(0, 0), turnAt: 0, safeUntil: 0,
    score: 0, ready: false, returns: 0, sets: 0, taken: 0, lost: 0, night: 0, roundStart: 0,
  };
}

export function link(s: Street, i: number): Point[] {
  return [s.row[i - 1], ...s.bends[i - 1], s.row[i]];
}

export function cloth(s: Street) {
  const end = s.row.length - 1;
  if (!end) return [];
  const path = link(s, end).reverse();
  if (arc(path) < 1.65) return [];
  // The actual coloured length, measured from the tail, is shared by the
  // graphics, alarms, bots and contact solver. Neither roof is a hitbox.
  return [0.41, 0.81, 1.21, 1.61].map(n => along(path, n));
}

export function sweep(p: Point, q: Point, last: Point[], now: Point[]) {
  if (!last.length || !now.length || dist2(p, q) < 1e-10) return Infinity;
  let time = Infinity;
  for (let j = 1; j < now.length; j++) {
    time = Math.min(time, crossing(p, q, last[j - 1], last[j], now[j - 1], now[j]));
  }
  return time;
}

export function threat(w: Valley, seat: number, radius = 6.7) {
  return approaching(w, seat, radius, 0);
}

/** Tell the owner about an approaching crown in the last 0.3 s of the
 * lock. This does not open the seam, credit a save or steer a bot. */
export function warning(w: Valley, seat: number, radius = 6.7) {
  const locked = w.streets[seat].safeUntil > w.tick;
  return approaching(w, seat, locked ? Math.min(5.7, radius) : radius, 9);
}

function approaching(w: Valley, seat: number, radius: number, lead: number) {
  const s = w.streets[seat];
  if (s.safeUntil > w.tick + lead || s.row.length <= 1 || peace(w, s.row[0])) return -1;
  const seam = cloth(s), target = seam[1];
  if (!target || seam.every(p => peace(w, p))) return -1;
  let closest = -1;
  for (let i = 0; i < w.streets.length; i++) {
    const other = w.streets[i];
    if (i === seat || other.row.length >= 7) continue;
    const d = dist(other.row[0], target);
    if (d < radius && (d < 2.8 || dot(other.velocity, sub(target, other.row[0])) > 0)) {
      const { boxes, nodes } = network(w);
      if (!sight(boxes, other.row[0], target)) {
        // At an exit the far end of the ribbon can round the bank before
        // its centre. Only the owner's cue may look one walkable bend ahead.
        // A crown on the far bank cannot take a shortcut across open water.
        const reach = Math.min(4, radius);
        if (!lead || d >= reach || !nodes.some(p =>
          dist2(other.row[0], p) < reach * reach && dist(other.row[0], p) + dist(p, target) < reach &&
          sight(boxes, other.row[0], p) && sight(boxes, p, target))) continue;
      }
      closest = i;
      radius = d;
    }
  }
  return closest;
}

/** Never resample a street on a flip. Reverse both the order of the links
 * and the order of the knots inside every link. A joining house stays put too. */
export function turn(w: Valley, seat: number) {
  const s = w.streets[seat];
  if (w.tick < s.turnAt || s.row.length < 2) return false;
  const from = s.row[0], to = s.row[s.row.length - 1];
  const before = price(s.row), value = price(s.row, true), opponent = threat(w, seat);
  record(w, seat, { kind: 'flip', from: { ...from }, to: { ...to }, value, before, opponent });
  s.row.reverse();
  s.bends.reverse();
  for (const knots of s.bends) knots.reverse();
  s.wake = [];
  for (const h of s.row) h.yaw = Math.atan2(-Math.sin(h.yaw), -Math.cos(h.yaw));
  const tangent = sub(to, s.bends[0][0] ?? s.row[1]);
  s.velocity = unit(tangent, Math.min(length(s.velocity), speed(s)));
  s.turnAt = w.tick + TURN;
  s.safeUntil = Math.max(s.safeUntil, w.tick + HZ);
  return true;
}

function advance(h: Body, location: Point, moved: number) {
  if (moved > 1e-7) {
    h.yaw = Math.atan2(location.x - h.x, location.z - h.z);
    h.travel += moved;
  }
  h.x = location.x;
  h.z = location.z;
}

/** Retain only the walked length required to let a new friend join. */
function tailPath(path: Point[]) {
  let left = SPACE;
  const result: Point[] = [];
  for (let i = 1; i < path.length; i++) {
    const segment = dist(path[i - 1], path[i]);
    if (segment >= left) {
      result.push(lerp(path[i - 1], path[i], left / segment));
      break;
    }
    left -= segment;
    result.push(pos(path[i]));
  }
  return result;
}

/** Return the consumed part (new to old) as well as retaining the exact
 * remaining corners. The next house follows that same arc, even on a cusp. */
function follow(s: Street, i: number, walked: Point[]) {
  const h = s.row[i];
  const line: Point[] = [];
  for (const p of walked) pushKnot(line, p);
  for (const p of s.bends[i - 1]) pushKnot(line, p);
  pushKnot(line, h);
  const old = pos(h);
  const move = Math.min(16 / HZ, Math.max(0, arc(line) - SPACE));
  if (move < 1e-8) {
    s.bends[i - 1] = line.slice(1, -1);
    return [old];
  }
  let left = move;
  const used = [old];
  let p = old;
  while (left > 1e-8 && line.length > 1) {
    const end = line.pop()!, next = line[line.length - 1];
    const d = dist(next, end);
    p = d > left ? lerp(end, next, left / d) : next;
    pushKnot(used, p);
    left -= d;
  }
  advance(h, p, move);
  if (dist2(line[line.length - 1], p) < 1e-12) line.pop();
  s.bends[i - 1] = line.slice(1);
  return used.reverse();
}

export function move(w: Valley, s: Street, input: Point) {
  const h = s.row[0], old = pos(h);
  const dir = unit(input), top = speed(s) * terrain(w, h, dir);
  // A flip gives a short change of momentum. Steering is never disabled.
  const goal = point(dir.x * top, dir.z * top);
  const change = sub(goal, s.velocity);
  const brake = dot(goal, s.velocity) < 0 ? 2 : 1;
  const impulse = brake * top / (0.15 * HZ);
  // A released stick settles to exact zero, including after a diagonal.
  s.velocity = length(change) <= impulse ? goal : add(s.velocity, unit(change, impulse));
  const next = slide(network(w).boxes, h, point(s.velocity.x / HZ, s.velocity.z / HZ));
  advance(h, next, dist(old, next));
  let walked = [next, old];
  for (let i = 1; i < s.row.length; i++) walked = follow(s, i, walked);
  const wake: Point[] = [];
  for (const p of walked) pushKnot(wake, p);
  for (const p of s.wake) pushKnot(wake, p);
  s.wake = tailPath(wake);
  return old;
}

export function join(w: Valley, s: Street, friend: Body) {
  const end = s.row.length - 1;
  const tail = s.row[end];
  const line: Point[] = [pos(tail)];
  // Enter from the actual point of contact. The joining automaton runs down
  // the procession, then settles one link behind it, without a teleport.
  for (const p of s.wake) pushKnot(line, p);
  if (s.wake.length) {
    for (let i = s.wake.length - 2; i >= 0; i--) pushKnot(line, s.wake[i]);
    pushKnot(line, tail);
  }
  for (let i = end; i > 0; i--) {
    const bends = s.bends[i - 1];
    for (let j = bends.length - 1; j >= 0; j--) pushKnot(line, bends[j]);
    pushKnot(line, s.row[i - 1]);
  }
  const route: Point[] = [];
  routesFrom(w, s.row[0])(friend, route);
  for (const p of route) pushKnot(line, p);
  pushKnot(line, friend);
  s.bends.push(line.slice(1, -1));
  s.row.push(friend);
  s.wake = [];
  if (end === 0) s.safeUntil = Math.max(s.safeUntil, w.tick + HZ);
}

export function shorten(s: Street, n: number) {
  if (s.row.length > n) {
    s.wake = tailPath(link(s, n));
    s.bends.length = n - 1;
    return s.row.splice(n);
  }
  return [];
}

export function direction(p: Point, target: Point, max = 1): Control {
  return unit(sub(target, p), max);
}
