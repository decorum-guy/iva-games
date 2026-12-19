import { describe, it, expect } from 'vitest';
import {
  create,
  command,
  step,
  END,
  HZ,
  W,
  air,
  lake,
  basalt,
  snapshot,
  seal,
  heart,
  unknown,
  capacity,
  visible,
  near,
} from './mine';
describe('Gold Vein', () => {
  it('banks only at the lift, grows without reducing the score, hides the far side', () => {
    const m = create(123, [{ name: 'a' }, { name: 'b' }]),
      [p, q] = m.rigs;
    const run = (n = 300) => {
      while (n-- > 0) step(m);
    };
    command(m, p, { act: 'go', at: p.pos + 2 * W });
    run();
    expect(p.ore).toEqual([5, 4]);
    expect(p.score).toBe(0);
    command(m, p, { act: 'home', at: 0 });
    run();
    expect(p.score).toBe(138);
    command(m, p, { act: 'buy', at: 1 });
    expect(capacity(p)).toBe(6);
    expect(p.score).toBe(138);
    expect(p.cash).toBe(53);
    expect(visible(m, p, q.pos)).toBe(unknown);
    const s = snapshot(m, 0);
    expect(s.rigs[1].pos).toBe(-1);
    expect(s.seed).toBe(0);
    expect(s.tiles[q.pos]).toBe(unknown);
  });
  it('raid, armour, cave-in counterplay and a timed seam', () => {
    const m = create(123, [{ name: 'a' }, { name: 'b' }]),
      [p, q] = m.rigs;
    p.pos += W;
    q.pos = p.pos + 2;
    m.tiles[p.pos] = m.tiles[q.pos] = m.tiles[p.pos + 1] = air;
    q.ore = [5, 6];
    command(m, p, { act: 'grab', at: q.pos });
    expect(p.ore).toEqual([6]);
    command(m, q, { act: 'brace', at: 0 });
    command(m, p, { act: 'blast', at: p.pos + 1 });
    expect(m.tiles[p.pos + 1]).toBe(air);
    expect(m.tiles[m.vaults[0]]).toBe(seal);
    m.tick = HZ * 480 - 1;
    step(m);
    expect(m.tiles[m.vaults[0] + 1]).toBe(heart);
    expect(m.tiles[m.vaults[0]]).toBe(12);
  });
  it('finishes after 30 minutes, never awards idle points or moves through rock in one tick', () => {
    const m = create(442, [{ name: 'a' }, { name: 'b', bot: 'normal' }, { name: 'c', bot: 'hard' }]);
    const q = m.rigs[1];
    for (let i = 0; i < END; i++) {
      const j = q.pos;
      step(m);
      if (near(q.pos, j) > 1) throw Error('jump');
    }
    expect(m.rigs[0].score).toBe(0);
    expect(q.trips).toBeGreaterThan(10);
    expect(m.tick).toBe(END);
    step(m);
    expect(m.tick).toBe(END);
  });
});
it('makes the core a public moving target and transfers it first, without a duplicate', () => {
  const m = create(45, [{ name: 'a' }, { name: 'b' }]),
    [p, q] = m.rigs;
  p.ore = [5, 12, 4];
  expect(snapshot(m, 1).rigs[0].pos).toBe(p.pos);
  q.pos = p.pos += W;
  command(m, q, { act: 'grab', at: p.pos });
  expect(q.ore).toEqual([12]);
  expect(p.ore).toEqual([5, 4]);
  command(m, q, { act: 'grab', at: p.pos });
  expect(q.ore).toEqual([12]);
});
it('can flood and drain a shaft, but not a fortified one', () => {
  const m = create(88, [{ name: 'a' }]),
    p = m.rigs[0];
  p.pos += W;
  m.tiles[p.pos] = air;
  command(m, p, { act: 'pump', at: p.pos });
  expect(m.tiles[p.pos]).toBe(9);
  m.tick += 20 * HZ;
  command(m, p, { act: 'pump', at: p.pos });
  expect(m.tiles[p.pos]).toBe(air);
  command(m, p, { act: 'brace', at: 0 });
  m.tick += 20 * HZ;
  command(m, p, { act: 'pump', at: p.pos });
  expect(m.tiles[p.pos]).toBe(air);
  expect(p.notice).toBe('protected');
  expect(p.cool.pump).toBeLessThan(m.tick);
});
it('keeps routes below the sky and interrupts a distant route with a direct order', () => {
  const m = create(123, [{ name: 'a' }]),
    p = m.rigs[0];
  const base = p.pos;
  command(m, p, { act: 'go', at: base - W });
  expect(p.path).toEqual([]);
  command(m, p, { act: 'go', at: base + 15 });
  expect(p.path.length).toBeGreaterThan(10);
  expect(p.path.every((i) => i >= W)).toBe(true);
  step(m);
  command(m, p, { act: 'go', at: base + W });
  expect(p.path).toEqual([base + W]);
  for (let i = 0; i < 60; i++) step(m);
  expect(p.pos).toBe(base + W);
});

it('relays a core by consent and scores it only once at a friendly lift', () => {
  const m = create(45, [{ name: 'a' }, { name: 'b' }, { name: 'r', bot: 'normal' }], 'crew'),
    [p, q] = m.rigs;
  p.pos += W;
  q.pos = p.pos + 2;
  m.tiles[p.pos] = m.tiles[q.pos] = air;
  p.ore = [5, 12, 4];
  const hand = { act: 'grab' as const, at: q.pos };
  command(m, p, hand);
  expect(p.notice).toBe('blocked');
  m.tiles[p.pos + 1] = air;
  command(m, q, { act: 'grab', at: p.pos });
  expect(q.ore).toEqual([]);
  q.ore = [3, 3, 3, 3];
  command(m, p, hand);
  expect(p.ore).toEqual([5, 12, 4]);
  q.ore = [];
  command(m, p, hand);
  command(m, p, hand);
  expect(q.ore).toEqual([12]);
  expect(p.ore).toEqual([5, 4]);
  expect(q.notice).toBe('received');
  expect(p.stolen).toBe(0);
  expect(q.score).toBe(0);
  command(m, q, { act: 'home', at: 0 });
  for (let i = 0; i < 60; i++) step(m);
  expect(q.pos).toBe(p.base);
  expect(q.ore).toEqual([]);
  expect(q.score).toBe(3000);
  expect(p.score).toBe(0);
});

it('has expert bots react to the visible route, water and warned faults', () => {
  const m = create(123, [{ name: 'a' }, { name: 'expert', bot: 'hard' }]);
  const p = m.rigs[1];
  p.pos += W;
  const j = p.pos + 1;
  m.tiles[p.pos] = air;
  m.tiles[j] = lake;
  p.path = [j];
  m.fault = [j];
  step(m);
  expect(m.tiles[j]).toBe(air);
  expect(m.braces[p.pos]).toBe(p.team);
  m.tiles[j] = basalt;
  m.tick = 10;
  step(m);
  expect(m.tiles[j]).toBe(air);
  expect(m.pulse).toBe(j);
});
it('draws free-for-all lifts without changing seats, initial copper or team assignments', () => {
  for (const n of [3, 4, 5, 6]) {
    const players = Array.from({ length: n }, (_, i) => ({ name: 'p' + i }));
    const lifts = players.map((_, i) => W + Math.floor((W * (i + 0.5)) / n));
    const drawn = new Set<number>();
    for (let i = 0; i < 36; i++) {
      const m = create(i * 74831, players);
      expect(m.rigs.map((p) => p.base).sort((a, b) => a - b)).toEqual(lifts);
      expect(
        m.rigs.every(
          (p, k) => p.pos === p.base && p.id === k && p.team === k && visible(m, p, p.base + W) === 5,
        ),
      ).toBe(true);
      drawn.add(m.rigs[0].base);
    }
    expect(drawn.size).toBe(n);
    const pairs = create(84, players, 'pairs');
    expect(pairs.rigs.every((p, k) => p.base === lifts[k] && p.team === k % 2)).toBe(true);
  }
});
