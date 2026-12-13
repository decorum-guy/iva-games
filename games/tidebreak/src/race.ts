import { pack, stations, tickPower, protectedBy, barge, cross, size, type Power, type Peel } from './powers';
export const LAP = 4480,
  LAPS = 2,
  LENGTH = LAP * LAPS;
export const lapAt = (s: number) => Math.min(LAPS, 1 + Math.floor(s / LAP));
export const numbers = ['07', '12', '99', '36', '58', '04'];
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const mix = (a: number, b: number, q: number) => a + (b - a) * q;
export const ease = (v: number) => {
  const a = clamp(v, 0, 1);
  return a * a * (3 - 2 * a);
};
export const hulls = [
  { name: 'HYDRA', base: 58.8, rudder: 21, response: 8, thrust: 1.27 },
  { name: 'MANTA', base: 56.2, rudder: 26.8, response: 11.5, thrust: 1.64 },
  { name: 'TITAN', base: 62.6, rudder: 16.5, response: 6, thrust: 1.02 },
  { name: 'VIPER', base: 60.7, rudder: 23, response: 7.3, thrust: 1.14 },
  { name: 'KITE', base: 56.9, rudder: 29, response: 13, thrust: 2.12 },
  { name: 'ORCA', base: 63.4, rudder: 17.6, response: 5.3, thrust: 0.94 },
];
export const NITRO = 22,
  SURGE = 7.2;
export const stormAt = (s: number, track = 0) =>
  track === 0 ? ease(((s % LAP) - 840) / 540) * (1 - ease(((s % LAP) - 2010) / 540)) : 0;
function path(s: number, track: number) {
  if (track === 3) return 77 * Math.sin(s * 0.0068) + 18 * Math.cos(s * 0.0142);
  if (track === 4) return 55 * Math.cos(s * 0.0071) + 48 * Math.sin(s * 0.0042) + 11 * Math.cos(s * 0.015);
  if (track === 5) return 104 * Math.sin(s * 0.0055) - 16 * Math.sin(s * 0.0134) + 19 * Math.sin(s * 0.008);
  if (track === 1)
    return 65 * Math.sin(s * 0.0064 + 0.52) - 19 * Math.sin(s * 0.0129 + 0.4) + 35 * Math.sin(s * 0.0031);
  if (track === 2)
    return 93 * Math.sin(s * 0.0053 - 0.81) - 27 * Math.cos(s * 0.0101 + 0.117) + 17 * Math.cos(s * 0.004);
  return 74 * Math.sin((s - 140) * 0.0042) + 27 * Math.sin(s * 0.0094) + 27 * Math.cos((s + 70) * 0.0032);
}
// Ease the last bend into a straight finish. Match the tangent on the next lap.
export function river(s: number, track = 0) {
  const d = ((s % LAP) + LAP) % LAP;
  if (d < 200) return path((d * d) / 400, track);
  if (d < 3680) return path(d - 100, track);
  const x = Math.min(1, (d - 3680) / 620);
  return mix(path(3580 + 620 * x * (1 - x / 2), track), path(0, track), ease(x));
}
export const yaw = (s: number, track = 0) => -Math.atan((river(s + 1, track) - river(s - 1, track)) * 0.5);
export const grid = [
  { id: 0, name: 'HYDRA', x: 0, pace: 1 },
  { id: 1, name: 'KAI', x: 9, pace: 0.944 },
  { id: 2, name: 'MORI', x: -10, pace: 0.927 },
  { id: 3, name: 'LEON', x: 2, pace: 0.957 },
  { id: 4, name: 'NOVA', x: -5, pace: 1.0 },
  { id: 5, name: 'AXEL', x: 7, pace: 0.918 },
];
export const jumps = [
  { s: 465, x: -3 },
  { s: 1115, x: 6 },
  { s: 1890, x: -7 },
  { s: 2425, x: 4 },
  { s: 3050, x: 0 },
];
export const charges = [
  { s: 153, x: 5 },
  { s: 292, x: -5 },
  { s: 724, x: 8 },
  { s: 915, x: -7 },
  { s: 1345, x: 8 },
  { s: 1592, x: -5 },
  { s: 1730, x: 6 },
  { s: 2176, x: -5 },
  { s: 2645, x: -8 },
  { s: 2828, x: 6 },
];
export const obstacles = [
  { s: 281, x: 7 },
  { s: 418, x: 10 },
  { s: 680, x: -4 },
  { s: 898, x: 5 },
  { s: 1093, x: -9 },
  { s: 1350, x: -8 },
  { s: 1560, x: 6 },
  { s: 1703, x: -9 },
  { s: 2010, x: 7 },
  { s: 2120, x: -9 },
  { s: 2283, x: 7 },
  { s: 2413, x: -10 },
  { s: 2630, x: 6 },
  { s: 2812, x: -6 },
  { s: 3000, x: 12 },
];
const markers = (values: number[][]) => values.map(([s, x]) => ({ s, x }));
const routes = [
  { name: 'NEO TOKYO', charges, jumps, obstacles },
  {
    name: 'SOLARA',
    charges: markers([
      [146, -7],
      [493, 6],
      [620, -7],
      [1040, 8],
      [1280, -6],
      [1710, -7],
      [1980, 5],
      [2340, -8],
      [2560, 6],
      [3000, -5],
    ]),
    jumps: markers([
      [316, -1],
      [808, -4],
      [1470, 7],
      [2160, 2],
      [2760, -1],
    ]),
    obstacles: markers([
      [290, 10],
      [457, -8],
      [608, 7],
      [785, 8],
      [1005, -5],
      [1170, 9],
      [1280, 8],
      [1455, -7],
      [1690, 6],
      [1945, -9],
      [2140, -10],
      [2310, 7],
      [2540, -7],
      [2740, 11],
      [2990, 9],
    ]),
  },
  {
    name: 'BOREALIS',
    charges: markers([
      [165, 6],
      [390, -7],
      [806, 5],
      [987, -8],
      [1390, 7],
      [1550, -7],
      [2025, -6],
      [2225, 6],
      [2670, 7],
      [2860, -6],
    ]),
    jumps: markers([
      [588, 4],
      [1190, -3],
      [1800, 6],
      [2420, -6],
      [3020, 3],
    ]),
    obstacles: markers([
      [367, 8],
      [562, -7],
      [780, -9],
      [970, 6],
      [1155, 10],
      [1372, -7],
      [1540, 8],
      [1775, -8],
      [2000, 7],
      [2195, -7],
      [2402, 7],
      [2610, -9],
      [2682, -7],
      [2840, 8],
      [2995, -8],
    ]),
  },
];
// A single lap is drawn once. Simulation and scoring always use absolute metres.
const mirrored = routes.map((route, i) => ({
  name: ['CALDERA', 'SAKURA', 'ORBIT'][i],
  charges: route.charges.map(({ s, x }) => ({
    s: s + 36 + Math.round(54 * Math.sin(s * 0.003 + i)),
    x: s < 250 ? 6 : s === 390 ? -7 : -x,
  })),
  jumps: route.jumps.map(({ s, x }) => ({ s: s + 36 + Math.round(54 * Math.sin(s * 0.003 + i)), x: -x })),
  obstacles: route.obstacles.map(({ s, x }) => ({
    s: s + 36 + Math.round(54 * Math.sin(s * 0.003 + i)),
    x: -x,
  })),
}));
export const courses = [...routes, ...mirrored].map((route, i) => {
  const side = i % 2 ? 1 : -1;
  function repeat(points: typeof jumps, tail: number[][]) {
    const lap = points.concat(markers(tail).map(({ s, x }) => ({ s: s + (i % 3) * 13, x: x * side })));
    return Array.from({ length: LAPS }, (_, k) => lap.map(({ s, x }) => ({ s: s + k * LAP, x }))).flat();
  }
  return {
    name: route.name,
    boxes: repeat(
      stations.map((s) => ({ s, x: 0 })),
      [],
    ).map((b) => b.s),
    charges: repeat(route.charges, [
      [3270, -6],
      [3640, 6],
      [3890, -7],
      [4250, 7],
    ]),
    jumps: repeat(route.jumps, [
      [3460, 4],
      [4070, -2],
    ]),
    obstacles: repeat(route.obstacles, [
      [3250, 8],
      [3430, -9],
      [3610, -7],
      [3840, 7],
      [4050, 11],
      [4220, -8],
    ]),
  };
});
export type Pilot = ReturnType<typeof pack> & {
  model?: number;
  paint?: string;
  id: number;
  s: number;
  x: number;
  vx: number;
  height: number;
  vy: number;
  speed: number;
  turbo: number;
  surge: number;
  finished: number;
  pitch: number;
  roll: number;
};
export type Effect =
  Power | 'pickup' | 'lap' | 'boost' | 'debris' | 'buoy' | 'lift' | 'splash' | 'wall' | 'rival' | 'finish';
export type Drive = { use?: number; axis: number; target: number | null; boost: boolean; throttle?: number };
export const initialDrive = (): Drive => ({ axis: 0, target: null, boost: false });
export function createRace(track = 0, hull = 0, seed = 0) {
  return {
    track,
    hull,
    seed,
    peels: [] as Peel[],
    racers: grid.map(({ id, x }): Pilot => ({
      id,
      ...pack(),
      s: id * 10,
      x,
      vx: 0,
      height: 0,
      vy: 0,
      speed: 0,
      turbo: 0,
      surge: 0,
      finished: 0,
      pitch: 0,
      roll: 0,
    })),
    time: 0,
    combo: 0,
    gates: 0,
    launches: 0,
    fuel: 0.58,
    hit: 0,
    bonus: 0,
    chain: 0,
    air: 0,
    lock: 0,
    boosting: false,
    broken: [] as number[],
    splits: [] as number[],
  };
}
export type Race = ReturnType<typeof createRace>;
export const rank = (race: Race) =>
  1 +
  race.racers
    .slice(1)
    .filter((cpu) =>
      cpu.finished
        ? !race.racers[0].finished || cpu.finished < race.racers[0].finished
        : cpu.s > race.racers[0].s,
    ).length;
export const rampLength = 19;
export const rampRise = 2.72;
export const rampHalfWidth = 5.32;
export const rampHeight = (distanceFromLip: number) =>
  rampRise * clamp(1 + distanceFromLip / rampLength, 0, 1);

type Driver = { state: Race; input: Drive; emit: (kind: Effect) => void; parked?: boolean };
function damage(driver: Driver, boat: Pilot, kind: Effect, penalty: number) {
  const r = driver.state;
  if (r.lock > 0 || protectedBy(boat)) return;
  r.hit = 1;
  r.lock = 0.56;
  boat.speed *= penalty;
  r.chain = 0;
  driver.emit(kind);
}
export function advance(r: Race, dt: number, input: Drive, emit: (s: Effect) => void) {
  simulate(r, dt, [{ state: r, input, emit }]);
}
// Only the solo grid has unoccupied seats. Online drivers share one physical
// field (including debris), each with an independent fuel gauge and timers.
export function simulate(world: Race, dt: number, drivers: Driver[]) {
  const { jumps, charges, obstacles, boxes } = courses[world.track];
  while (dt > 0 && (drivers.length > 1 || !world.racers[0].finished)) {
    const step = Math.min(1 / 90, dt);
    dt -= step;
    for (const { state } of drivers) state.time += step;
    for (let i = world.peels.length - 1; i >= 0; i--)
      if ((world.peels[i].life -= step) <= 0) world.peels.splice(i, 1);
    for (const boat of world.racers) {
      boat.surge = Math.max(0, boat.surge - step);
      const { id, s } = boat,
        driver = drivers[id],
        player = !!driver,
        profile = grid[id];
      if (boat.finished) {
        if (boat.s < LENGTH + 150) boat.s += boat.speed * step;
        continue;
      }
      if (driver?.parked) {
        boat.speed = boat.vx = boat.turbo = 0;
        continue;
      }
      const { state: r, input, emit } = driver ?? drivers[0];
      tickPower(world, boat, step, input.use, !player, emit);
      if (player) {
        r.hit = Math.max(0, r.hit - step * 2.7);
        r.lock -= step;
        r.bonus = Math.max(0, r.bonus - step);
        const boost =
          (input.boost && (input.throttle ?? 0) >= 0 && r.fuel > 0 && (r.boosting || r.fuel > 0.087)) ||
          r.bonus > 0 ||
          boat.active === 'pulse';
        if (boost && !r.boosting) emit('boost');
        r.boosting = boost;
        r.fuel = clamp(
          r.fuel + step * (boost ? (r.bonus > 0 || boat.active === 'pulse' ? 0 : -0.244) : 0.032),
          0,
          1,
        );
      }
      let target = input.target;
      let boosted = r.boosting;
      if (!player) {
        target =
          profile.x * 0.82 +
          4.52 * Math.sin(r.time * 0.69 + id * 13.41) +
          2 * Math.sin(s * 0.018 + id * 1.73);
        for (const m of obstacles)
          if (m.s > s && m.s - s < 63 && Math.abs(m.x - target) < 5) target = m.x - Math.sign(m.x) * 6.7;
        for (const j of jumps)
          if (j.s > s && j.s - s < 98 && Math.abs(j.x - target) < 7)
            target = mix(target, j.x, ease((98 - j.s + s) / 58));
        for (const m of charges)
          if (m.s > 250 && m.s > s && m.s - s < 105 && Math.abs(boat.x - m.x) < 2.95 * id) {
            target = mix(target, m.x, ease((105 - m.s + s) / 48));
          }
        for (const other of r.racers) {
          if (other === boat || other.finished) continue;
          const gap = other.s - s;
          if (gap > 0 && gap < 21 && Math.abs(other.x - target) < 4.87) {
            const sign = other.x > 12 ? -1 : other.x < -12 ? 1 : boat.x > other.x ? 1 : -1;
            target = other.x + sign * 5.45;
          }
        }
        boosted = boat.surge > 0 || Math.sin(r.time * 1.35 + id * 17) > 0.76;
      }
      if (boat.active === 'pulse') boosted = true;
      const steering =
        boat.stun > 0 ? 0 : target === null ? input.axis : clamp((target - boat.x) / 2.54, -1, 1);
      const bend = (yaw(s + 4, r.track) - yaw(s - 4, r.track)) / 8;
      boat.turbo = mix(boat.turbo, boosted ? 1 : 0, 1 - Math.exp(-7 * step));
      const hull = player ? hulls[r.hull] : hulls[id % hulls.length];
      const extra = boat.surge > 0;
      const gas = player && !boosted ? (input.throttle ?? 0) : 0;
      const wanted =
        (hull.base +
          (boat.active === 'pulse' ? 17 : boat.active === 'mega' ? 9 : 0) +
          NITRO * boat.turbo +
          (extra ? SURGE : 0)) *
          (player ? 1 : profile.pace) -
        Math.abs(steering) * 2.8 +
        (gas > 0 ? 2.5 : gas * 29);
      boat.speed = mix(
        boat.speed,
        boat.stun > 0 ? wanted * 0.54 : wanted,
        1 - Math.exp(-step * (extra ? 3.75 : boosted ? 1.99 : gas < 0 ? 3.3 : hull.thrust)),
      );
      const drift = clamp(bend * boat.speed * boat.speed * 0.145, -3.6, 3.6);
      boat.vx = mix(
        boat.vx,
        steering * hull.rudder + drift,
        1 - Math.exp(-step * (boat.height > 0.1 ? hull.response * 0.4 : hull.response)),
      );
      boat.x += boat.vx * step;
      if (Math.abs(boat.x) > 16.8) {
        if (player) damage(driver, boat, 'wall', 0.71);
        boat.x = Math.sign(boat.x) * 16.71;
        boat.vx *= -0.51;
      }
      boat.roll = mix(boat.roll, -boat.vx * 0.012 + bend * 14, 1 - Math.exp(-step * 5));
      boat.s += step * boat.speed * Math.cos(yaw(s, r.track));
      cross(world, boat, s, boxes, !player, emit);
      const before = boat.height;
      let climbing = false;
      boat.vy -= 25.8 * step;
      boat.height = Math.max(0, boat.height + boat.vy * step);
      if (boat.height === 0) {
        if (player && before > 0 && boat.vy < -5) emit('splash');
        boat.vy = 0;
      } else if (player) r.air += step;
      for (const jump of jumps) {
        const d = boat.s - jump.s;
        if (Math.abs(boat.x - jump.x) > rampHalfWidth) continue;
        if (d < 0 && d > -rampLength) {
          climbing = true;
          boat.height = Math.max(boat.height, rampHeight(d));
          boat.vy = 0;
        }
        if (s < jump.s && d >= 0) {
          boat.vy = 14.1 + boat.speed * 0.046;
          boat.height = 2.74;
          if (player) {
            r.bonus = Math.max(r.bonus, 1.48);
            r.fuel = clamp(r.fuel + 0.23, 0, 1);
            r.chain++;
            r.launches++;
            emit('lift');
          }
        }
      }
      boat.pitch = mix(boat.pitch, climbing ? 0.147 : boat.vy * 0.012, 1 - Math.exp(-step * 9));
      for (const marker of charges)
        if (s < marker.s && boat.s >= marker.s && Math.abs(boat.x - marker.x) < 4.87) {
          boat.surge = 1.52;
          boat.speed = Math.min(Math.max(boat.speed, hull.base + NITRO + SURGE), boat.speed + 5.6);
          if (!player) continue;
          r.fuel = clamp(r.fuel + 0.38, 0, 1);
          r.bonus = boat.surge;
          r.chain++;
          r.gates++;
          emit('buoy');
        }
      if (player) {
        // A pickup and a contact can coincide on the same physics step.
        // Fuel and motion above refer to the approach, contacts to the crossing.
        if (r.bonus > 0 && !r.boosting) {
          r.boosting = true;
          emit('boost');
        }
        for (const marker of obstacles)
          if (
            s < marker.s - 2 &&
            boat.s >= marker.s - 2 &&
            Math.abs(boat.x - marker.x) < 4.36 &&
            boat.height < 1.6 &&
            !r.broken.includes(marker.s)
          ) {
            r.broken.push(marker.s);
            if (!r.boosting) damage(driver, boat, 'debris', 0.62);
            else emit('debris');
          }
        if (Math.floor(s / LAP) !== Math.floor(boat.s / LAP)) {
          r.splits.push(r.time - (step * (boat.s % LAP)) / (boat.s - s));
          if (boat.s < LENGTH) emit('lap');
        }
      }
      if (boat.s >= LENGTH) {
        boat.finished = r.time - (step * (boat.s - LENGTH)) / (boat.s - s);
        if (player) emit('finish');
      }
    }
    // Project any overlapping pairs apart, including pairs of AI pilots.
    // Two passes also resolve contact with a boat pushed by its neighbour.
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < world.racers.length; i++) {
        const a = world.racers[i];
        for (const b of world.racers.slice(i + 1)) {
          const gap = Math.abs(a.s - b.s);
          const hullA = drivers[a.id]?.state.hull ?? a.id % hulls.length,
            hullB = drivers[b.id]?.state.hull ?? b.id % hulls.length;
          const scale = (size(a) + size(b)) * 0.5;
          const clearance = (hullA % 3 === 2 || hullB % 3 === 2 ? 8.51 : 7.84) * scale;
          if (
            drivers[i]?.parked ||
            drivers[b.id]?.parked ||
            gap >= clearance ||
            Math.abs(a.height - b.height) > 1.59 ||
            a.finished ||
            b.finished
          )
            continue;
          const width =
            scale *
            (4.58 + 0.18 * Number(hullA % 3 === 1) + 0.18 * Number(hullB % 3 === 1)) *
            (1 - ease((gap - 5.24) / (clearance - 5.24)));
          const sep = width - Math.abs(a.x - b.x);
          if (sep <= 0) continue;
          const sign = b.x > a.x ? 1 : -1;
          a.x = clamp(
            a.x -
              sign *
                sep *
                (drivers[i]?.state.boosting === drivers[b.id]?.state.boosting
                  ? 0.5
                  : drivers[i]?.state.boosting
                    ? 0.16
                    : drivers[b.id]?.state.boosting
                      ? 0.84
                      : 0.5),
            -16.8,
            16.8,
          );
          b.x = clamp(a.x + sign * width, -16.8, 16.8);
          a.x = b.x - sign * width;
          if (sign * (b.vx - a.vx) < 0) {
            const velocity = (b.vx + a.vx) * 0.5;
            a.vx = velocity - 2.67 * sign;
            b.vx = velocity + 2.67 * sign;
          }
          if (!pass && gap < 6.18 * scale) {
            barge(a, b);
            for (const [self, other] of [
              [a, b],
              [b, a],
            ]) {
              const seat = drivers[self.id];
              if (!seat || protectedBy(self)) continue;
              if (!seat.state.boosting) damage(seat, self, 'rival', 0.926);
              else if (seat.state.lock <= 0 && !drivers[other.id]?.state.boosting) {
                other.speed *= 0.89;
                seat.state.lock = 0.19;
              }
            }
          }
        }
      }
    for (const { state } of drivers) state.combo = Math.max(state.combo, state.chain);
  }
}
