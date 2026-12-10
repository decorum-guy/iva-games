import * as THREE from 'three';
import { CHANDELIER_HAND_HEIGHT } from '../games/physical';
import type { CharacterRig } from './models';

// The mitts meet around the tether in front of the forehead. The small depth
// offset stays inside the contact capsule; the simulation shares the grip's
// height. Use the rendered rig, including interpolation, for the visible rope.
const PALM = new THREE.Vector3(0, -0.522, 0.036);
const GRIP = new THREE.Vector3(0, CHANDELIER_HAND_HEIGHT, 0.23);
const direction = new THREE.Vector3();
const palmDirection = PALM.clone().normalize();

export function poseChandelierGrip(rig: CharacterRig): void {
  rig.body.position.y = 0;
  rig.body.rotation.x = 0;
  rig.body.rotation.z = 0;
  for (const [arm, side] of [[rig.leftArm, -1], [rig.rightArm, 1]] as const) {
    direction.copy(GRIP);
    direction.x = side * 0.035;
    direction.sub(arm.position);
    arm.scale.setScalar(direction.length() / PALM.length());
    arm.quaternion.setFromUnitVectors(palmDirection, direction.normalize());
  }
}

export function chandelierGripPosition(rig: CharacterRig, target: THREE.Vector3): THREE.Vector3 {
  rig.body.updateWorldMatrix(true, false);
  return rig.body.localToWorld(target.copy(GRIP));
}
