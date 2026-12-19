import { clock, maneuver, markerPositions } from './instruments';
import { describe, it, expect } from 'vitest';
import { at, city, dist, offset, tracks } from './roads';
import {
  create,
  crossing,
  tick,
  recover,
  collect,
  order,
  tied,
  H,
  contact,
  pilot,
  place,
  idle,
  engine,
} from './race';
import { Mix, motors, stroke, signal } from './sound';

function position(c: { id: number }, p: object, extra = {}) {
  Object.assign(c, p, extra, { id: c.id });
}
describe('Zarevo', () => {
  it('finds a two-way path between roads including an intermediate junction', () => {
    for (const a of Object.values(city.roads))
      for (const b of Object.values(city.roads)) {
        const p = at(a, 15),
          q = at(b, b.length - 10),
          r = city.navigate(p, q);
        expect(dist(r.p[0], p)).toBeLessThan(0.01);
        expect(dist(r.p.at(-1)!, q)).toBeLessThan(0.01);
        expect(r.p.every((v, i) => !i || dist(r.p[i - 1], v) < 4)).toBe(true);
      }
  });
  it('uses direction, height, width and swept time and rejects warps', () => {
    const g = at(tracks[0].line, 97);
    const a = offset(g, -0.3),
      b = offset(g, 0.7);
    expect(crossing(a, b, g)).toBeCloseTo(0.3);
    expect(crossing(b, a, g)).toBeNull();
    expect(crossing(offset(g, -20), b, g)).toBeNull();
    expect(crossing(offset(a, 0, 10), offset(b, 0, 10), g)).toBeNull();
    expect(crossing({ ...a, y: a.y + 9 }, { ...b, y: b.y + 9 }, g)).toBeNull();
  });
  it('rejects a later gate when an earlier one was missed', () => {
    const r = create(0, 0, 1, 'lesson'),
      q = r.grid[0];
    position(q, at(r.route.line, r.gates[1].s - 0.03), { v: 18 });
    tick(r, idle);
    expect(q.gate).toBe(0);
    expect(q.wrong).toBe(true);
  });
  it('awards a shared charge by fractional time, skips full inventory and never respawns', () => {
    for (const full of [true, false]) {
      const r = create(),
        [a, b] = r.grid,
        p = r.items[0];
      position(a, offset(p, -1.5));
      position(b, offset(p, -1.3));
      b.charge = full ? 3 : 1;
      const prev = r.grid.map((c) => offset(c, -0.5));
      collect(r, prev);
      collect(r, prev);
      expect(p.owner).toBe(full ? 0 : 1);
      expect(a.charge + b.charge).toBe(full ? 5 : 3);
    }
  });
  it('ties use seeded grid priority, not iteration order', () => {
    const r = create(0, 0, 1, 'race', 6),
      p = r.items[0];
    for (const c of r.grid.slice(0, 2)) position(c, offset(p, -1.5));
    collect(
      r,
      r.grid.map((c) => offset(c, -0.5)),
    );
    expect(p.owner).toBe(1);
  });
  it('a press spends once, recovery neither refills nor advances', () => {
    const r = create(0, 0, 1, 'free'),
      q = r.grid[0];
    q.charge = 3;
    for (let i = 0; i < 400; i++) tick(r, { ...idle, nitro: true });
    expect(q.used).toBe(1);
    expect(q.charge).toBe(2);
    recover(r, q);
    tick(r, { ...idle, nitro: true });
    expect(q.charge).toBe(2);
    tick(r, idle);
    tick(r, { ...idle, nitro: true });
    expect(q.charge).toBe(1);
    const race = create(),
      c = race.grid[0];
    c.s = 480;
    c.gate = 5;
    c.charge = 0;
    recover(race, c);
    expect(c.s).toBeLessThan(480);
    expect(c.charge).toBe(0);
  });
  it('same millisecond shares the rank, earlier finish beats progress', () => {
    const r = create(),
      [a, b, c] = r.grid;
    a.finish = 70.0022;
    b.finish = 70.0023;
    c.s = 9000;
    expect(tied(a, b)).toBe(true);
    expect(place(r, b)).toBe(1);
    expect(place(r, c)).toBe(3);
    b.finish += 0.001;
    expect(tied(a, b)).toBe(false);
    expect(order(r)[0]).toBe(a);
  });
  it('separates a slower car and plans around a blocked lane', () => {
    const r = create(),
      [a, b] = r.grid;
    position(b, at(r.route.line, 72));
    position(a, at(r.route.line, 80));
    b.v = 20;
    r.time = 2;
    pilot(r, b);
    expect(Math.abs(b.lane)).toBeGreaterThan(2);
    position(a, at(r.route.line, 75.5));
    contact(b, a);
    expect(a.v).toBeGreaterThan(0);
    expect(b.v).toBeLessThan(20);
    expect(a.hits).toBe(1);
    contact(b, a);
    expect(a.hits).toBe(1);
  });
  it('repeats inputs at 30/60/120 Hz with a 200 ms gap', () => {
    const run = (stride: number, gap: boolean) => {
      const r = create(),
        c = r.grid[0];
      let k = 0;
      while (k < 1600) {
        const count = gap && k === 480 ? 24 : stride;
        for (let j = 0; j < count; j++, k++)
          tick(r, { ...idle, gas: true, turn: k > 900 && k < 930 ? 1 : 0, nitro: k === 720 });
      }
      return [c.x, c.z, c.v, c.hits, c.charge, c.gate];
    };
    for (const hz of [30, 60, 120]) expect(run(120 / hz, true)).toEqual(run(1, false));
  });
  it('has distinct launch, braking and maximum speed', () => {
    const runs = [0, 1, 2].map((m) => {
      const c = create(0, m).grid[0];
      let launch = 0;
      for (let i = 0; i < 120 * 100; i++) {
        engine(c, { ...idle, gas: true }, 0, 0);
        if (!launch && c.v >= 100 / 3.6) launch = i * H;
      }
      const max = c.v;
      c.v = 30;
      let stop = 0;
      while (c.v > 0) {
        stop += H * c.v;
        engine(c, { ...idle, brake: true }, 0, 0);
      }
      return { launch, max, stop };
    });
    expect(runs[1].launch).toBeLessThan(runs[0].launch);
    expect(runs[2].max).toBeGreaterThan(runs[1].max);
    expect(runs[0].stop).toBeLessThan(runs[2].stop);
  });
});
describe('720 degrees', () => {
  for (const [model, m] of motors.entries()) {
    it('alternates correctly timed valves for ' + m.order.length, () => {
      for (const [j, c] of m.order.entries()) {
        const t = (j * 720) / m.order.length;
        expect(stroke(model, c, t).stroke).toBe('power');
        expect(stroke(model, c, t + 144).outlet).toBe(true);
        expect(stroke(model, c, t + 400).inlet).toBe(true);
        expect(stroke(model, c, t + 630).stroke).toBe('compression');
      }
    });
    it('counts idle events across block boundaries for ' + m.order.length, () => {
      const mix = new Mix(),
        state = signal(create(0, model, 1, 'free'));
      const l = new Float32Array(128),
        r = new Float32Array(128);
      for (let i = 0; i < 750; i++) mix.render(l, r, 48000, state);
      expect(mix.engines[0].fires).toBe(Math.floor((950 * m.order.length) / 60));
    });
    for (const rpm of [3000, 6000])
      it(m.order.length + ' cylinders at ' + rpm, () => {
        const mix = new Mix(),
          q = signal(create(0, model, 1, 'free'));
        q.voices[0].rpm = rpm;
        const l = new Float32Array(128),
          r = new Float32Array(128);
        let peak = 0;
        for (let k = 0; k < 375; k++) {
          mix.render(l, r, 48000, q);
          peak = Math.max(peak, ...l);
        }
        const v = mix.engines[0];
        expect(v.fires).toBe((m.order.length * rpm) / 120);
        expect(v.exhausts).toBe(v.fires);
        expect(v.phase).toBeCloseTo(0);
        expect(peak).toBeGreaterThan(0.01);
        expect(peak).toBeLessThan(1);
      });
  }
});

describe('Road book and instruments', () => {
  it('rounds elapsed milliseconds before splitting minutes', () => {
    expect(clock(59.9994)).toBe('0:59.999');
    expect(clock(59.9996)).toBe('1:00.000');
    expect(clock(119.9999)).toBe('2:00.000');
  });
  it('announces the long left arc and opposing branches with a shared tangent', () => {
    expect(maneuver(tracks[0].line, 5514)).toMatchObject({ side: -1, distance: 48, fork: false });
    for (const i of [0, 2])
      expect(maneuver(tracks[i].line, city.roads.AB.length - 159)).toMatchObject({
        fork: true,
        side: i === 0 ? -1 : 1,
        distance: 159,
      });
    expect(maneuver(tracks[0].line, tracks[0].line.length - 1)).toBeUndefined();
  });
  it('keeps the straight exit at the junction with a perpendicular road', () => {
    expect(maneuver(tracks[0].line, city.route('ABC').length - 120)).toMatchObject({
      fork: true,
      side: 0,
      distance: 120,
    });
  });
  it('keeps all six pins distinct from the player even in a pack', () => {
    const pins = markerPositions(Array.from({ length: 6 }, () => ({ x: 0, y: 0 })));
    for (const p of pins) {
      expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(15);
      for (const q of pins) if (p !== q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(10);
    }
  });
  it('requires the second circuit, including after a recovery at the lap line', () => {
    const r = create(2, 0, 1, 'lesson'),
      c = r.grid[0];
    const pass = () => {
      const g = r.gates[c.gate];
      position(c, offset(g, -0.04), { v: 16 });
      tick(r, idle);
    };
    const lap = r.gates.findIndex((g) => g.s === r.route.lap.length);
    for (let i = 0; i <= lap; i++) pass();
    expect(c.finish).toBe(0);
    expect(c.gate).toBe(lap + 1);
    recover(r, c);
    expect(c.gate).toBe(lap);
    for (let i = lap; i < r.gates.length; i++) pass();
    expect(c.finish).toBeGreaterThan(0);
    expect(c.finish).toBeLessThan(r.time);
  });
});
