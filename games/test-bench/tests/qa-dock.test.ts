import { expect, it } from 'vitest';
import { chooseBrowserKeyboardInput } from '../scripts/qa-driver';
import { PRESETS } from '../src/catalog';
import { createPhysicsLane, NEUTRAL_INPUT } from '../src/physics';
import { getTrack } from '../src/tracks';

it.each([2, 6, 15])('loads through ordinary quantized keys with %i-tick feedback, including a real dock overshoot', async feedbackTicks => {
  for (const overshot of [false, true]) {
    const track = getTrack('fragile');
    const lane = await createPhysicsLane({ blueprint: PRESETS.gentle, track });
    let snapshot = lane.snapshot(), reverseCommands = 0;
    try {
      if (overshot) {
        // Drive and stop physically in the observed no-load/no-reset gap.
        // No checkpoint, pose, speed, damage or cargo state is injected.
        for (let tick = 0; tick < 1200 && snapshot.car.position.z < 4.45; tick++) snapshot = lane.step({ throttle: snapshot.car.speed < 1 ? 1 : 0, steering: 0, brake: snapshot.car.speed > 1.1 });
        for (let tick = 0; tick < 60; tick++) snapshot = lane.step(NEUTRAL_INPUT);
        expect(snapshot.car.position.z).toBeGreaterThan(4.1);
        expect(snapshot.car.position.z).toBeLessThan(5.12);
        expect(snapshot.interaction).toBe('none');
        expect(snapshot.cargo.every(item => item.status === 'at-dock')).toBe(true);
      }
      let input = { throttle: 0, steering: 0, brake: true };
      let loaded = false;
      for (let tick = 0; tick < 600 && !loaded; tick++) {
        if (tick % feedbackTicks === 0) {
          const { decision, steering } = chooseBrowserKeyboardInput(snapshot, track);
          expect(decision.restore).toBe(false);
          input = { throttle: decision.input.throttle > .05 ? 1 : decision.input.throttle < -.05 ? -1 : 0, steering, brake: decision.input.brake };
          if (input.throttle < 0) reverseCommands++;
          if (decision.interact) loaded = lane.interact();
        }
        snapshot = lane.step(input);
      }
      expect(loaded).toBe(true);
      expect(snapshot.cargo.every(item => item.status === 'secured' && item.health === 100)).toBe(true);
      expect(snapshot.resets).toBe(0);
      expect(reverseCommands > 0).toBe(overshot);
    } finally { lane.dispose(); }
  }
});
