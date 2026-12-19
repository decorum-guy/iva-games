import {
  angle,
  at,
  city,
  clamp,
  dist,
  HALF,
  mix,
  offset,
  project,
  relative,
  segments,
  tracks,
  water,
  type Path,
  type Point,
  type Pose,
  type Sample,
} from './roads';

export const H = 1 / 120;
// Torque at 0, 25, 50, 75 and 100% of the rev limit. Overall ratios include final drive.
export const specs = [
  {
    name: 'Vela',
    mass: 1210,
    limit: 8100,
    torque: [150, 255, 340, 358, 311],
    ratios: [14, 9.1, 6.4, 5, 4.1, 3.65],
    grip: 18.9,
    stop: 15.2,
    drag: 0.58,
    base: 2.5,
    width: 1.86,
    length: 4.08,
  },
  {
    name: 'Grom',
    mass: 1540,
    limit: 6900,
    torque: [340, 480, 580, 600, 458],
    ratios: [10.5, 7.4, 5.3, 4, 3.21, 2.91],
    grip: 17.45,
    stop: 14.7,
    drag: 0.62,
    base: 2.84,
    width: 2.04,
    length: 4.73,
  },
  {
    name: 'Sirin',
    mass: 1690,
    limit: 9000,
    torque: [215, 347, 458, 546, 484],
    ratios: [13, 9.6, 7.5, 6, 4.95, 4.24, 3.42],
    grip: 17.35,
    stop: 13.9,
    drag: 0.53,
    base: 2.73,
    width: 2.01,
    length: 4.63,
  },
];
export const drivers = ['', 'Mira', 'Yan', 'Lio', 'Vera', 'Nox', 'Ada'];
export const bottle = 2.45;
export type Tap = 'boost' | 'down' | 'up';
export type Input = {
  gas: boolean;
  brake: boolean;
  turn: number;
  handbrake?: boolean;
  nitro: boolean;
  // A discrete command survives even a complete press and release between frames.
  tap?: Tap;
};
export const idle: Input = { gas: false, brake: false, turn: 0, nitro: false };
export type Mode = 'race' | 'free' | 'lesson';
export const car = (id: number, model: number, p: Sample) => ({
  ...p,
  id,
  model,
  road: city.nearest(p).hit,
  d: 0,
  v: 0,
  yaw: 0,
  steer: 0,
  slip: 0,
  side: 0,
  spin: 0,
  rearSpin: 0,
  lock: 0,
  handbrake: false,
  gearHold: 0,
  engineDrag: 0,
  blip: 0,
  pending: 0,
  notice: '' as '' | 'empty' | 'lower' | 'higher' | 'first' | 'last' | 'braking' | 'off',
  noticeTime: 0,
  pitch: 0,
  roll: 0,
  load: 0,
  rpm: 950,
  gear: 1,
  shift: 0,
  brake: false,
  wet: [0, 0, 0, 0],
  hit: 0,
  hits: 0,
  rub: 0,
  charge: 1,
  boost: 0,
  reserve: 0,
  used: 0,
  latch: false,
  gate: 0,
  finish: 0,
  split: 0,
  lane: 0,
  decision: 0,
  wait: 0,
  stuck: 0,
  ghost: 0,
  wrong: false,
  pass: 0,
});
export type Car = ReturnType<typeof car>;
export function create(index = 0, model = 0, level = 1, mode: Mode = 'race', seed = 7) {
  const route = tracks[index],
    r = route.line;
  const grid = Array.from({ length: mode === 'race' ? 7 : 1 }, (_, i) => {
    const slot = i === 0 ? 5 : i === 6 ? 6 : i - 1;
    const p = at(r, 42 - 7 * slot, mode === 'race' ? (slot % 2 ? 2 : -2) : 0);
    const c = car(i, i ? (i + seed) % 3 : model, p);
    c.wait = i ? [0.55, 0.28, 0.13][level] + 0.3 * noise(seed + i) : 0;
    return c;
  });
  const gates: Sample[] = [];
  for (let s = 80; s < r.length - 45; s += 96) gates.push(at(r, s));
  for (let i = 1; i <= route.laps; i++) gates.push(at(r, route.lap.length * i));
  gates.sort((a, b) => a.s - b.s);
  const items = [162, 0.31 * r.length, 0.54 * r.length, 0.79 * r.length].map((s, i) => ({
    ...at(r, s, i % 2 ? 5.35 : -5.35),
    owner: -1,
  }));
  const all = segments(r),
    windows = gates.map((g) => all.filter((e) => e.w.s > g.s - 238 && e.v.s < g.s + 55));
  return {
    grid,
    gates,
    items,
    route,
    index,
    level,
    mode,
    seed,
    time: 0,
    count: mode === 'race' ? 3 : 0,
    windows,
    goal: null as Sample | null,
    nav: null as Path | null,
    reroute: 0,
    arrived: false,
  };
}
export type Race = ReturnType<typeof create>;
const noise = (n: number) => Math.sin(n * 856.74) * 0.5 + 0.5;
export function order(r: Race) {
  return [...r.grid].sort((a, b) =>
    a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.gate - a.gate || b.s - a.s,
  );
}
export const tied = (a: Car, b: Car) =>
  !!a.finish && !!b.finish && Math.round(a.finish * 1000) === Math.round(b.finish * 1000);
export function place(r: Race, c: Car) {
  return order(r).findIndex((v) => v === c || tied(c, v)) + 1;
}
export function crossing(p: Point, q: Point, g: Pose, w = HALF) {
  const u = relative(g, p),
    v = relative(g, q);
  if (u.s >= 0 || v.s < 0 || dist(p, q) > 2) return null;
  const f = -u.s / (v.s - u.s);
  return Math.abs(mix(u.d, v.d, f)) <= w && Math.abs(mix(p.y, q.y, f) - g.y) < 2 ? f : null;
}
export function recover(r: Race, c: Car) {
  const g = r.gates[c.gate - 1];
  const s = Math.max(0, Math.min(c.s, g ? g.s - 7 : 2));
  const road = c.road;
  const p =
    r.mode === 'free'
      ? { ...road, a: road.a + (Math.cos(c.a - road.a) < 0 ? Math.PI : 0) }
      : at(r.route.line, s);
  const fresh = car(c.id, c.model, p);
  Object.assign(c, fresh, {
    gate: r.mode === 'free' ? 0 : r.gates.filter((v) => v.s < s).length,
    hits: c.hits,
    charge: c.charge,
    reserve: c.boost || c.reserve,
    used: c.used,
    latch: c.latch,
    ghost: 1.4,
  });
  r.reroute = 0;
}
export function wheel(c: Car, i: number) {
  const spec = specs[c.model],
    l = ((i < 2 ? 1 : -1) * spec.base) / 2,
    d = (i % 2 ? 1 : -1) * spec.width * 0.408;
  const v = offset(c, l, d),
    p = city.nearest(v);
  return { ...v, y: p.hit.y, wet: water(p.hit, p.d), l, d };
}
// A valve can be closed mid-bottle. Opening it again always uses that
// bottle first. Store seconds rather than rescaling a charge on each tap.
export const inventory = (c: Car) => c.charge + Number(!!(c.boost || c.reserve));
function notify(c: Car, name: Car['notice']) {
  c.notice = name;
  c.noticeTime = 0.94;
}
function valve(c: Car, i: Input) {
  const toggle = i.tap === 'boost' || (i.nitro && !c.latch);
  c.latch = i.nitro;
  if (c.boost && (toggle || c.brake || (i.tap === 'down' && !i.gas))) {
    c.reserve = c.boost;
    c.boost = 0;
    notify(c, 'off');
  } else if (toggle) {
    if (c.brake) notify(c, 'braking');
    else if (c.reserve || c.charge) {
      if (!c.reserve) {
        c.charge--;
        c.used++;
      }
      c.boost = c.reserve || bottle;
      c.reserve = 0;
      c.noticeTime = 0;
    } else notify(c, 'empty');
  }
  c.boost = c.boost <= H + 1e-9 ? 0 : c.boost - H;
}
const wheelRPM = (ratio: number, v: number) => 28.1 * ratio * v;
export function downshiftSpeed(c: Car) {
  const spec = specs[c.model];
  return c.gear > 1 ? Math.floor((3.6 * spec.limit * 0.984) / wheelRPM(spec.ratios[c.gear - 2], 1)) : 0;
}
function gearbox(c: Car, i: Input) {
  const spec = specs[c.model],
    ratios = spec.ratios;
  const rpmAt = (gear: number) => wheelRPM(ratios[gear - 1], c.v);
  c.shift = Math.max(0, c.shift - H);
  c.gearHold = Math.max(0, c.gearHold - H);
  c.blip = Math.max(0, c.blip - H);
  // A held paddle never runs through the box. One early downshift can
  // wait briefly under deceleration for a safe shaft speed.
  if (i.tap === 'down' || i.tap === 'up') {
    c.pending = i.tap === 'down' ? -1 : 0.32;
    c.noticeTime = 0;
  }
  if (c.shift) return;
  const shift = (dir: number, manual: boolean) => {
    c.gear += dir;
    c.shift = dir > 0 ? 0.19 : 0.13;
    if (dir < 0) c.blip = 0.13;
    c.gearHold = manual ? 4.5 : 0;
    c.noticeTime = 0;
    c.pending = 0;
  };
  if (c.pending) {
    const dir = Math.sign(c.pending);
    const target = c.gear + dir;
    if (target < 1 || target > ratios.length) notify(c, dir < 0 ? 'first' : 'last');
    else if (dir < 0 && rpmAt(target) > spec.limit * 0.984) {
      if ((!i.gas || c.brake) && c.pending < -H) {
        c.pending += H;
        return;
      }
      notify(c, 'lower');
    } else if (dir > 0 && rpmAt(target) < 1450) notify(c, 'higher');
    else {
      shift(dir, true);
      return;
    }
    c.pending = 0;
  }
  // Release the temporary manual selection at the rev limit or before a stall.
  if (
    c.gear < ratios.length &&
    c.rpm > spec.limit * 0.953 &&
    ((i.gas && !c.brake) || rpmAt(c.gear) >= spec.limit)
  ) {
    shift(1, false);
  } else if (c.gear > 1 && (rpmAt(c.gear) < 1280 || (!c.gearHold && rpmAt(c.gear - 1) < spec.limit * 0.81))) {
    shift(-1, false);
  }
}
export function engine(c: Car, i: Input, wet: number, slope: number) {
  const spec = specs[c.model],
    v = c.v;
  c.noticeTime = Math.max(0, c.noticeTime - H);
  c.handbrake = !!i.handbrake;
  c.brake = i.brake || c.handbrake;
  valve(c, i);
  gearbox(c, i);
  const gearing = spec.ratios;
  const ratio = gearing[c.gear - 1];
  const clutch = 1 - clamp(c.shift * 11);
  c.lock = mix(c.lock, +c.handbrake, H * (c.handbrake ? 22 : 9));
  c.load = mix(c.load, Number(i.gas && !c.brake) * clutch, H * 34);
  const matched = wheelRPM(ratio, v);
  const revTarget = mix(matched, 950, c.lock) + c.blip * 1800;
  c.rpm = mix(c.rpm, clamp(Math.max(950 + c.load * 1950, revTarget), 950, spec.limit), H * 24);
  const pct = (c.rpm / spec.limit) * 4,
    k = Math.min(3, Math.floor(pct));
  const torque = mix(spec.torque[k], spec.torque[k + 1], pct - k);
  const force = (c.load * torque * ratio * 0.91) / 0.34 / spec.mass;
  const traction = [8.4, 10.4, 8.1][c.model] * (1 - 0.23 * wet - 0.14 * Math.abs(c.steer));
  // Closed-throttle pumping and friction torque act through the engaged
  // ratio at the driven axle. The clutch opens during a shift, at a crawl
  // and when locking the rear wheels. Brakes share the tyre budget.
  const rpm = c.rpm / spec.limit;
  const resistingTorque = spec.torque[3] * (0.082 + 0.4 * rpm * rpm);
  c.engineDrag =
    ((resistingTorque * ratio * 0.91) / (0.34 * spec.mass)) *
    (1 - c.load) *
    clutch *
    (1 - c.lock) *
    clamp((matched - 920) / 780);
  const adhesion = 1 - 0.23 * wet;
  const service = i.brake ? spec.stop * adhesion : 0;
  const rear = c.lock * (5.8 - 1.2 * wet);
  const decel = Math.min(spec.stop * 1.14 * adhesion, service + c.engineDrag + rear * (i.brake ? 0.09 : 1));
  const acc =
    (c.brake ? 0 : Math.min(traction, force) * (1 - c.lock)) +
    (c.boost ? 8.8 : 0) -
    0.24 -
    (spec.drag * v * v) / spec.mass -
    decel -
    9.81 * slope;
  c.v = clamp(
    v + H * acc,
    0,
    spec.limit / (28.1 * gearing.at(-1)!) +
      (c.boost ? 12 : Math.max(0, v - spec.limit / (28.1 * gearing.at(-1)!) - H * 4)),
  );
  c.spin += (H * v) / 0.339;
  c.rearSpin += (H * v * (1 - c.lock)) / 0.339;
  c.pitch = mix(c.pitch, acc * 0.002, H * 8);
  return force - traction;
}
function move(c: Car, i: Input) {
  const p = c.road,
    r = city.roads[p.id],
    v = c.v;
  const align = Math.cos(c.a - p.a),
    dir = Math.sign(align) || 1;
  const slope = ((at(r, p.u + 2).y - at(r, p.u - 2).y) * dir) / 4;
  for (let j = 0; j < 4; j++) c.wet[j] = wheel(c, j).wet;
  const wet = c.wet.reduce((a, b) => a + b, 0) / 4;
  c.steer = mix(c.steer, i.turn, H * (i.turn ? 10 : 16));
  const excess = engine(c, i, wet, slope);
  const spec = specs[c.model],
    grip = spec.grip * (1 - 0.24 * wet) * (1 - 0.11 * Math.max(0, c.load - 0.75) * 4);
  const limit = Math.min(v * (0.21 + 0.13 * clamp((11 - v) / 4)), 1.96, grip / Math.max(1, v));
  const ahead = at(r, p.u + dir * (4 + v * 0.24));
  const error = angle(ahead.a + (dir < 0 ? Math.PI : 0) - c.a);
  const assist =
    clamp((v - 6) / 10) *
    clamp(1.18 - v * 0.008, 0.45, 1) *
    clamp((Math.abs(align) - 0.65) * 4) *
    (i.turn ? 0.46 : 1);
  // A brief rear lock lets the body rotate into the corner before the
  // velocity vector catches up. At low speed it just holds the car still.
  const skid = c.lock * clamp((v - 3) / 8) * (1 + wet * 0.22);
  const demand =
    c.steer * limit * (1.09 + skid * 0.68) + assist * (1 - 0.86 * skid) * clamp(error * 3, -limit, limit);
  const yawLimit = Math.min(2.15, limit * (1 + skid * 0.82));
  c.yaw = mix(c.yaw, clamp(demand, -yawLimit, yawLimit), H * (12 - (spec.base - 2.5) * 8));
  c.a = angle(c.a + c.yaw * H);
  c.roll = mix(c.roll, c.yaw * v * (1 - 0.46 * skid) * 0.0036, H * 8);
  c.slip = clamp(((Math.abs(c.yaw) * v) / grip) * 1.55 - 0.84 + Math.max(excess, 0) * 0.084);
  c.slip = Math.max(c.slip, c.lock * clamp(v / 7));
  const slide = -c.yaw * v * (0.054 + 0.07 * c.slip + skid * 0.19);
  c.side = mix(c.side, clamp(slide, -v * 0.68, v * 0.68), H * (10 - 3 * wet - 3 * skid));
  c.side = clamp(c.side, -v * 0.78, v * 0.78);
  const next = offset(c, v * H, c.side * H);
  c.x = next.x;
  c.z = next.z;
  c.hit = Math.max(0, c.hit - H * 3);
  c.rub = Math.max(0, c.rub - H);
  c.ghost = Math.max(0, c.ghost - H);
}
function impact(c: Car, power: number) {
  if (!c.rub && power > 0.6) {
    c.hits++;
    c.hit = clamp(power / 7);
  }
  c.rub = 0.16;
}
function wall(c: Car) {
  const { hit: p, d } = city.nearest(c);
  c.road = p;
  c.y = p.y;
  c.d = d;
  const dir = Math.cos(c.a - p.a) < 0 ? -1 : 1,
    a = p.a + (dir < 0 ? Math.PI : 0);
  const yaw = angle(c.a - a),
    side = Math.sign(d) * dir,
    spec = specs[c.model];
  const limit = HALF - 0.5 * (spec.width * Math.abs(Math.cos(yaw)) + spec.length * Math.abs(Math.sin(yaw)));
  // At a T junction the closest point may be the end cap of a road.
  if (dist(c, p) > limit + 0.01 && Math.abs(d) <= limit) {
    const f = limit / dist(c, p);
    c.x = mix(p.x, c.x, f);
    c.z = mix(p.z, c.z, f);
    impact(c, c.v);
    c.v *= 0.42;
    c.a = a;
    c.side = 0;
  } else if (Math.abs(d) > limit) {
    const f = offset(p, 0, Math.sign(d) * limit);
    c.x = f.x;
    c.z = f.z;
    const speed = (Math.sin(yaw) * c.v + Math.cos(yaw) * c.side) * side;
    if (speed > 0) {
      impact(c, speed);
      c.v = Math.max(0, c.v - Math.max(speed * 0.87, c.v * 0.27) - H * 3);
      c.side = -side * Math.min(2, speed * 0.2);
      c.a = angle(a - side * 0.088);
      c.yaw *= 0.28;
    }
  }
}
// Capsules with three overlapping contact discs along each chassis.
export function contact(a: Car, b: Car) {
  if (a.ghost || b.ghost || a.finish || b.finish || Math.abs(a.y - b.y) > 1.6 || dist(a, b) > 5.4) return;
  const sa = specs[a.model],
    sb = specs[b.model],
    width = (sa.width + sb.width) / 2;
  let min = width,
    x = 0,
    z = 0;
  for (const i of [-0.5, 0, 0.5])
    for (const j of [-0.5, 0, 0.5]) {
      const u = offset(a, i * (sa.length - sa.width)),
        v = offset(b, j * (sb.length - sb.width)),
        d = dist(u, v);
      if (d < min) {
        min = d;
        x = (v.x - u.x) / (d || 1);
        z = (v.z - u.z) / (d || 1);
      }
    }
  if (min >= width) return;
  if (!min) x = 1;
  const va = offset(a, a.v, a.side),
    vb = offset(b, b.v, b.side);
  const closing = (va.x - a.x - vb.x + b.x) * x + (va.z - a.z - vb.z + b.z) * z;
  function push(c: Car, f: number) {
    const k = (width - min + 0.0001) * f;
    c.x += x * k;
    c.z += z * k;
    if (closing <= 0) return;
    const dv = 1.08 * closing * f;
    c.v = Math.max(0, c.v + dv * (x * Math.sin(c.a) + z * Math.cos(c.a)));
    c.side += dv * (x * Math.cos(c.a) - z * Math.sin(c.a));
    impact(c, closing);
  }
  push(a, -sb.mass / (sa.mass + sb.mass));
  push(b, sa.mass / (sa.mass + sb.mass));
}
function progress(r: Race, c: Car, prev: Point) {
  const g = r.gates[c.gate];
  if (!g) return;
  const f = crossing(prev, c, g);
  if (f !== null) {
    c.gate++;
    c.split = r.time + f * H;
    if (c.gate === r.gates.length) {
      c.finish = c.split;
      c.s = g.s;
      return;
    }
  }
  const last = r.gates[c.gate - 1]?.s ?? 0,
    next = r.gates[c.gate].s;
  const near = project(c, r.windows[c.gate]);
  c.s = clamp(near.hit.s, Math.max(0, last - 145), next - 0.01);
  c.wrong = near.error > HALF + 1 || near.hit.s > next + 2 || Math.cos(c.a - near.hit.a) < -0.15;
}
export function collect(r: Race, prev: Point[]) {
  for (const item of r.items) {
    if (item.owner >= 0) continue;
    let first = Infinity,
      winner: Car | undefined;
    for (const c of r.grid) {
      if (inventory(c) >= 3 || c.ghost || c.finish) continue;
      const p = prev[c.id];
      if (dist(c, item) > 3 || Math.abs(item.y - c.y) > 2) continue;
      // First intersection with the pickup disc, in either direction.
      const x = p.x - item.x,
        z = p.z - item.z,
        u = c.x - p.x,
        v = c.z - p.z;
      const a = u * u + v * v,
        b = x * u + z * v,
        d = x * x + z * z - 1.66 ** 2;
      if (d < 0 || a === 0 || b * b < a * d) continue;
      const f = (-b - Math.sqrt(b * b - a * d)) / a;
      if (f < 0 || f > 1) continue;
      const priority = (id: number) => (id + r.seed) % r.grid.length;
      if (f < first || (f === first && winner && priority(c.id) < priority(winner.id))) {
        winner = c;
        first = f;
      }
    }
    if (winner) {
      winner.charge++;
      item.owner = winner.id;
    }
  }
}
const curvature = (p: Path, s: number) => angle(at(p, s + 10).a - at(p, s - 10).a) / 20;
const bends = tracks.map((t) =>
  Array.from({ length: Math.ceil(t.line.length / 5) }, (_, i) => curvature(t.line, i * 5)),
);
// Look through the apex, reserve braking distance, choose a clear lane.
export function pilot(r: Race, c: Car): Input {
  const { line } = r.route,
    v = c.v,
    style = c.id % 4,
    level = r.level;
  if (r.time < c.wait) return idle;
  const spec = specs[c.model],
    skill = [0.71, 0.85, 0.972][level];
  const drift = noise(Math.floor(c.s / 207) + r.seed * 37 + c.id * 51);
  const pace = skill + (drift - 0.5) * (0.18 - level * 0.058) + 0.008 * (style - 2);
  let target = 110 * pace;
  const grip = spec.grip * pace * 0.72;
  for (let j = 0; j <= 295; j += 5) {
    const curve = bends[r.index][Math.floor((c.s + j) / 5)] || 0;
    if (Math.abs(curve) < 0.00015) continue;
    target = Math.min(
      target,
      Math.sqrt(
        grip / Math.abs(curve) + 2 * spec.stop * (style === 1 ? 0.85 : 0.74) * pace * Math.max(0, j - 8),
      ),
    );
  }
  target = Math.min(target, [45, 58, 83][level] * (0.94 + spec.limit / 125000) + style);
  if (r.time > c.decision) {
    const bend = curvature(line, c.s + v * 0.63);
    const normal = clamp(bend * 190, -2.9, 2.9) + (style - 1.5) * 0.96 + (drift - 0.5) * (3 - level);
    const item = r.items.find((p) => p.owner < 0 && p.s > c.s - 4 && p.s < c.s + Math.max(53, v * 2.3));
    const goal =
      item && inventory(c) < 3 && (style !== 2 || c.charge === 0)
        ? relative(at(line, item.s), item).d
        : normal;
    // Set up on the inside before the road forks. Avoid shadowing a
    // car on a parallel exit that is no longer on the course.
    const fork = r.index === 2 && Math.abs((c.s % r.route.lap.length) - 1030) < 105;
    const lanes = [-5, -2.55, 0, 2.55, 5];
    const costs = lanes.map(
      (l) => Math.abs(l - (fork ? 3 : goal)) * (fork ? 2 : 0.69) + Math.abs(l - c.lane) * 0.43,
    );
    let blocked = false;
    for (const other of r.grid) {
      if (other === c || other.wrong || other.finish || other.ghost || Math.abs(other.s - c.s) > 48) continue;
      const gap = other.s - c.s,
        lat = relative(at(line, other.s), other).d;
      for (let j = 0; j < lanes.length; j++) {
        const delta = Math.abs(lanes[j] - lat);
        if (gap >= -5 && gap < Math.max(17, v * 0.62 + (v - other.v) * 1.3) && delta < 2.52) {
          costs[j] += gap < 7 ? 22 : 10;
          if (Math.abs(lat - c.lane) < 2.4) blocked = true;
        } else if (gap < -7 && gap > -20 && style === 1) costs[j] += 0.23 * delta;
      }
    }
    const lane = lanes[costs.indexOf(Math.min(...costs))];
    if (blocked && lane !== c.lane) c.pass++;
    c.lane = lane;
    c.decision = r.time + [0.41, 0.24, 0.115][level] * (1 + 0.3 * drift);
  }
  const aim = at(line, Math.min(line.length, c.s + Math.max(7, v * 0.56)), c.lane);
  const e = relative(c, aim);
  const turn = clamp(
    (Math.atan2(e.d, Math.max(1, e.s)) * 2.9) / Math.max(0.18, Math.min(1.96, grip / Math.max(1, v))),
    -1,
    1,
  );
  for (const o of r.grid) {
    if (o === c || o.finish || o.ghost) continue;
    const q = relative(c, o);
    if (q.s > 3 && q.s < 10 + Math.max(0, v - o.v) * 0.75 && Math.abs(q.d) < 2)
      target = Math.min(target, Math.max(5, o.v - 1));
  }
  const nitro =
    (c.charge > 0 || c.reserve > 0) &&
    !c.boost &&
    v > 12 + style * 4 &&
    target > v + (style === 2 ? 22 : 12) &&
    Math.abs(turn) < 0.46;
  return { turn, gas: v < target, brake: v > target + 1.6, nitro };
}
export function tick(r: Race, input: Input) {
  if (r.count > 0) {
    r.count = r.count <= H + 1e-9 ? 0 : r.count - H;
    return;
  }
  const prev = r.grid.map(({ x, z, y }) => ({ x, z, y }));
  const actions = r.grid.map((c) => (c.id ? pilot(r, c) : input));
  for (const c of r.grid) if (!c.finish) move(c, actions[c.id]);
  for (let pass = 0; pass < 2; pass++) {
    for (const c of r.grid) for (let j = c.id + 1; j < r.grid.length; j++) contact(c, r.grid[j]);
    for (const c of r.grid) if (!c.finish) wall(c);
  }
  collect(r, prev);
  for (const c of r.grid) {
    if (c.finish) continue;
    if (r.mode !== 'free') progress(r, c, prev[c.id]);
    if (c.id) {
      c.stuck = c.wrong || c.v < 1.5 ? c.stuck + H : 0;
      if (!c.finish && c.stuck > 2.8) recover(r, c);
    }
  }
  if (r.mode === 'free' && r.goal) {
    const c = r.grid[0];
    if (dist(c, r.goal) < 9 && Math.abs(c.y - r.goal.y) < 3) {
      r.arrived = true;
      r.nav = r.goal = null;
    } else if (r.time >= r.reroute) {
      r.nav = city.navigate(c.road, r.goal);
      r.reroute = r.time + 0.25;
    }
  }
  r.time += H;
}
