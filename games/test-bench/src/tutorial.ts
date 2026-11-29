import { getTrack } from './tracks';
import type { TrackDefinition } from './types';

/** The short practice lane uses the same surfaces and vehicle physics as a cup. */
export function createTutorialTrack(): TrackDefinition {
  return {
    ...getTrack('fragile'),
    length: 28,
    orderedGates: [{ id: 'lesson-gate', x: 0, z: 18, width: 7.2 }],
    unload: { minX: -1.8, maxX: 1.8, minZ: 21, maxZ: 25 },
    // Separate the small bumps so the beginner can release the throttle
    // between them. Closely spaced tall ribs can let a fast car skip a bump
    // while a slower car catches each one, obscuring the lesson's comparison.
    ribs: [8, 10, 12].map(z => ({ z, height: 0.08, smoothSide: -1 as const })),
    ramp: undefined,
    restorePads: [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 19, yaw: 0 }],
  };
}
