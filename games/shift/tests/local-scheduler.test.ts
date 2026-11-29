import { afterEach, describe, expect, it, vi } from 'vitest';
import * as core from '../src/core';
import type { ShiftView } from '../src/core';
import { createLesson } from '../src/ui/lesson';
import { useLocalSession } from '../src/ui/session';

// Run the actual hook's effect/timer without a renderer. Wakes are deliberately
// coalesced: fake timers that replay every interval would hide this regression.
const hooks = vi.hoisted(() => ({
  effects: [] as (() => void | (() => void))[],
  states: [] as { value: unknown }[],
}));
vi.mock('react', () => ({
  useRef: <T>(value: T) => ({ current: value }),
  useCallback: <T>(callback: T) => callback,
  useEffect: (effect: () => void | (() => void)) => { hooks.effects.push(effect); },
  useState: <T>(initial: T | (() => T)) => {
    const slot = { value: typeof initial === 'function' ? (initial as () => T)() : initial };
    hooks.states.push(slot);
    return [slot.value, (next: T | ((previous: T) => T)) => { slot.value = typeof next === 'function' ? (next as (previous: T) => T)(slot.value) : next; }];
  },
}));

let cleanup: (() => void) | undefined;
function mount(role: 'pilot' | 'navigator' = 'pilot', saved?: ReturnType<typeof createLesson>) {
  cleanup?.();
  hooks.effects.length = 0; hooks.states.length = 0;
  let now = 0, hidden = false, timer: (() => void) | undefined;
  const listeners = new Map<string, Set<() => void>>();
  const addEventListener = (name: string, callback: () => void) => { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name)!.add(callback); };
  const removeEventListener = (name: string, callback: () => void) => { listeners.get(name)?.delete(callback); };
  const values = new Map<string, string>();
  if (saved) values.set('iva-shift.practice.v1', JSON.stringify(saved));
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: vi.fn((key: string, value: string) => { values.set(key, value); }) };
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('document', { get hidden() { return hidden; }, addEventListener, removeEventListener });
  vi.stubGlobal('window', { setInterval: (callback: () => void) => { timer = callback; return 1; }, clearInterval: () => {}, addEventListener, removeEventListener });
  const session = useLocalSession({ settings: { arena: 'foundry', teamSize: 2, rotateRoles: false, difficulty: 'easy' }, role, seed: 14, ...(saved ? { resume: true } : { lesson: role }) });
  const cleanups = hooks.effects.map(effect => effect()).filter((value): value is () => void => typeof value === 'function');
  cleanup = () => { for (const value of cleanups) value(); cleanup = undefined; };
  return {
    session, storage, values,
    get view() { return hooks.states[0].value as ShiftView; },
    at(value: number) { now = value; },
    wake(value: number) { now = value; expect(timer).toBeTypeOf('function'); timer!(); },
    visibility(value: boolean, time: number) { now = time; hidden = value; for (const listener of listeners.get('visibilitychange') ?? []) listener(); },
  };
}
afterEach(() => { cleanup?.(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const down = { moveX: 0, moveZ: 1, aim: 0, fireHeld: false };
const stop = { moveX: 0, moveZ: 0, aim: 0, fireHeld: false };

describe('local fixed-step scheduler under coalesced browser timers', () => {
  it.each([6, 12, 36])('keeps 30 Hz over 1.2 seconds with only %i timer wakes', wakes => {
    const game = mount();
    for (let n = 1; n <= wakes; n++) game.wake(n * 1200 / wakes);
    expect(game.view.tick).toBe(36);
    expect(game.view.phaseEndsAtTick).toBe(54_000);
  });

  it('applies a held input only between its keydown/keyup timestamps during catch-up', () => {
    const game = mount();
    game.at(150); game.session.setInput(down);
    game.at(450); game.session.setInput(stop);
    game.wake(600); game.wake(600); game.wake(600);
    expect(game.view.tick).toBe(18);
    const actor = game.view.actors.find(value => value.seatId === 'self')!;
    expect(actor.spaceId).toBe('A');
    expect(actor.z).toBeCloseTo(9 * 4.6 / 30, 8);
  });

  it('queues a discrete action once at its own wall-clock deadline', () => {
    const game = mount('navigator'), step = vi.spyOn(core, 'stepMatch');
    game.at(150);
    game.session.send({ type: 'shift', actionId: 'causal-room-shift', roomId: 'O', expectedBoardRevision: game.view.boardRevision, roundId: game.view.round, controllerEpoch: game.view.self.controllerEpoch });
    game.wake(600); game.wake(600); game.wake(600);
    const calls = step.mock.calls.flatMap(([, commands]) => commands ?? []).filter(({ command }) => command.type !== 'input' && command.actionId === 'causal-room-shift');
    expect(calls).toHaveLength(1);
    expect(hooks.states[2].value).toMatchObject({ actionId: 'causal-room-shift', accepted: true, tick: 5 });
    expect(game.view.stats.self.shifts).toBe(1);
  });

  it('resets elapsed debt and held input across pause and hidden-tab suspension', () => {
    const game = mount();
    game.session.setInput(down); game.wake(200);
    expect(game.view.tick).toBe(6);
    const before = game.view.actors.find(actor => actor.seatId === 'self')!.z;
    game.at(225); game.session.setPaused(true); game.wake(2000);
    expect(game.view.tick).toBe(6);
    game.at(2100); game.session.setPaused(false); game.wake(2200);
    expect(game.view.tick).toBe(9);
    game.visibility(true, 2200); game.visibility(false, 60_000); game.wake(60_100);
    expect(game.view.tick).toBe(12);
    expect(game.view.actors.find(actor => actor.seatId === 'self')!.z).toBeCloseTo(before, 8);
  });

  it('bounds each catch-up batch but retains the remaining visible stall debt', () => {
    const game = mount();
    game.wake(6000); expect(game.view.tick).toBe(8);
    game.wake(6000); expect(game.view.tick).toBe(16);
    for (let n = 0; n < 21; n++) game.wake(6000);
    expect(game.view.tick).toBe(180);
    game.wake(6000); expect(game.view.tick).toBe(180);
  });

  it('stops on the real finish tick without post-finish stepping or repeated saves', () => {
    const saved = createLesson('pilot');
    saved.state.phase = 'intermission'; saved.state.phaseEndsAtTick = 3; saved.state.pendingMatchEnd = true; saved.state.score.teal = 3;
    const game = mount('pilot', saved), step = vi.spyOn(core, 'stepMatch');
    game.wake(1000);
    expect(game.view).toMatchObject({ phase: 'finished', tick: 3, phaseEndsAtTick: 3, winner: 'teal' });
    const calls = step.mock.calls.length, writes = game.storage.setItem.mock.calls.length;
    game.wake(2000); game.wake(10_000);
    expect(step.mock.calls).toHaveLength(calls);
    expect(game.storage.setItem.mock.calls).toHaveLength(writes);
    expect(game.view.tick).toBe(3);
  });
});
