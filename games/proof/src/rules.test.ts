import { describe, expect, it } from 'vitest';
import { practiceEntry, advance, canPrint, danger, fresh, limit, moves, remainingMark, restore, roller } from './rules';
import type { Action, Role, State, Tool } from './rules';

const next: Action = { type: 'next' };
const step = (role: Role, to: number, tool = false): Action => ({ type: 'turn', role, to, tool });
const first: Action[] = [next, next, step('ruta', 5), step('ruta', 7), step('ruta', 9), next, next];
const laundry = [
  step('ruta', 23),
  step('lev', 17),
  step('lev', 8),
  step('lev', 1),
  step('ruta', 3),
  step('ruta', 4),
  step('lev', 12),
];
const foundry = [
  step('ruta', 24),
  step('ruta', 14),
  step('ruta', 12),
  step('lev', 17),
  step('lev', 6),
  step('lev', 13),
  step('lev', 4),
];
const signatures = [
  step('ruta', 21),
  step('ruta', 11),
  step('ruta', 10),
  step('ruta', 0),
  step('lev', 14),
  step('ruta', 4),
  step('lev', 7),
  step('lev', 16),
  step('lev', 13),
];
const seal = [
  step('lev', 16),
  step('ruta', 23),
  step('ruta', 18),
  step('ruta', 8),
  step('ruta', 7),
  step('ruta', 2),
  step('ruta', 4),
  step('lev', 13),
];
function play(log: Action[], start = fresh()) {
  return log.reduce((s, a) => {
    const n = advance(s, a);
    expect(n).not.toBe(s);
    return n;
  }, start);
}
const learn = (tool: Tool): Action => ({ type: 'learn', tool });
describe('composing a new edition', () => {
  it('resolves a capture before the captured blot can spill ink', () => {
    const s = play([next, next, step('ruta', 5)]);
    expect(danger(s).has(5)).toBe(true);
    const n = advance(s, step('ruta', 7));
    expect(n.last?.lifted).toBe(true);
    expect(n.last?.hit).toBe(0);
    expect(n.blocks).toHaveLength(0);
  });
  it('requires both hands on the second form', () => {
    const s = play([...first, learn('pad'), ...foundry.slice(0, 3)]);
    expect(s.pieces.lev).toBe(20);
    expect(s.found).toEqual(['foundry']);
    expect(canPrint(s)).toBe(false);
    expect(remainingMark(s, 1)).toBeUndefined();
    expect(play(foundry.slice(3), s).phase).toBe('proof');
  });
  it('marks an active tool spent exactly once', () => {
    const s = play([...first, learn('bridge'), step('ruta', 22)]);
    const ordinary = moves(s, 'ruta');
    // Place a divider in the ray by moving along the open file toward C4.
    const options = moves(s, 'ruta', true).filter((n) => !ordinary.includes(n));
    expect(options.length).toBeGreaterThan(0);
    const after = advance(s, step('ruta', options[0], true));
    expect(after.spent).toBe(true);
    expect(moves(after, 'ruta', true)).toEqual(moves(after, 'ruta'));
    const p = play([...first, learn('pad')]);
    const protectedMove = advance(p, step('ruta', 24, true));
    expect(protectedMove.last?.hit).toBe(0);
    expect(protectedMove.spent).toBe(true);
    expect(advance(protectedMove, step('ruta', 14, true))).toBe(protectedMove);
  });
  it.each([
    ['foundry', foundry],
    ['laundry', laundry],
  ] as const)('prints both endings from %s with either tool and reload', (place, second) => {
    for (const tool of ['bridge', 'pad'] as const)
      for (const [kind, moveset] of [
        ['seal', seal],
        ['signatures', signatures],
      ] as const) {
        const entry = [...first, learn(tool), ...second, next, next, next];
        let s = play(entry);
        expect(s.sheets).toBe(place === 'foundry' ? 4 : 3);
        expect(limit(s)).toBe(place === 'laundry' ? 13 : 10);
        expect(roller(s)).toHaveLength(5);
        // The lower-health route has a different safe opening.
        const options =
          place === 'laundry' && kind === 'signatures'
            ? [
                step('lev', 14),
                step('ruta', 21),
                step('ruta', 11),
                step('lev', 7),
                step('ruta', 10),
                step('ruta', 0),
                step('ruta', 4),
                step('lev', 16),
                step('lev', 13),
              ]
            : moveset;
        const log = [...entry, ...options];
        s = play(options, s);
        expect(s.phase).toBe('proof');
        log.push(next);
        s = advance(s, next);
        expect(s.phase).toBe('ending');
        expect(s.edition).toContain(place);
        expect(s.edition.includes('seal')).toBe(kind === 'seal');
        expect(restore(JSON.stringify({ v: 2, log }))?.state).toEqual(s);
      }
  });
  it('returns a spoiled form to its initial position with its route and chosen tool', () => {
    const s = play([...first, learn('pad'), ...foundry, next, next, next]);
    let current: State = s;
    while (current.phase === 'board') current = advance(current, step('ruta', moves(current, 'ruta')[0]));
    expect(current.phase).toBe('lost');
    const retry = advance(current, { type: 'retry' });
    expect(retry).toMatchObject({
      phase: 'board',
      turn: 0,
      edition: s.edition,
      sheets: 4,
      tool: 'pad',
      spent: false,
    });
  });
  it('rejects invalid logs and impossible moves', () => {
    for (const bad of [
      { v: 2, log: [step('ruta', 2)] },
      { v: 2, log: [{ type: 'learn', tool: 'laser' }] },
      { v: 20, log: [] },
    ])
      expect(restore(JSON.stringify(bad))).toBeNull();
  });
});

it('carries a practice print into the next form with a replayable campaign save', () => {
  const opening = practiceEntry();
  expect(opening.state.phase).toBe('board');
  const log = [...opening.log, step('ruta', 5), step('ruta', 7), step('ruta', 9), next];
  const saved = restore(JSON.stringify({ v: 2, log }));
  expect(saved?.state.chapter).toBe(1);
  expect(saved?.state.edition).toEqual(['thumb']);
  expect(saved?.state.phase).toBe('scene');
});
