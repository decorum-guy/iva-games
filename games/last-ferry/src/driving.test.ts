import { describe, it, expect } from 'vitest';
import {
  car,
  create,
  engine,
  idle,
  H,
  bottle,
  inventory,
  tick,
  recover,
  specs,
  downshiftSpeed,
  type Input,
} from './race';
import { at, city } from './roads';
import { corner } from './instruments';
import { signal } from './sound';

const drive = (model = 0) => create(0, model, 1, 'free');
describe('Nitrous valve', () => {
  it('switches on either edge of a fresh press, keeps the partial bottle and never refills it', () => {
    const r = drive(),
      c = r.grid[0];
    for (let j = 0; j < 90; j++) tick(r, { ...idle, nitro: true });
    const left = c.boost;
    expect(left).toBeCloseTo(bottle - H * 90);
    tick(r, idle);
    tick(r, { ...idle, nitro: true });
    expect(c.boost).toBe(0);
    expect(signal(r).boost).toBe(0);
    expect(c.reserve).toBeCloseTo(left - H);
    for (let j = 0; j < 200; j++) tick(r, idle);
    expect(c.reserve).toBeCloseTo(left - H);
    tick(r, { ...idle, tap: 'boost' });
    expect(c.boost).toBeCloseTo(left - H * 2);
    expect(c.used).toBe(1);
    for (let j = 0; j < 250; j++) tick(r, idle);
    expect(inventory(c)).toBe(0);
    tick(r, { ...idle, tap: 'boost' });
    expect(c.notice).toBe('empty');
    expect(c.boost).toBe(0);
  });
  it('preserves boost and closes the valve when downshifting off throttle', () => {
    const r = drive(),
      q = r.grid[0];
    Object.assign(q, { gear: 4, v: 40, rpm: 5200 });
    tick(r, { ...idle, tap: 'boost' });
    const left = q.boost;
    tick(r, { ...idle, tap: 'down' });
    expect(q.gear).toBe(3);
    expect(q.boost).toBe(0);
    expect(q.reserve).toBe(left);
  });
  it('keeps the active bottle on reset, never fires on brake release and does not eat a second bottle', () => {
    const r = drive(),
      c = r.grid[0];
    c.charge = 3;
    tick(r, { ...idle, tap: 'boost' });
    expect(inventory(c)).toBe(3);
    recover(r, c);
    expect(c.boost).toBe(0);
    expect(inventory(c)).toBe(3);
    for (const action of [{ brake: true }, { handbrake: true }]) {
      tick(r, { ...idle, tap: 'boost' });
      expect(c.boost).toBeGreaterThan(0);
      tick(r, { ...idle, ...action });
      tick(r, idle);
      expect(c.boost).toBe(0);
      expect(c.charge).toBe(2);
      expect(inventory(c)).toBe(3);
      tick(r, { ...idle, ...action, tap: 'boost' });
      expect(c.boost).toBe(0);
    }
  });
});
describe('Paddles and parking brake', () => {
  for (const [model, spec] of specs.entries()) {
    it(spec.name + ' raises rpm, adds closed throttle drag, blips, holds and returns to auto', () => {
      const r = drive(model),
        q = r.grid[0],
        base = drive(model).grid[0],
        v = [151, 156, 146][model] / 3.6;
      for (const c of [base, q]) Object.assign(c, { v, gear: 4, rpm: v * 28.1 * spec.ratios[3] });
      for (let j = 0; j < 240; j++) {
        engine(q, { ...idle, tap: j === 0 ? 'down' : undefined }, 0, 0);
        engine(base, idle, 0, 0);
        if (j === 6) expect(signal(r).voices[0].load).toBeGreaterThan(0.45);
      }
      expect(q.gear).toBe(3);
      expect(q.rpm).toBeGreaterThan(base.rpm);
      expect(q.v).toBeLessThan(base.v - 1);
      expect(q.engineDrag).toBeGreaterThan(base.engineDrag);
      engine(q, { ...idle, tap: 'up' }, 0, 0);
      expect(q.gear).toBe(4);
      for (let j = 0; j < 560; j++) engine(q, idle, 0, 0);
      expect(q.gearHold).toBe(0);
      expect(q.gear).toBeLessThan(4);
    });
  }
  it('shows an unsafe downshift, accepts it under braking once safe and rejects a lugging upshift', () => {
    const q = drive().grid[0];
    engine(q, { ...idle, tap: 'up' }, 0, 0);
    expect(q.gear).toBe(1);
    q.gear = 4;
    q.v = (downshiftSpeed(q) + 16) / 3.6;
    q.rpm = q.v * 28.1 * 5;
    engine(q, { ...idle, tap: 'down' }, 0, 0);
    expect(q.gear).toBe(4);
    expect(q.pending).toBeLessThan(0);
    for (let j = 0; j < 54; j++) engine(q, { ...idle, brake: true }, 0, 0);
    expect(q.gear).toBe(3);
    expect(q.pending).toBe(0);
    expect(q.rpm).toBeLessThan(specs[0].limit);
    engine(q, { ...idle, gas: true, tap: 'down' }, 0, 0);
    expect(q.gear).toBe(3);
    expect(q.notice).toBe('lower');
  });
  it('locks the rear axle, steps out when turning and grips again after release', () => {
    function bend(handbrake: boolean) {
      const r = drive();
      for (let j = 0; j < 466; j++)
        tick(r, { ...idle, gas: j < 404, turn: j >= 429 ? 1 : 0, handbrake: handbrake && j >= 429 });
      return r;
    }
    const r = bend(true),
      c = r.grid[0],
      plain = bend(false).grid[0];
    expect(c.rearSpin).toBeLessThan(c.spin - 10);
    expect(c.handbrake).toBe(true);
    expect(c.yaw).toBeGreaterThan(plain.yaw * 1.35);
    expect(Math.abs(c.side)).toBeGreaterThan(Math.abs(plain.side) * 2);
    expect(c.v).toBeLessThan(plain.v);
    expect(signal(r).skid).toBeGreaterThan(0.9);
    for (let j = 0; j < 100; j++) tick(r, idle);
    expect(c.lock).toBeLessThan(0.01);
    expect(Math.abs(c.side)).toBeLessThan(0.5);
    expect(c.hits).toBe(0);
  });
  it('is deterministic with a 200 ms hitch', () => {
    function run(n: number) {
      const r = drive(),
        c = r.grid[0];
      for (let step = 0; step < 960; ) {
        const count = step === 624 ? 24 : n;
        for (let j = 0; j < count; j++, step++) {
          const input: Input = {
            ...idle,
            gas: step < 465,
            turn: step >= 446 && step < 467 ? 1 : 0,
            handbrake: step >= 451 && step < 469,
            tap: [312, 375].includes(step)
              ? 'boost'
              : step === 410
                ? 'up'
                : step === 490
                  ? 'down'
                  : undefined,
          };
          tick(r, input);
        }
      }
      return [c.v, c.gear, c.rpm, c.d, c.spin, c.rearSpin, c.boost, c.reserve, c.used, c.hits];
    }
    for (const n of [2, 4]) expect(run(n)).toEqual(run(1));
  });
});

describe('Entry to the tight right bend on DE', () => {
  const path = city.roads.DE;
  function approach() {
    const r = drive();
    const q = (r.grid[0] = car(0, 0, at(path, 1266)));
    Object.assign(q, { v: 151 / 3.6, gear: 4, rpm: (151 / 3.6) * 28.1 * 5 });
    return r;
  }
  it('warns before braking, in either direction, and allows for less grip on water', () => {
    const r = approach(),
      q = r.grid[0];
    const dry = corner(path, 1266, r)!;
    expect(dry).toBeGreaterThan(50);
    expect(dry).toBeLessThan(95);
    expect(corner(path, 1446, r, -1)).toBeLessThan(95);
    expect(corner(path, 1266, r, -1)).toBeUndefined();
    q.wet.fill(1);
    expect(corner(path, 1266, r)).toBeLessThan(dry);
    q.v = 12;
    expect(corner(path, 1266, r)).toBeUndefined();
  });
  it('runs closer to the centre with one downshift and identical brake and steering inputs', () => {
    function run(down: boolean) {
      const r = approach(),
        q = r.grid[0];
      let peak = 0,
        entry = 0;
      for (let j = 0; j < 600; j++) {
        const u = q.road.u;
        tick(r, {
          ...idle,
          brake: j >= 138 && j < 212,
          turn: u >= 1328 && u < 1384 ? 1 : 0,
          tap: down && j === 0 ? 'down' : undefined,
        });
        if (!entry && q.road.u >= 1334) entry = q.v;
        peak = Math.max(peak, Math.abs(q.d));
        if (q.road.u > 1385) break;
      }
      expect(q.road.u).toBeGreaterThan(1385);
      expect(q.hits).toBe(0);
      return { entry, peak };
    }
    const manual = run(true),
      automatic = run(false);
    expect(manual.entry).toBeLessThan(automatic.entry - 0.8);
    expect(manual.peak).toBeLessThan(automatic.peak - 1);
  });
});
