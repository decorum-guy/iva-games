import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceBatteryPresentation, batteryPresentation } from '../src/client/batteryPresentation';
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

describe('dragging over actual Pump ramp junctions between server snapshots', () => {
  it('lets a released pair load descend smoothly before keeping its free end grounded', () => {
    const level = getLevel('pump'), battery: PublicBattery = { id: 'release', position: { x: 0, y: 0, z: 36 }, yaw: 0, zoneId: 'D', holders: ['human', 'partner'], installed: false, socket: null, revision: 0, obstruction: null };
    const initial = batteryPresentation(battery, level), root = new THREE.Object3D();
    root.position.copy(initial.position); root.quaternion.copy(initial.quaternion);
    battery.holders[1] = null;
    advanceBatteryPresentation(root, battery, level, 1 / 60);
    expect(root.position.y).toBeLessThan(initial.position.y);
    expect(root.position.y).toBeGreaterThan(0.19);
    for (let frame = 0; frame < 90; frame++) advanceBatteryPresentation(root, battery, level, 1 / 60);
    const ground = batteryPresentation(battery, level);
    expect(root.position.y).toBeCloseTo(ground.position.y, 5);
  });

  for (const fps of [30, 60, 144]) for (const handle of [0, 1]) for (const reverse of [false, true]) for (const axis of ['x', 'z'] as const) {
    it(`${fps}fps, handle ${handle}, ${axis} ${reverse ? 'reverse' : 'forward'} keeps floor contact`, () => {
      const level = getLevel('pump');
      const stateAt = (distance: number): PublicBattery => {
        const x = axis === 'x' ? reverse ? 33 - distance : 21 + distance : 0;
        const z = axis === 'z' ? reverse ? 21 + distance : 33 - distance : 18;
        const floor = floorAt(level, x, z)!;
        return { id: 'ramp', position: { x, y: floorHeight(floor, x, z), z }, yaw: axis === 'x' ? 0 : Math.PI / 2, zoneId: floor.zoneId, holders: handle === 0 ? ['human', null] : [null, 'human'], installed: false, socket: null, revision: 0, obstruction: null };
      };
      const initial = batteryPresentation(stateAt(0), level), root = new THREE.Object3D();
      root.position.copy(initial.position); root.quaternion.copy(initial.quaternion);
      let minimum = Infinity, maximumContactGap = -Infinity;
      for (let frame = 1; frame <= fps * 12; frame++) {
        // Real solo speed and authoritative 30 Hz snapshots, rendered at different rates.
        advanceBatteryPresentation(root, stateAt(Math.floor(frame / fps * 30) / 30), level, 1 / fps);
        const gaps = [-0.475, 0.475].flatMap(x => [-0.278, 0.278].map(z => {
          const point = new THREE.Vector3(x, -0.0025, z).applyQuaternion(root.quaternion).add(root.position);
          const floor = floorAt(level, point.x, point.z)!;
          return point.y - floorHeight(floor, point.x, point.z);
        }));
        const contact = Math.min(...gaps);
        minimum = Math.min(minimum, contact); maximumContactGap = Math.max(maximumContactGap, contact);
      }
      expect(minimum).toBeGreaterThanOrEqual(0.0029);
      expect(maximumContactGap).toBeLessThanOrEqual(0.0031);
    });
  }
});
