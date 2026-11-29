import * as THREE from 'three';
import { BATTERY_SIZE, floorAt, floorHeight } from '../core/level';
import type { KnockLevel, PublicBattery } from '../core/types';

const UP = new THREE.Vector3(0, 1, 0);

/** The rules position is a floor anchor. One carrier drags the free end on
 * the ground; only two carriers lift the whole crate clear of the floor. */
export function batteryPresentation(battery: PublicBattery, level: KnockLevel): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const holders = battery.holders.filter(Boolean).length;
  const floor = floorAt(level, battery.position.x, battery.position.z);
  const quaternion = new THREE.Quaternion().setFromAxisAngle(UP, battery.yaw);
  if (!battery.installed && holders < 2 && floor) {
    const normal = new THREE.Vector3(-floor.slopeX, 1, -floor.slopeZ).normalize();
    quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, normal));
    if (holders === 1) quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), battery.holders[0] ? -0.08 : 0.08));
  }
  const position = new THREE.Vector3(battery.position.x, battery.position.y, battery.position.z);
  if (holders === 2 || battery.installed) position.y += battery.installed ? 0.14 : 0.33;
  else {
    // Include the rubber bumpers, which extend 2.5 mm below the chassis.
    let support = -Infinity;
    for (const x of [-BATTERY_SIZE.x / 2, BATTERY_SIZE.x / 2]) for (const z of [-0.278, 0.278]) {
      const corner = new THREE.Vector3(x, -0.0025, z).applyQuaternion(quaternion);
      const surface = floorAt(level, position.x + corner.x, position.z + corner.z);
      if (surface) support = Math.max(support, floorHeight(surface, position.x + corner.x, position.z + corner.z) - corner.y);
    }
    if (Number.isFinite(support)) position.y = support + 0.003;
  }
  return { position, quaternion };
}

export function batteryFacing(root: THREE.Object3D): number {
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(root.quaternion);
  return Math.atan2(-axis.z, axis.x);
}
