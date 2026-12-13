import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/catalog';
import { createPhysicsLane, NEUTRAL_INPUT } from '../src/physics';
import type { LanePhysics } from '../src/physics';
import { createTutorialTrack, deliveryHint } from '../src/tutorial';
import type { DriveInput } from '../src/types';
import { LEGACY_PHYSICS_VERSION } from '../src/types';

async function loadedTutorial(physicsVersion?: string, legacyCourse = false, frontAxle: 'terrain' | 'high' = 'terrain') {
  const track = createTutorialTrack();
  if (legacyCourse) track.ribs = [10, 11, 12].map(z => ({ z, height: 0.10, smoothSide: -1 as const }));
  const lane = await createPhysicsLane({
    blueprint: { ...PRESETS.universal, 'front-axle': frontAxle },
    track, cargoCount: 1, raceLimitTicks: 60 * 240, physicsVersion,
  });
  for (let tick = 0; tick < 90; tick++) lane.advance(NEUTRAL_INPUT);
  for (let tick = 0; tick < 1200; tick++) {
    const car = lane.observe().car;
    if (car.position.z > 2.65) {
      lane.advance(NEUTRAL_INPUT);
      if (car.speed < 0.1) break;
    } else {
      lane.advance({ throttle: car.speed < 1.5 ? 1 : 0, steering: 0, brake: car.speed > 1.7 });
    }
  }
  expect(lane.interact()).toBe(true);
  return lane;
}

function settle(lane: LanePhysics) {
  for (let tick = 0; tick < 120; tick++) lane.advance(NEUTRAL_INPUT);
  return lane.snapshot();
}

describe('the actual tutorial lane', () => {
  it('retains the old projected tire response when continuing an untagged v1 checkpoint', async () => {
    const lane = await loadedTutorial(LEGACY_PHYSICS_VERSION, true);
    let restored: LanePhysics | undefined;
    try {
      let input: DriveInput = NEUTRAL_INPUT;
      for (let tick = 0; tick < 2700; tick++) {
        if (tick % 12 === 0) {
          const speed = Number(lane.observe().car.speed.toFixed(1));
          input = speed > 0.97 ? NEUTRAL_INPUT
            : { throttle: speed < 0.85 ? 1 : 0, steering: 0, brake: false };
        }
        lane.advance(input);
      }
      // This recorded v1 failure is deliberately retained for already pinned
      // candidate matches; new v2 lanes above must cross the same real ribs.
      expect(lane.observe().car.position.z).toBeGreaterThan(10);
      expect(lane.observe().car.position.z).toBeLessThan(11);
      const checkpoint = lane.checkpoint();
      delete checkpoint.physicsVersion;
      restored = await createPhysicsLane({ blueprint: lane.blueprint, track: lane.track, snapshot: checkpoint });
      for (let tick = 0; tick < 120; tick++) {
        const throttle = { throttle: 1, steering: 0, brake: false };
        lane.advance(throttle); restored.advance(throttle);
      }
      expect(restored.snapshot()).toEqual(lane.snapshot());
      expect(restored.checkpoint().physicsVersion).toBe(LEGACY_PHYSICS_VERSION);
    } finally { lane.dispose(); restored?.dispose(); }
  });
  it.each((['terrain', 'high'] as const).flatMap(axle => [3, 12, 15, 18, 24, 30].map(interval => [axle, interval] as const)))('allows a slow loaded crossing on the %s axle with speed decisions every %i ticks', async (axle, interval) => {
    const fast = await loadedTutorial(undefined, false, axle);
    let fastIntegrity: number;
    try {
      for (let tick = 0; tick < 1500 && fast.observe().car.position.z < 13.5; tick++) {
        fast.advance({ throttle: 1, steering: 0, brake: false });
      }
      const result = settle(fast);
      expect(result.events.some(event => event.kind === 'damaged')).toBe(true);
      fastIntegrity = result.cargo[0].health;
    } finally { fast.dispose(); }

    const slow = await loadedTutorial(undefined, false, axle);
    try {
      let input: DriveInput = NEUTRAL_INPUT;
      for (let tick = 0; tick < 2700 && slow.observe().car.position.z < 14; tick++) {
        if (tick % interval === 0) {
          // The actual HUD rounds speed to one decimal. These varied sampling
          // intervals exercise deliberate short throttle/brake presses, not a
          // perfect controller with privileged sub-tick physics observations.
          const speed = Number(slow.observe().car.speed.toFixed(1));
          input = speed > 0.97 ? NEUTRAL_INPUT
            : { throttle: speed < 0.85 ? 1 : 0, steering: 0, brake: false };
        }
        slow.advance(input);
      }
      const crossed = slow.snapshot();
      expect(crossed.car.position.z).toBeGreaterThanOrEqual(13.5);
      expect(crossed.car.charge).toBeGreaterThan(0);
      const result = settle(slow);
      expect(result.cargo[0].status).toBe('secured');
      expect(result.cargo[0].health).toBeGreaterThan(0);
      expect(result.cargo[0].health).toBeGreaterThan(fastIntegrity!);
    } finally { slow.dispose(); }
  });
});

it('guides the driver back to the pad after clearing the gate, including a restart', async () => {
  const run = await loadedTutorial();
  try {
    const track = createTutorialTrack();
    const lane = run.snapshot();
    expect(deliveryHint(lane, track, 'ru')).toContain('между стойками');
    lane.gatesPassed = 1;
    lane.car.position.z = 27.9;
    expect(deliveryHint(lane, track, 'ru')).toContain('Вернись');
    expect(deliveryHint(lane, track, 'en')).toContain('overshot');
    lane.car.position.z = track.unload.maxZ;
    lane.car.speed = 0.61;
    expect(deliveryHint(lane, track, 'ru')).toContain('Тормози');
    lane.car.speed = 0.6;
    expect(deliveryHint(lane, track, 'ru')).toContain('выгрузка');
    lane.cargo[0].status = 'at-dock';
    expect(deliveryHint(lane, track, 'ru')).toContain('загрузи');
  } finally { run.dispose(); }
});
