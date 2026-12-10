import { expect, it } from 'vitest';
import { chooseBrowserKeyboardInput, observedKeyboardInputPeriod, observeKeyboardDecision } from '../scripts/qa-driver';
import { PRESETS } from '../src/catalog';
import { createPhysicsLane } from '../src/physics';
import { getTrack } from '../src/tracks';

/** Actual Rapier driving under explicitly synthetic regular observations.
 * There is no browser/transport here, and no injected pose, cargo or clock.
 * This verifies the external controller, not game/device performance. */
it.each(Array.from({ length: 14 }, (_, i) => i + 2))('drives Precision through real quantized inputs observed every %i ticks', async feedbackTicks => {
  const track = getTrack('precision', true);
  const lane = await createPhysicsLane({ blueprint: { ...PRESETS.gentle, 'aux-right': null }, track });
  let snapshot = lane.snapshot();
  let input = { throttle: 0, steering: 0, brake: true };
  try {
    while (!snapshot.finished) {
      if (snapshot.tick % feedbackTicks === 0) {
        const time = snapshot.tick * 1000 / 60;
        const { decision, steering } = chooseBrowserKeyboardInput(snapshot, track, {
          snapshotTimeMs: time, nowMs: time, delayMs: 0, sentSteering: [],
          commandIntervalMs: feedbackTicks * 1000 / 60,
        });
        input = { throttle: decision.input.throttle > .05 ? 1 : 0, steering, brake: decision.input.brake };
        if (decision.interact) lane.interact();
        // A failure must remain a failed attempt; this fixture does not reset.
        expect(decision.restore).toBe(false);
      }
      snapshot = lane.step(input);
    }
    expect(snapshot.gatesPassed).toBe(4);
    expect(snapshot.result).toMatchObject({ finished: true, delivered: 3, resets: 0 });
    expect(snapshot.result!.elapsedTicks).toBeLessThan(3900);
    expect(snapshot.cargo.every(item => item.status === 'deposited' && item.health > 0)).toBe(true);
  } finally { lane.dispose(); }
});

it('keeps actual decision and input publication periods separate and resets decision scope', () => {
  const history = [100, 100, 200, 300, 300, 400].map(due => ({ due, steering: 0 }));
  expect(observedKeyboardInputPeriod(history)).toBe(100);
  let observed = observeKeyboardDecision(null, 'connection1/match/epoch/stage1/phase9', 100);
  for (const time of [125, 150, 175, 200]) observed = observeKeyboardDecision(observed.state, observed.state.scope, time);
  expect(observed.periodMs).toBe(25);
  expect(observed.intervalMs).toBe(25);
  const changed = observeKeyboardDecision(observed.state, 'connection2/match/epoch2/stage1/phase11', 2000);
  expect(changed.state.intervals).toEqual([]);
  expect(changed.intervalMs).toBeNull();
  expect(changed.periodMs).toBe(1000 / 30);
  expect(observedKeyboardInputPeriod([])).toBe(1000 / 30);
  expect(observeKeyboardDecision(observed.state, observed.state.scope, 1).state.intervals).toEqual([]);
});
