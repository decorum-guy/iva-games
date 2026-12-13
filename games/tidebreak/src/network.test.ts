import { describe, expect, it } from 'vitest';
import { samplePilot } from './network';
import { courses, createRace, rampHeight, rampLength } from './race';

describe('TIDEBREAK display between 15 Hz snapshots', () => {
  for (const [track, course] of courses.entries()) {
    it('supports both hulls on every ramp on ' + course.name, () => {
      for (const jump of course.jumps) {
        for (const id of [0, 1]) {
          const base = createRace(track).racers[id];
          for (let d = -rampLength - 1; d < 0; d += 2) {
            const server = { ...base, s: jump.s + d, x: jump.x, height: rampHeight(d), speed: 82, vy: 0 };
            let shown = server;
            for (let frame = 1; frame <= 24; frame++) {
              const next = samplePilot(server, shown, track, Math.min(0.1, frame / 144), 1 / 144);
              expect(next.height).toBeGreaterThanOrEqual(rampHeight(next.s - jump.s) - 1e-8);
              expect(next.s).toBeGreaterThanOrEqual(shown.s);
              expect(next.s).toBeLessThanOrEqual(server.s + 8.21);
              shown = next;
            }
          }
        }
      }
    });
  }
  it('does not rewind or stall when the packet after a dropped one arrives early', () => {
    const a = { ...createRace().racers[0], s: 92, speed: 83 };
    const advanced = { ...a, s: 107 };
    expect(samplePilot(a, advanced, 0, 0.19, 0.008, 0.19).s).toBeGreaterThanOrEqual(advanced.s);
    const fresh = { ...a, s: 101 };
    const next = samplePilot(fresh, advanced, 0, 0.005, 0.008, 0.19);
    expect(next.s).toBeGreaterThan(advanced.s);
    expect(next.s).toBeLessThanOrEqual(fresh.s + 83 * 0.19);
  });
  it('does not launch alongside a ramp and recovers after a one-second stall', () => {
    const p = { ...createRace().racers[0], s: 464, speed: 80, x: 8 };
    expect(samplePilot(p, p, 0, 0.06, 0.06).height).toBe(0);
    const fresh = { ...p, s: 542, height: 7, vy: -5 };
    expect(samplePilot(fresh, p, 0, 0, 0.1)).toEqual(fresh);
    const landing = { ...p, s: 590, height: 0.2, vy: -17 };
    expect(samplePilot(landing, landing, 0, 0.07, 0.07).height).toBe(0);
  });
});
