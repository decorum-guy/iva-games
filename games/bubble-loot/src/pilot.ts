import { blocked, clamp, length, point, span, surface, type Box, type Point } from './contact';
import { big, closestNet, EDGE, MOUTH, RADIUS, water, type Scene } from './resort';
import { cleat, type Cargo, type Diver, type Order, type World } from './voyage';
import { normalize } from './swimmer';

/** A short visibility graph over inflated corners. Even the final approach must
 * leave room for the helmet. Recompute only on pilot observations, not render frames. */
function waypoint(d: Diver, end: Point, obstacles: Box[], floor: number) {
  const edge = EDGE - RADIUS, margin = RADIUS - 0.045;
  const clear = (a: Point, b: Point) => !blocked(a, b, obstacles, margin);
  if (clear(d, end)) return end;
  const nodes: Point[] = [d, end];
  for (const p of obstacles) {
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const q = point(p, x * (p.hx + RADIUS + 0.1), y * (p.hy + RADIUS + 0.1));
      if (Math.abs(q.x) <= edge && q.y >= floor + RADIUS && q.y <= MOUTH + 0.1 &&
          !obstacles.some(b => b !== p && surface(b, q).distance < margin)) nodes.push(q);
    }
  }
  const scores = nodes.map(() => Infinity), seen = new Set<number>();
  const first = [0];
  scores[0] = 0;
  let closest = 0;
  for (let step = 0; step < nodes.length; step++) {
    let n = -1, cost = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (seen.has(i)) continue;
      const estimate = scores[i] + length(nodes[i], end);
      if (estimate < cost) { cost = estimate; n = i; }
    }
    if (n < 0) break;
    if (n === 1) return nodes[first[n]];
    seen.add(n);
    if (length(nodes[n], end) < length(nodes[closest], end)) closest = n;
    for (let i = 1; i < nodes.length; i++) {
      if (seen.has(i)) continue;
      const estimate = scores[n] + length(nodes[n], nodes[i]);
      if (estimate >= scores[i] || !clear(nodes[n], nodes[i])) continue;
      scores[i] = estimate;
      first[i] = n === 0 ? i : first[n];
    }
  }
  return closest ? nodes[first[closest]] : end;
}

export function approach(d: Diver, b: Cargo, hand: number, s: Scene) {
  const p = cleat(b, hand);
  if (!big(b.kind)) return p;
  // A low end on the floor can only be reached from its flanks.
  const sign = hand ? 1 : -1;
  let result = p, min = Infinity;
  for (const [u, v] of [[sign * (b.hx + 0.42), 0], [sign * (b.hx - 0.13), b.hy + 0.39],
    [sign * (b.hx - 0.13), -b.hy - 0.39]]) {
    const q = point(b, u, v);
    const cost = length(d, q);
    if (cost < min && q.y < MOUTH + 0.1 && !s.walls.some(a => surface(a, q).distance < RADIUS)) {
      result = q; min = cost;
    }
  }
  // If a raised load stands on end, the ring itself can be 13 cm off
  // the seabed. Aiming the helmet at that point makes the visibility
  // graph drop the load and send the helper straight through its top.
  if (!Number.isFinite(min) && p.y < s.floor + RADIUS) {
    for (const v of [b.hy + 0.44, -b.hy - 0.44]) {
      const q = point(b, sign * (b.hx - 0.13), v);
      q.y = Math.max(q.y, s.floor + RADIUS + 0.09);
      const cost = length(d, q);
      if (cost < min && surface(b,q).distance > RADIUS && !blocked(q,p,s.walls) &&
          !s.walls.some(a => surface(a,q).distance < RADIUS)) {
        result = q; min = cost;
      }
    }
  }
  return result;
}

export function seek(w: World, s: Scene, d: Diver, p: Point, destination?: Cargo, speed = 1): Order {
  const goal = { x: clamp(p.x, RADIUS - EDGE, EDGE - RADIUS), y: clamp(p.y, s.floor + RADIUS, MOUTH + 0.1) };
  // Drop the boundary walls and objects containing a desired contact point.
  const obstacles: Box[] = s.walls.slice(3);
  for (const b of w.cargo) {
    if (b === destination || surface(b, goal).distance < RADIUS || w.tick - b.born < 20) continue;
    if (b.round && surface(b, d).distance <= RADIUS + 0.1) continue;
    obstacles.push(b);
  }
  const target = waypoint(d, goal, obstacles, s.floor);
  const c = water(s, d.x, d.y);
  const v = normalize((target.x - d.x - d.vx * 0.069) * 2.5 / speed,
    (target.y - d.y - d.vy * 0.069) * 2.5 / speed);
  return normalize(v.x * speed - c.x * 0.16, v.y * speed - c.y * 0.21);
}

/** The half-gap is 85 cm. With less than 22 cm to spare on either side
 * a sideways drift or a few degrees of tilt can wedge a tall cabinet.
 * Honour a partner's turn once its upper corner is inside the doorway. */
export function preferWing(b: Cargo) {
  return big(b.kind) && b.hy + 0.22 > 0.85 &&
    !(Math.abs(b.x) < 1.4 && b.y + span(b, 0, 1) > 3.81);
}

/** Candidate vertical channels excluding the angular swept width of the cargo. */
export function channel(w: World, s: Scene, b: Cargo) {
  const net = closestNet(s.nets, b.x);
  const rx = span(b, 1, 0), ry = span(b, 0, 1);
  const walls = s.walls.slice(3).filter(p => b.y - ry < p.y + span(p, 0, 1) - 0.05 &&
    b.y + ry < p.y + span(p, 0, 1) + 0.2 && b.y + ry > p.y - span(p, 0, 1) - 4.1);
  if (w.leg === 2 && !w.lesson && b.y - ry < 4.12 && preferWing(b)) {
    // Line up below the balcony. On the side with a deep shelf first
    // clear its inside lip, then take whichever shaft is still nearer.
    const clear = -s.sign * w.route;
    const shelf = s.floor * 0.51 + 0.25;
    if (b.y < shelf && b.x * clear < -3.1) return -3.5 * clear;
    const side = b.y > shelf && Math.abs(b.x) > 0.72 ? Math.sign(b.x) : clear;
    return side * (5.46 + rx);
  }
  // Take a light find around the balcony when someone is already
  // turning a large piece through the centre. Either side stays open.
  if (w.leg === 2 && !w.lesson && !big(b.kind) && b.y > -4.25 && b.y < 3.35 &&
      w.cargo.some(o=>big(o.kind)&&Math.abs(o.x)<1.9&&o.y>1.45&&o.y<4.2)) {
    const side = Math.abs(b.x)>.5 ? Math.sign(b.x) : b.id%2 ? 1 : -1;
    return side*5.82;
  }
  if (!walls.length) return net;
  if (w.leg === 2 && !w.lesson && Math.abs(b.x) < 2.35 && b.y > 0) return 0;
  const options = [net, b.x, 0];
  for (const p of walls) {
    const r = (p.style === 'wheel' ? p.hx : span(p, 1, 0)) + rx + 0.3;
    options.push(p.x - r, p.x + r);
  }
  let best = net, min = Infinity;
  for (const x of options) {
    if (Math.abs(x) > EDGE - rx) continue;
    const cost = Math.abs(x - b.x) * 0.95 + Math.abs(net - x) * 0.76;
    if (cost >= min || walls.some(p => Math.abs(x - p.x) <
      (p.style === 'wheel' ? p.hx : span(p, 1, 0)) + rx + 0.11)) continue;
    min = cost;
    best = x;
  }
  return best;
}

/** Stage at the outside shoulder, meet the moving hull, then kick through contact.
 * Steering never moves a body directly. */
export function guide(w: World, s: Scene, d: Diver, b: Cargo, follower = false) {
  const net = closestNet(s.nets, b.x);
  const x = channel(w, s, b);
  const err = x - b.x - b.vx * 0.62;
  const port = x === net && !s.walls.some(p => p.style !== 'pier' && p.y > b.y && Math.abs(b.x - p.x) < p.hx + b.hx);
  const delta = Math.abs(err), sign = err > 0 ? 1 : -1;
  if (delta < (port ? 0.78 : 0.245) || follower) {
    // The second diver heads for the receiving side while the first pushes.
    const dest = { x: b.x + (follower ? sign : -sign) * (span(b, 1, 0) + 0.78), y: b.y + (follower ? 1.35 : 0.35) };
    return seek(w, s, d, dest, b, 0.72);
  }
  const r = span(b, 1, 0), high = span(b, 0, 1);
  const pad = Math.min(0.55, Math.max(0, b.vy * 0.22));
  const shoulder = { x: b.x - sign * (r + 0.43), y: b.y + pad };
  const above = Math.abs(d.y - b.y);
  const side = sign * (b.x - d.x);
  const edge = surface(b, d);
  if (side < 0.1 || (above > high + 0.2 && side < r - 0.1)) return seek(w, s, d, shoulder);
  // The axis-aligned span can end far outside a rotated object's face.
  // Once lined up, close the remaining distance before spending a stroke.
  if (edge.distance > 0.62 && side < r + 0.56 && above < 0.4) {
    return seek(w,s,d,{x:b.x,y:shoulder.y},b);
  }
  if (above > Math.min(high * 0.65 + 0.1, 0.49) || edge.distance > 0.62) return seek(w, s, d, shoulder, b);
  const y = clamp((b.y - d.y) * 2.65 + b.vy * 0.38, -0.75, 0.75);
  const kick = delta > (big(b.kind) ? 1.65 : 2.25) && b.vx * sign < 1.8 && edge.distance < 0.49;
  return { ...normalize(sign, y), stroke: kick && !d.cooldown };
}
