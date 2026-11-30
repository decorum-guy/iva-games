import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HotelArt } from './models';
import { chandelierGripPosition, poseChandelierGrip } from './chandelier-grip';
import { CHANDELIER_HAND_HEIGHT } from '../games/physical';

describe('chandelier tether contact', () => {
  it('keeps both palms around the rendered tether while moving and turning', () => {
    const art = new HotelArt();
    const rig = art.createCharacter('#cca95e');
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      rig.root.position.set(1.3, 1.7, -2.4);
      rig.body.rotation.set(0.2, angle, 0.1);
      poseChandelierGrip(rig);
      const grip = chandelierGripPosition(rig, new THREE.Vector3());
      expect(grip.y - rig.root.position.y).toBeCloseTo(CHANDELIER_HAND_HEIGHT, 8);
      for (const arm of [rig.leftArm, rig.rightArm]) {
        arm.updateWorldMatrix(true, false);
        const palm = arm.localToWorld(new THREE.Vector3(0, -0.522, 0.036));
        // The rope fits between the mitts (radius .05); neither hand floats.
        expect(palm.distanceTo(grip)).toBeLessThan(0.04);
      }
      expect(Math.hypot(grip.x - rig.root.position.x, grip.z - rig.root.position.z)).toBeLessThan(0.34);
    }
    art.dispose();
  });
});
