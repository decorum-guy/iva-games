import { body, clamp, cosine, HZ, sine, type Body, type Point } from './contact';

export type Route = -1 | 1;
export type Kind = 'flamingo' | 'gramophone' | 'lamp' | 'duck' | 'cake' | 'buoy' | 'cheese' |
  'piano' | 'safe' | 'bath' | 'dresser' | 'gold' | 'stove';
export const SMALL: Kind[] = ['flamingo', 'lamp', 'gramophone', 'buoy', 'cake', 'duck'];
export const LARGE: Kind[] = ['safe', 'bath', 'piano', 'dresser', 'stove', 'gold'];
export const DURATION = [180, 240, 240, 240, 240, 300];
export const EDGE = 9.6, MOUTH = 8.5, HALF_NET = 1.4;
export const DEPTH = [7.5, 10.6, 11.2, 11.5, 11.8, 14.5];
export const FILL = 27, RECALL = 18, COOLDOWN = 84;
// At the flat face of the tallest safe the helmet centre is 0.75 + 0.335 m
// above the latch. A visible grip must be reachable from either flank.
export const RADIUS = 0.335, REACH = 1.2;
export const big = (kind: Kind) => LARGE.includes(kind);
export const worth = (kind: Kind) => big(kind) ? 7 : 2;
export const dimensions = (k: Kind): [number, number] => {
  switch (k) {
    case 'piano': return [1.4, 0.5];
    case 'safe': return [1.06, 0.75];
    case 'gold': return [1.51, 0.58];
    case 'bath': return [1.29, 0.49];
    case 'dresser': return [1.22, 0.64];
    case 'stove': return [1.15, 0.66];
    case 'flamingo': return [0.35, 0.6];
    case 'lamp': return [0.37, 0.51];
    case 'buoy': return [0.4, 0.4];
    case 'cheese': return [0.57, 0.57];
    case 'gramophone': return [0.49, 0.46];
    case 'cake': return [0.46, 0.38];
    case 'duck': return [0.46, 0.4];
  }
};
export type Passage = {
  leg: number; seed: number; route: Route; inherited: boolean; open: boolean; elapsed: number;
  lesson: boolean;
};
export type Wall = Body & { style: 'floor' | 'pier' | 'shelf' | 'wheel' | 'hatch' | 'beam' | 'sill' | 'plug' };
export type Jet = Point & { rx: number; ry: number; dx: number; dy: number; style: 'jet' | 'memory' | 'lift' | 'wash' | 'slide' | 'cloth' | 'return' };
export type Scene = {
  nets: number[]; gate: number; walls: Wall[]; streams: Jet[]; tide: number;
  sign: number; warning: number; floor: number;
};
export function dice(seed: number, step: number) {
  let x = Math.imul(seed + Math.imul(step, 2654435761), 0x45d9f3b);
  x = Math.imul(x ^ x >>> 16, 0x45d9f3b);
  return ((x ^ x >>> 16) >>> 0) / 4294967296;
}

export function harbour(p: Passage) {
  if (p.lesson) return [0];
  const sign = p.route;
  return p.leg === 5 ? [-4.7, 4.7] : [sign * [0, 2.5, 0, 3.35, 1.85][p.leg]];
}

export function scene(p: Passage): Scene {
  const { leg, route, open, inherited, lesson } = p;
  const t = p.elapsed / HZ;
  const nets = harbour(p);
  const walls: Wall[] = [], streams: Jet[] = [];
  const add = (style: Wall['style'], x: number, y: number, hx: number, hy: number, a = 0, w = 0, vy = 0) => {
    walls.push({ ...body(x, y, hx, hy), style, a, w, vy });
  };
  const flow = (style: Jet['style'], x: number, y: number, rx: number, ry: number, dx: number, dy: number) =>
    streams.push({ x, y, rx, ry, dx, dy, style });
  const lampLesson = lesson && leg !== 2;
  const floor = lampLesson ? 0 : -DEPTH[leg];
  add('floor', 0, floor - 0.5, EDGE + 1, 0.5);
  add('pier', -EDGE - 0.5, (9 + floor) * 0.5, 0.5, (10 - floor) * 0.5);
  add('pier', EDGE + 0.5, (9 + floor) * 0.5, 0.5, (10 - floor) * 0.5);
  // Return ducts along the glass keep a missed load accessible from its outside.
  for (const dir of [-1, 1]) flow('return', dir * 9.55, 0, 1.96, 20, -dir * 1.08, 0);
  const gate = lampLesson ? 2.85 : 0;
  let warning = 0, tide = 0;
  const sign = dice(p.seed, leg + 13) < 0.5 ? -1 : 1;
  if (lampLesson) {
    add('beam', -3.55, 3.62, 1.34, 0.22);
    return { walls, streams, nets, gate, tide, sign, warning, floor };
  }
  // Clearing the stop uncovers a real opening between decks. Side shafts remain
  // available for the long haul. The aperture cannot close on a returning body.
  add('sill', -3.48, -0.24, 1.6, 0.24);
  add('sill', 3.48, -0.24, 1.6, 0.24);
  if (!open) add('plug', 0, -0.24, 1.88, 0.24);
  if (leg > 0) {
    const side = sign * route;
    add('shelf', side * 6.7, floor * 0.51, 1.5, 0.21, leg === 3 ? 0.18 * side : 0);
    if (leg >= 3) add('shelf', -side * 3.92, floor * 0.59, 1.48, 0.21);
  }
  switch (leg) {
    case 0:
      add('shelf', -6.05, 3.64, 1.28, 0.22);
      add('shelf', 6.05, 3.64, 1.28, 0.22);
      add('beam', 0, 4.88, 1.29, 0.18);
      break;
    case 1: {
      const cycle = t % 28;
      warning = cycle > 24 ? 28 - cycle : 0;
      const direction = (Math.floor(t / 28) % 2 ? -1 : 1) * sign;
      tide = direction * 0.45;
      add('shelf', -route * 6.8, 3.06, 1.35, 0.23);
      add('wheel', 3.55 * route, 4.15, 1.78, 0.21, t * 0.49 * sign, 0.49 * sign);
      flow('wash', -1.6 * route, 4.1, 1.35, 3.45, 0.24 * direction, 0.84 + 0.45 * direction);
      break;
    }
    case 2:
      add('beam', -2.825, 3.87, 1.975, 0.235);
      add('beam', 2.825, 3.87, 1.975, 0.235);
      if (t >= 120) flow('lift', -route * 5.85, 3.85, 1.42, 4.05, 0.18 * route, 1.94);
      else if (t > 115) warning = 120 - t;
      tide = 0.12 * sign;
      break;
    case 3: {
      const d = route * (t < 120 ? 1 : -1);
      add('shelf', -4.5, 4.5, 1.7, 0.19, 0.24);
      add('shelf', 4.5, 4.5, 1.7, 0.19, -0.24);
      flow('slide', -6.65 * d, 2.25, 1.58, 2.7, 0.22 * d, 1.45);
      flow('slide', -2.4 * d, 5.95, 5.45, 1.05, 2.8 * d, 0.24);
      flow('slide', 5.6 * d, 6.05, 1.27, 1.42, 1.02 * d, -1.28);
      if (t > 114 && t < 120) warning = 120 - t;
      tide = -0.26 * d;
      break;
    }
    case 4:
      add('shelf', route * 5.35, 3.48, 1.7, 0.21, route * 0.16);
      add('beam', -2.25 * route, 5.33, 1.79, 0.2);
      flow('cloth', 2.1 * route, 2.28, 1.8, 2.65, 0.12 * route, 1.22 + 0.76 * sine(t * 0.82));
      tide = -0.16 * sign;
      break;
    case 5: {
      const rise = 0.75 * sine(0.64 * t);
      add('hatch', 0, 4.1 + rise, 1.63, 0.23, 0, 0, 0.48 * cosine(0.64 * t));
      add('shelf', -7.38, 4.16, 1.18, 0.21);
      add('shelf', 7.38, 4.16, 1.18, 0.21);
      flow('wash', -route * 4.33, 3.75, 1.35, 3.55, 0, 0.72);
      tide = 0.32 * sine(0.21 * t);
      break;
    }
  }
  if (leg > 0) flow('slide', 0, floor * 0.41, 10, 1.38, sign * 1.35, -0.3);
  if (open) {
    flow('jet', gate, 3.5, 1.29, 3.95, leg === 2 ? 0 : route * 0.32, 1.02);
    flow('jet', gate, floor * 0.48, 1.43, -floor * 0.6, 0, 1.08);
  }
  if (inherited) {
    if (route < 0) flow('memory', -6.68, (6 + floor) / 2, 1.14, (7 - floor) / 2, 0.14, 1.12);
    else flow('memory', -1.12, 2.05, 0.83, 2.4, 0.14, 1.22);
  }
  return { walls, streams, nets, gate, tide, sign, warning, floor };
}

/** A continuous falloff at the entrance. dx is target velocity, dy is vertical acceleration. */
export function water(s: Scene, x: number, y: number) {
  let dx = s.tide * clamp(y - 2, 0, 1), dy = 0;
  for (const jet of s.streams) {
    const d = Math.max(Math.abs(jet.x - x) / jet.rx, Math.abs(jet.y - y) / jet.ry);
    const k = clamp((1 - d) * 3, 0, 1);
    dx += jet.dx * k;
    dy += jet.dy * k;
  }
  return { x: dx, y: dy };
}

export function closestNet(nets: number[], x: number) {
  return nets.length > 1 && x > 0 ? nets[1] : nets[0];
}

/** Deterministic vote with a rotating helm among divers actually present in a porthole. */
export function crossing(votes: number[], leg: number, seed: number): Route {
  const count = votes.reduce((a, b) => a + b, 0);
  if (count) return count < 0 ? -1 : 1;
  for (let i = 0; i < votes.length; i++) {
    const v = votes[(leg + i) % votes.length];
    if (v) return v < 0 ? -1 : 1;
  }
  return dice(seed, leg + 100) < 0.5 ? -1 : 1;
}
