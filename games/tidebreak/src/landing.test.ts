import { expect, it } from 'vitest';
import { waterContact } from './landing';

it('anchors one splash, rebounds, settles and keeps adjacent hulls independent', () => {
  const left = waterContact(),
    right = waterContact();
  left(1, 0.6, -18, true);
  const splash = left(1.05, 0, 0, true);
  expect(splash.landed).toBe(true);
  expect(splash.impulse).toBe(1);
  expect(right(1.05, 0, 0, true).impulse).toBe(0);
  const press = left(1.13, 0, 0, true);
  expect(press.landed).toBe(false);
  expect(press.heave).toBeGreaterThan(0.5);
  expect(left(1.3, 0, 0, true).heave).toBeLessThan(0);
  for (let t = 1.4; t < 2.4; t += 0.1) left(t, 0, 0, true);
  expect(Math.abs(left(2.4, 0, 0, true).heave)).toBeLessThan(0.001);
});

it('does not splash on a ramp, in the garage, on replay or after a time jump', () => {
  const contact = waterContact();
  for (const [time, vy, next, race] of [
    [1, 0, 1.05, true],
    [2, -11, 2.1, false],
    [3, -18, 0, true],
    [4, -18, 8, true],
  ] as const) {
    contact(time, 1, vy, true);
    expect(contact(next, 0, 0, race).impulse).toBe(0);
  }
});
