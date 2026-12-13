import { describe, expect, it } from 'vitest';
import { advance, GOAL, pace, REACH, restore, retry, ROUTE, voyage } from './river';
import type { Signal } from './river';

describe('Moonwake', () => {
  it.each([17, 30, 60, 120])('a player steering between lanterns can keep a perfect chain at %i fps', fps => {
    const r = voyage();
    const events: Signal[] = [];
    for (let frame = 0; frame < 70 * fps && !events.includes('win'); frame++) {
      const next = Math.max(0, Math.floor(r.distance / 10) - 1);
      const target = ROUTE[r.stage][next] ?? 0;
      advance(r, 1 / fps, 0, target, s => events.push(s));
    }
    expect(events.filter(s => s !== 'fire')).toEqual(['gate', 'gate', 'win']);
    expect(r.longest).toBe(36);
    expect(r.score).toBe(6650);
    expect(r.carried + r.fires).toBe(36);
    expect(restore(JSON.stringify(r))).toBeNull();
  });
  it('does not award an unattended voyage or negative light', () => {
    const r = voyage();
    const events: Signal[] = [];
    advance(r, 25, 0, null, s => events.push(s));
    expect(events.at(-1)).toBe('short');
    expect(events).toContain('rock');
    expect(r.fires).toBeGreaterThanOrEqual(0);
    expect(retry(r)).toEqual(voyage());
  });
  it('persists and rolls back only the failed reach', () => {
    const r = { ...voyage(), distance: REACH - 1, fires: GOAL, score: 600, longest: 3 };
    advance(r, 2 / pace[0], 0, null, () => undefined);
    expect(r.stage).toBe(1);
    expect(restore(JSON.stringify(r))).toEqual(r);
    advance(r, 7, 0, 1, () => undefined);
    expect(retry(r)).toMatchObject({ stage: 1, carried: GOAL, fires: 0, score: 600, longest: 3 });
    expect(restore('broken')).toBeNull();
    expect(restore(JSON.stringify({ ...r, stage: 3 }))).toBeNull();
  });
});
