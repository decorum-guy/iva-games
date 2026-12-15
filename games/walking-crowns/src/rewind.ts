import type { Lens } from './camera';
import { gateFrame, projectFilm, type Episode } from './film';
import type { Cast } from './folk';
import { HZ, type Valley } from './model';

/**
 * A paused jump has no elapsed wall time. Rebuild the camera's lead and the
 * actors' planted steps from the beginning of this short public recording.
 * Do not run game logic, play old sounds or submit geometry to the GPU.
 * The caller paints the requested tick once, after this lead-in.
 */
export function rewindFilm(recap: Valley, clip: Episode, frame: number, reduced: boolean,
  lens: Lens, cast: Cast) {
  lens.reset();
  cast.reset();
  const driver = clip.encounter.seat;
  const dt = 1 / HZ;
  const start = frame >= gateFrame(clip) ? gateFrame(clip) : 0;
  for (let i = start; i < frame; i++) {
    const { w, at } = projectFilm(recap, clip, i * dt);
    lens.update(w, driver, dt, reduced, 'valley', undefined, cast.rigs);
    cast.draw(undefined, w, driver, at, dt, reduced, lens.visible);
  }
}
