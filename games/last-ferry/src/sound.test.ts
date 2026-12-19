import { describe, expect, it } from 'vitest';
import { create, specs } from './race';
import { Mix, signal, type Signal } from './sound';

const idle = (model: number) => signal(create(0, model, 1, 'free'));
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
function run(state: Signal, hz = 48000, mix = new Mix(), n = hz / 2) {
  const l = new Float32Array(n),
    r = new Float32Array(n);
  for (let i = 0; i < n; i += 128) mix.render(l.subarray(i, i + 128), r.subarray(i, i + 128), hz, state);
  return { l, r, mix };
}

describe('engine and road acoustics', () => {
  for (const [i, spec] of specs.entries()) {
    it(spec.name + ' draws different charges at equal rpm and retains pressure until valve opening', () => {
      const state = idle(i);
      state.voices[0].rpm = 3600;
      const coast = run(state);
      state.voices[0].load = 1;
      const pull = run(state);
      expect(rms(pull.l)).toBeGreaterThan(rms(coast.l) * 2);
      expect(pull.mix.engines[0].phase).toBeCloseTo(coast.mix.engines[0].phase);
      const old = pull.mix.engines[0].charge.slice();
      state.voices[0] = { ...state.voices[0], gear: 2, shift: 0.19 };
      run(state, 48000, pull.mix, 295);
      const fuel = pull.mix.engines[0].charge;
      expect(fuel.some((x) => x < 0.1)).toBe(true);
      expect(fuel.some((x, j) => x > 0.8 && x === old[j])).toBe(true);
    });
  }
  it('keeps tyre spray on the wet side and stops nitrous under braking', () => {
    const race = create(0, 0, 1, 'free'),
      c = race.grid[0];
    Object.assign(c, { wet: [1, 0, 1, 0], v: 46, brake: true, boost: 0.37 });
    const left = signal(race);
    expect(left.boost).toBe(0);
    expect(left.voices[0].nitrous).toBe(false);
    const a = run(left);
    const b = run({ ...left, left: 0, right: 1 });
    expect(rms(a.l)).toBeGreaterThan(rms(a.r) * 1.12);
    expect(rms(b.r)).toBeGreaterThan(rms(b.l) * 1.12);
    expect(run(left).l.every((x, j) => x === a.l[j])).toBe(true);
  });
  it('preserves a decaying, asymmetric tunnel tail after the source stops', () => {
    const state = idle(1);
    state.tunnel = 1;
    state.voices[0].load = 1;
    const { mix } = run(state);
    state.voices[0] = { ...state.voices[0], gain: 0 };
    const tail = run(state, 48000, mix);
    expect(rms(tail.l.slice(512, 3200))).toBeGreaterThan(0.003);
    expect(rms(tail.l.slice(-2400))).toBeLessThan(0.002);
    expect(tail.l.some((x, j) => Math.abs(x - tail.r[j]) > 0.01)).toBe(true);
  });
  for (const sr of [44100, 48000, 96000]) {
    it('handles a pack, impact and limiter at ' + sr + ' Hz', () => {
      const b = signal(create(0, 2, 1));
      for (const v of b.voices)
        Object.assign(v, { rpm: specs[v.model].limit, cut: true, load: 1, nitrous: true });
      const { l, r } = run({ ...b, tunnel: 1, hit: 1, force: 1, speed: 1, skid: 1, rub: 1, boost: 1 }, sr);
      expect(l.every((x, i) => Math.max(Math.abs(x), Math.abs(r[i])) < 0.95)).toBe(true);
      expect(rms(l)).toBeGreaterThan(0.02);
    });
  }
});
