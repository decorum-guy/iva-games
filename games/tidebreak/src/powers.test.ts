import { describe, expect, it } from 'vitest';
import { advance, createRace, courses, initialDrive, LAP, LENGTH, river, yaw, simulate } from './race';
import { draw, powers, size } from './powers';
import { decode } from './save';

const silent = () => {};
describe('Grand Prix', () => {
  it('joins the two laps without a jump or change of bearing, then finishes once', () => {
    for (const [track, course] of courses.entries()) {
      expect(river(LAP, track)).toBeCloseTo(river(0, track), 8);
      expect(yaw(LAP - 0.01, track)).toBeCloseTo(yaw(0.01, track), 3);
      expect(course.jumps[7].s - course.jumps[0].s).toBe(LAP);
      const r = createRace(track),
        p = r.racers[0],
        log: string[] = [];
      p.s = LAP - 1;
      p.speed = 69;
      advance(r, 0.09, initialDrive(), (e) => log.push(e));
      expect(log).toEqual(['lap']);
      expect(p.finished).toBe(0);
      p.s = LENGTH - 1;
      advance(r, 0.09, initialDrive(), (e) => log.push(e));
      expect(log).toEqual(['lap', 'finish']);
      expect(r.splits).toHaveLength(2);
    }
  });
  it('rolls every power and cannot spend the same pickup twice or spend the next one early', () => {
    expect(new Set(Array.from({ length: 96 }, (_, s) => draw(s, 1, 0)))).toEqual(new Set(powers));
    const r = createRace(0, 0, 457),
      p = r.racers[0];
    const drive = { ...initialDrive(), use: 1 };
    const log: string[] = [];
    p.s = courses[0].boxes[0] - 0.1;
    p.speed = 60;
    advance(r, 0.32, drive, (e) => log.push(e));
    expect(p.item).toBe(draw(r.seed, 1, 0));
    expect(p.active).toBe('');
    expect(decode(JSON.stringify(r))).toEqual(r);
    advance(r, 1, drive, (e) => log.push(e));
    expect(log.filter((e) => e === draw(r.seed, 1, 0))).toHaveLength(1);
    expect(p.item).toBe('');
    p.s = courses[0].boxes[1] - 0.1;
    p.x = 0;
    advance(r, 1, drive, silent);
    expect(p.serial).toBe(2);
    expect(p.item).toBeTruthy();
  });
  for (const what of powers)
    it('resolves ' + what + ' on the shared field', () => {
      const r = createRace();
      r.racers.length = 2;
      const [a, b] = r.racers;
      Object.assign(a, { s: 200, speed: 70, item: what, serial: 1 });
      Object.assign(b, { s: what === 'peel' ? 180 : 224, speed: 70, x: 0 });
      const drivers = [
        { state: r, input: { ...initialDrive(), use: 1 }, emit: silent },
        { state: { ...createRace(), racers: r.racers, peels: r.peels }, input: initialDrive(), emit: silent },
      ];
      simulate(r, 0.38, drivers);
      expect(a.active).toBe(what);
      if (what === 'mega') expect(size(a)).toBeGreaterThan(1.6);
      if (what === 'pulse') expect(a.speed).toBeGreaterThan(79);
      if (what === 'peel' || what === 'nova') expect(b.spin).toBeGreaterThan(0);
      if (what === 'storm') expect(b.shock).toBeGreaterThan(0);
      if (what === 'shield') {
        Object.assign(b, { item: 'storm', serial: 1 });
        Object.assign(drivers[1].input, { use: 1 });
        simulate(r, 0.1, drivers);
        expect(a.stun).toBe(0);
        expect(a.ripple).toBeGreaterThan(0);
      }
      simulate(r, 7.2, drivers);
      expect(a.active).toBe('');
      expect(size(a)).toBe(1);
    });
});
