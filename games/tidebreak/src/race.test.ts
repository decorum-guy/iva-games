import { describe, it, expect } from 'vitest';
import {
  courses,
  hulls,
  NITRO,
  SURGE,
  advance,
  createRace,
  initialDrive,
  jumps,
  LENGTH,
  obstacles,
  rank,
  stormAt,
} from './race';
import type { Effect } from './race';
import { decode } from './save';

const noop = () => {};
function run(steer: boolean, boost: boolean, hz = 60, track = 0, hull = 0) {
  const targets = [...courses[track].charges, ...courses[track].jumps].sort((a, b) => a.s - b.s);
  const r = createRace(track, hull),
    drive = initialDrive();
  const events: Effect[] = [];
  let overlap = 0,
    minFuel = 1,
    maxFuel = 0,
    peak = 0;
  while (!r.racers[0].finished && r.time < 230) {
    const pos = r.racers[0].s;
    const target = targets.find((a) => a.s > pos)?.x || 0;
    const dx = target - r.racers[0].x;
    if (steer) drive.axis = Math.abs(dx) > 1.65 ? Math.sign(dx) : 0;
    drive.boost = boost;
    advance(r, 1 / hz, drive, (i) => events.push(i));
    peak = Math.max(peak, r.racers[0].height);
    minFuel = Math.min(minFuel, r.fuel);
    maxFuel = Math.max(maxFuel, r.fuel);
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) {
        const a = r.racers[i],
          b = r.racers[j];
        if (
          Math.abs(a.x - b.x) < 3.8 &&
          Math.abs(a.s - b.s) < 5.05 &&
          Math.abs(a.height - b.height) < 1.3 &&
          !a.finished &&
          !b.finished
        )
          overlap++;
      }
  }
  return { r, events, overlap, minFuel, maxFuel, peak };
}
describe('World tour', () => {
  for (const [map, course] of courses.entries())
    for (const [model, hull] of hulls.entries()) {
      it(course.name + ' / ' + hull.name + ' can collect all 42 targets and win', () => {
        const { r, events, overlap } = run(true, true, 60, map, model);
        expect([r.gates, r.launches, rank(r), overlap]).toEqual([28, 14, 1, 0]);
        expect(events.filter((e) => e === 'splash')).toHaveLength(14);
        expect(r.time).toBeLessThan(170);
      });
      it(course.name + ' / ' + hull.name + ' needs steering even with Shift held', () => {
        const { r } = run(false, true, 60, map, model);
        expect(rank(r)).toBeGreaterThan(1);
      });
      it(course.name + ' / ' + hull.name + ' pad beats Shift and saves a free boost', () => {
        const trial = (pad: boolean) => {
          const r = createRace(map, model),
            d = initialDrive();
          const p = r.racers[0];
          p.s = course.charges[0].s - 0.1;
          p.x = pad ? course.charges[0].x : 0;
          p.turbo = 1;
          p.speed = hull.base + NITRO;
          d.boost = true;
          advance(r, 1, d, noop);
          return r;
        };
        const a = trial(false),
          b = trial(true);
        expect(b.racers[0].speed - a.racers[0].speed).toBeGreaterThan(SURGE - 0.3);
        expect(b.fuel).toBeCloseTo(0.96);
        expect(decode(JSON.stringify(b))).toEqual(b);
      });
    }
  it.each([true, false])('applies pad protection on the contact step (on pad = %s)', (onPad) => {
    const r = createRace(1, 1);
    const pad = courses[1].charges[0];
    const [hero, rival] = r.racers;
    hero.x = onPad ? pad.x : pad.x + 6;
    hero.s = pad.s - 0.1;
    hero.speed = rival.speed = 70;
    rival.x = hero.x + 4.3;
    rival.s = hero.s + 1;
    r.fuel = 0;
    r.chain = 2;
    const events: Effect[] = [];
    advance(r, 1 / 90, { ...initialDrive(), boost: true }, (kind) => events.push(kind));
    expect(r.gates).toBe(Number(onPad));
    expect(r.boosting).toBe(onPad);
    expect(events.includes('rival')).toBe(!onPad);
    expect(r.chain).toBe(onPad ? 3 : 0);
    expect(r.hit > 0).toBe(!onPad);
  });
  it('gives rivals a visible timed pad boost without spending the player’s fuel', () => {
    const r = createRace(1, 2),
      point = courses[1].charges[0];
    const rival = r.racers[3];
    rival.s = point.s - 0.12;
    rival.x = point.x;
    rival.speed = 58;
    advance(r, 0.4, initialDrive(), noop);
    expect(rival.surge).toBeGreaterThan(1);
    expect(rival.speed).toBeGreaterThan(70);
    expect(r.racers[0].surge).toBe(0);
    expect(r.gates).toBe(0);
    expect(decode(JSON.stringify(r))).toEqual(r);
  });
  it('keeps the original profile readable and rejects unknown courses and boats', () => {
    const old: Partial<ReturnType<typeof createRace>> = createRace();
    delete old.track;
    delete old.hull;
    for (const boat of old.racers ?? []) Reflect.deleteProperty(boat, 'surge');
    expect(decode(JSON.stringify(old))).toEqual(createRace());
    for (const bad of [{ track: 6 }, { hull: -1 }, { hull: 0.2 }, { surge: 5 }]) {
      expect(decode(JSON.stringify({ ...createRace(), ...bad }))).toBeNull();
    }
  });
});
describe('Neo Tokyo sprint', () => {
  it.each([24, 30, 60, 120])('all 42 targets and the win are reachable at %i Hz', (hz) => {
    const { r, events, overlap, peak, minFuel, maxFuel } = run(true, true, hz);
    expect(r.racers[0].s).toBeGreaterThanOrEqual(LENGTH);
    expect(r.gates).toBe(28);
    expect(r.launches).toBe(14);
    expect(r.splits).toHaveLength(2);
    expect(peak).toBeGreaterThan(7);
    expect(events.filter((e) => e === 'splash')).toHaveLength(14);
    expect(events.filter((e) => e === 'finish')).toHaveLength(1);
    expect(rank(r)).toBe(1);
    expect(overlap).toBe(0);
    expect(minFuel).toBeGreaterThanOrEqual(0);
    expect(maxFuel).toBeLessThanOrEqual(1);
    const frozen = JSON.stringify(r);
    advance(r, 1, initialDrive(), noop);
    expect(JSON.stringify(r)).toBe(frozen);
  });
  it('holding boost alone loses to the lead pilot', () => {
    for (const throttle of [true, false]) {
      const { r, overlap } = run(false, throttle);
      expect(r.racers[0].finished).toBeGreaterThan(0);
      expect(rank(r)).toBeGreaterThan(1);
      expect(overlap).toBe(0);
    }
  });
  it('breaks a barrier once, with a slowdown only outside boost', () => {
    for (const fast of [true, false]) {
      const r = createRace(),
        drive = initialDrive();
      const p = r.racers[0];
      p.x = obstacles[0].x;
      p.s = obstacles[0].s - 4;
      p.speed = 60;
      drive.boost = fast;
      const events: Effect[] = [];
      advance(r, 0.09, drive, (e) => events.push(e));
      expect(events.filter((e) => e === 'debris')).toHaveLength(1);
      expect(r.broken).toEqual([obstacles[0].s]);
      expect(p.speed > 55).toBe(fast);
      expect(r.hit > 0).toBe(!fast);
    }
  });
  it('a save restored in a jump gives an identical run to the next sector', () => {
    const r = createRace(),
      drive = initialDrive();
    r.racers[0].s = jumps[0].s - 1;
    r.racers[0].x = jumps[0].x;
    advance(r, 0.62, drive, noop);
    expect(r.racers[0].height).toBeGreaterThan(3);
    const restored = decode(JSON.stringify(r))!;
    advance(r, 13, drive, noop);
    advance(restored, 13, drive, noop);
    expect(restored).toEqual(r);
  });
  it('ignores malformed and obsolete saves', () => {
    const r = createRace();
    for (const invalid of [
      '',
      'bad',
      '{}',
      'null',
      JSON.stringify({ ...r, broken: [1] }),
      JSON.stringify({ ...r, racers: [] }),
    ])
      expect(decode(invalid)).toBeNull();
    r.racers[0].x = Infinity;
    expect(decode(JSON.stringify(r))).toBeNull();
  });
  it('crosses a rain front followed by a clear finish', () => {
    expect([0, 1510, 1890, LENGTH].map((s) => stormAt(s))).toEqual([0, 1, 1, 0]);
  });
});
