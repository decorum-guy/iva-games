import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { batteryPresentation } from '../src/client/batteryPresentation';
import { floorAt, floorHeight, getLevel } from '../src/core/level';
import type { PublicBattery } from '../src/core/types';

describe('floor support while dragging the real-size battery', () => {
  for (const slope of [false, true]) for (const handle of [0, 1]) it(`${slope ? 'ramp' : 'flat'}: one holder ${handle} leaves a grounded free end`, () => {
    const level = getLevel('pump'), floor = level.floors.find(f => slope ? Math.abs(f.slopeX) + Math.abs(f.slopeZ) > 0 : !f.slopeX && !f.slopeZ)!;
    const battery: PublicBattery = { id: 'test', position: { x: floor.x, y: floor.y, z: floor.z }, yaw: 0.4, zoneId: floor.zoneId, holders: handle === 0 ? ['human', null] : [null, 'human'], installed: false, socket: null, revision: 0, obstruction: null };
    const pose = batteryPresentation(battery, level);
    const gaps = [-0.475, 0.475].flatMap(x => [-0.278, 0.278].map(z => {
      const point = new THREE.Vector3(x, -0.0025, z).applyQuaternion(pose.quaternion).add(pose.position);
      const beneath = floorAt(level, point.x, point.z)!;
      return point.y - floorHeight(beneath, point.x, point.z);
    }));
    expect(Math.min(...gaps)).toBeCloseTo(0.003, 5);
    expect(gaps.every(gap => gap >= 0)).toBe(true);
    const held = new THREE.Vector3(handle === 0 ? -0.62 : 0.62, 0.32, 0).applyQuaternion(pose.quaternion).add(pose.position);
    battery.holders = ['human', 'partner'];
    const pair = batteryPresentation(battery, level);
    const raised = new THREE.Vector3(handle === 0 ? -0.62 : 0.62, 0.32, 0).applyQuaternion(pair.quaternion).add(pair.position);
    expect(raised.y - held.y).toBeGreaterThan(0.08);
  });
});
