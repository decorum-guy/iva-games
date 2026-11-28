import { expect, it } from 'vitest';
import { applyHotelAction, createHotelState } from '../engine';
import { advanceHotel } from '../engine';
import { PracticeClock } from './practice-clock';

it.each([50, 200, 500])(
  'a 35-second round still ends after 35 seconds with %d ms render intervals',
  (interval) => {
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
        playlist: [{ gameId: 'second-take', rounds: 1 }],
        shuffle: false,
      },
    });
    for (const id of ['one', 'two'])
      applyHotelAction(state, id, { phaseId: state.phaseId, action: { kind: 'ready' } });
    const clock = new PracticeClock();
    clock.sample(0, true);
    for (let now = interval; now <= 35000 + interval; now += interval) {
      const sample = clock.sample(now, true);
      for (let budget = sample.simulationMs; budget > 0; budget -= 250)
        advanceHotel(state, Math.min(250, budget));
      if (now < 35000) expect(state.phase).toBe('playing');
    }
    expect(state.phase).toBe('round-result');
    expect(state.results).toHaveLength(1);
    expect(state.arena.elapsed).toBeCloseTo(35, 1);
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

it('does not replay a suspended process gap or pass a giant animation step', () => {
  const clock = new PracticeClock();
  clock.sample(0, true);
  expect(clock.sample(120000, true)).toEqual({ simulationMs: 0, animationSeconds: 0.1 });
  expect(clock.sample(120200, true)).toEqual({ simulationMs: 200, animationSeconds: 0.1 });
});
