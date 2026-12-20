import { expect, it, vi } from 'vitest';
import { phoneGraphics, phoneResolution } from './mobile';

it('keeps desktop quality for a fine pointer and recognises iPadOS desktop requests', () => {
  try {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('navigator', { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 });
    expect(phoneGraphics()).toBe(false);
    vi.stubGlobal('navigator', { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 });
    expect(phoneGraphics()).toBe(true);
    vi.stubGlobal('navigator', { userAgent: 'iPhone' });
    expect(phoneGraphics()).toBe(true);
    vi.stubGlobal('navigator', { userAgent: 'Android' });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(phoneGraphics()).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
it('limits the initial drawing buffer in either orientation, without upscaling low-DPR screens', () => {
  const ratio = phoneResolution();
  for (const [w, h] of [
    [390, 844],
    [428, 781],
    [844, 390],
    [1194, 834],
  ]) {
    const dpr = ratio(w, h, 3, 0);
    expect(Math.floor(w * dpr) * Math.floor(h * dpr)).toBeLessThanOrEqual(880000);
    expect(dpr).toBeLessThanOrEqual(1.8);
  }
  expect(ratio(390, 844, 1, 0)).toBe(1);
});
it('steps down under sustained load, holds at 30 Hz and recovers only after smooth driving', () => {
  const ratio = phoneResolution();
  const frame = (dt: number) => ratio(390, 844, 3, dt);
  const sample = (n: number, hz: number) => Array.from({ length: n }, () => frame(1 / hz));
  const top = frame(0);
  expect(frame(0.4)).toBe(top);
  const mid = sample(18, 30).at(-1)!;
  const low = sample(18, 30).at(-1)!;
  expect(top).toBeGreaterThan(mid);
  expect(mid).toBeGreaterThan(low);
  expect(new Set(sample(180, 30))).toEqual(new Set([low]));
  expect(sample(200, 60).at(-1)).toBe(low);
  expect(sample(210, 60).at(-1)).toBe(mid);
  expect(sample(420, 60).at(-1)).toBe(top);
});
