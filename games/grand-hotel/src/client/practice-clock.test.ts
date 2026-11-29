import { expect, it } from 'vitest';
import { applyHotelAction, createHotelState } from '../engine';
import type { GameId } from '../types';
import { advancePractice, PracticeClock } from './practice-clock';

function practice(gameId: GameId, ready = true) {
  const state = createHotelState({
    seed: 871,
    participants: ['one', 'two'].map((id, seatIndex) => ({
      participantId: id,
      playerId: id,
      displayName: id,
      seatIndex,
      controller: { kind: 'human' as const, playerId: id },
    })),
    settings: {
      mode: 'custom',
      playlist: [{ gameId, rounds: 2 }],
      shuffle: false,
    },
  });
  if (ready)
    for (const id of ['one', 'two'])
      applyHotelAction(state, id, { phaseId: state.phaseId, action: { kind: 'ready' } });
  return state;
}

const cases: { gameId: GameId; seconds: number; interval: number }[] = [
  ...[50, 200, 500, 1100, 1500, 3000].map((interval) => ({
    gameId: 'second-take' as const,
    seconds: 35,
    interval,
  })),
  ...[500, 1100, 1500, 3000].map((interval) => ({
    gameId: 'lift' as const,
    seconds: 55,
    interval,
  })),
];
it.each(cases)(
  '$gameId reaches its real $seconds-second result with $interval ms callbacks',
  ({ gameId, seconds, interval }) => {
    const state = practice(gameId);
    const clock = new PracticeClock();
    clock.sample(0, true);
    for (let now = interval; now <= seconds * 1000 + interval; now += interval) {
      advancePractice(state, clock.sample(now, true).simulationMs);
      if (now < seconds * 1000) expect(state.phase).toBe('playing');
      if (state.phase !== 'playing') break;
    }
    expect(state.phase).toBe('round-result');
    expect(state.results).toHaveLength(1);
    expect(state.arena.elapsed).toBeGreaterThanOrEqual(seconds - 0.001);
    expect(state.arena.elapsed).toBeLessThanOrEqual(seconds + 0.051);
  },
);

it('discards a hidden or explicitly paused interval and resumes from the same point', () => {
  const clock = new PracticeClock();
  clock.sample(0, true);
  expect(clock.sample(50, true).simulationMs).toBe(50);
  clock.sample(70, false);
  clock.reset(60000);
  expect(clock.sample(60050, true).simulationMs).toBe(0);
  expect(clock.sample(60100, true).simulationMs).toBe(50);
});

it('discards a known lifecycle suspension after an explicit baseline reset', () => {
  const clock = new PracticeClock();
  clock.sample(0, true);
  expect(clock.sample(200, true).simulationMs).toBe(200);
  clock.reset(200);
  clock.reset(120000);
  expect(clock.sample(120050, true).simulationMs).toBe(0);
  expect(clock.sample(120250, true)).toEqual({ simulationMs: 200, animationSeconds: 0.1 });
});

it('retains a long foreground stall but stops at the current round result', () => {
  const state = practice('second-take');
  const clock = new PracticeClock();
  clock.sample(0, true);
  const sample = clock.sample(120000, true);
  expect(sample).toEqual({ simulationMs: 120000, animationSeconds: 0.1 });
  advancePractice(state, sample.simulationMs);
  expect(state.phase).toBe('round-result');
  expect(state.results).toHaveLength(1);
  expect(state.roundIndex).toBe(0);
  expect(state.phaseTime).toBeLessThan(0.251);
});

it('does not spend a large catch-up budget on an idle briefing', () => {
  const state = practice('second-take', false);
  const before = structuredClone(state);
  advancePractice(state, 86400000);
  expect(state).toEqual(before);
});

it('does not charge time spent reading a briefing to the round started afterwards', () => {
  const state = practice('second-take', false);
  const clock = new PracticeClock();
  clock.sample(0, false);
  clock.sample(60000, false);
  for (const id of ['one', 'two'])
    applyHotelAction(state, id, { phaseId: state.phaseId, action: { kind: 'ready' } });
  advancePractice(state, clock.sample(60050, true).simulationMs);
  expect(state.arena.elapsed).toBe(0);
  advancePractice(state, clock.sample(60100, true).simulationMs);
  expect(state.arena.elapsed).toBeCloseTo(0.05, 6);
});
