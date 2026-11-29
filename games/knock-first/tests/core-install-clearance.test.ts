import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceBatteryPresentation, batteryPresentation } from '../src/client/batteryPresentation';
import { ReturnPresentation } from '../src/client/returnPresentation';
import { applyCommand, connectParticipant, createMission, setInput, stepMission } from '../src/core/mission';
import { batteryClearance, batteryHandlePositions, canOccupy, distanceXZ, pointInLift } from '../src/core/geometry';
import { getLevel } from '../src/core/level';
import type { Battery, CommandPayload, KnockLevel, MissionState, Vec3 } from '../src/core/types';

function command(s: MissionState, id: string, payload: CommandPayload) {
  const a = s.actors.find(a => a.id === id)!;
  const receipt = applyCommand(s, id, { actionId: `${id}-${s.nextEvent}`, controllerEpoch: a.controllerEpoch, payload });
  expect(receipt.ok, receipt.code).toBe(true);
}

function finishInstall(s: MissionState, id: string, slot: number) {
  command(s, id, { type: 'install', socket: slot });
  const a = s.actors.find(a => a.id === id)!;
  for (let tick = 0; tick < 25; tick++) {
    setInput(s, id, { ...a.input, seq: a.input.seq + 1, hand: true });
    stepMission(s);
  }
}

function setup(count = 2) {
  const s = createMission({ participants: Array.from({ length: count }, (_, i) => ({ participantId: `p${i}`, displayName: `Player ${i}` })), settings: { route: 'pump', difficulty: 'calm' }, seed: 1 });
  for (const a of s.actors) connectParticipant(s, a.id);
  s.phase = 'active'; s.preparationRemaining = 0;
  return s;
}

function checkPlacementMotion(s: MissionState, b: Battery, level: KnockLevel, initial: ReturnType<typeof batteryPresentation>, previousFeet: Vec3[]) {
  for (const fps of [30, 60, 144]) {
    const renderedBattery = new THREE.Object3D(), remote = new ReturnPresentation();
    renderedBattery.position.copy(initial.position); renderedBattery.quaternion.copy(initial.quaternion);
    const renderedActors = previousFeet.map(p => {
      const own = new THREE.Object3D(), other = new THREE.Object3D();
      own.position.set(p.x, p.y, p.z); other.position.copy(own.position);
      return { own, other };
    });
    for (let frame = 0; frame < fps * 2; frame++) {
      advanceBatteryPresentation(renderedBattery, b, level, 1 / fps);
      for (const [index, a] of s.actors.entries()) {
        const { own, other } = renderedActors[index];
        own.position.lerp(new THREE.Vector3(a.position.x, a.position.y, a.position.z), 1 - Math.exp(-40 / fps));
        remote.placeActor(other, a, 1 / fps);
        for (const rendered of [own, other]) expect(batteryClearance(rendered.position, { position: renderedBattery.position, yaw: b.yaw }), `frame ${frame}, ${fps} fps, carrier ${index}`).toBeGreaterThanOrEqual(0);
      }
    }
  }
}

describe('socket installation cannot leave players inside the snapped battery', () => {
  it('keeps both carriers on their original sides throughout the actual angled tutorial placement', () => {
    const s = setup(), level = getLevel('pump'), b = s.batteries[0];
    // Completed native tutorial d54ea155, translated 36 m into the Pump lift.
    // Both old feet are clear of the FINAL body, but the moving crate crosses
    // the stationary learner if installation only checks endpoint overlap.
    b.position = { x: -1.64841015215523, y: 0, z: 55.71325675298781 };
    b.lastStable = { ...b.position }; b.yaw = -1.224643031687791; b.zoneId = 'L';
    const feet = batteryHandlePositions(b, true);
    for (const [index, a] of s.actors.entries()) {
      const handle = (1 - index) as 0 | 1;
      a.position = feet[handle]; a.zoneId = 'L';
      command(s, a.id, { type: 'takeHandle', batteryId: b.id, handle });
      expect(batteryClearance(a.position, { position: level.sockets[0], yaw: b.yaw })).toBeGreaterThan(0);
    }
    const initial = batteryPresentation(b, level), previousFeet = s.actors.map(a => ({ ...a.position }));
    finishInstall(s, s.actors[0].id, 0);
    expect(b.installed).toBe(true);
    checkPlacementMotion(s, b, level, initial, previousFeet);
  });

  it('keeps the full allowed placement clear with either end leading', () => {
    let checked = 0;
    for (let angle = 0; angle < 8; angle++) for (const direction of [-1, 1]) {
      const s = setup(), level = getLevel('pump'), b = s.batteries[0], yaw = angle * Math.PI / 4;
      b.position = { x: level.sockets[0].x + Math.cos(yaw) * 1.79 * direction, y: 0, z: level.sockets[0].z - Math.sin(yaw) * 1.79 * direction };
      b.lastStable = { ...b.position }; b.yaw = yaw; b.zoneId = 'L';
      const feet = batteryHandlePositions(b, true);
      // Do not seed carriers outside the real room to manufacture a failure.
      if (!feet.every(p => pointInLift(level, p) && canOccupy(level, s.doors, p))) continue;
      for (const [index, a] of s.actors.entries()) {
        a.position = feet[index]; a.zoneId = 'L';
        command(s, a.id, { type: 'takeHandle', batteryId: b.id, handle: index as 0 | 1 });
      }
      const initial = batteryPresentation(b, level), previousFeet = s.actors.map(a => ({ ...a.position }));
      finishInstall(s, s.actors[0].id, 0);
      expect(b.installed).toBe(true);
      checkPlacementMotion(s, b, level, initial, previousFeet);
      checked++;
    }
    expect(checked).toBe(6);
  });

  it('replays the actual solo Pump arrival and clears an adjacent bystander', () => {
    const s = setup(3), level = getLevel('pump'), b = s.batteries[0], human = s.actors[0], bystander = s.actors[2];
    b.position = { x: 2.0666666666666687, y: 0, z: 56.53333333333269 }; b.lastStable = { ...b.position }; b.yaw = Math.PI / 2; b.zoneId = 'L';
    human.position = batteryHandlePositions(b, true)[0]; human.zoneId = 'L';
    bystander.position = { x: 2.6, y: 0, z: 57.75 }; bystander.zoneId = 'L';
    expect(batteryClearance(bystander.position, b)).toBeGreaterThan(0);
    command(s, human.id, { type: 'takeHandle', batteryId: b.id, handle: 0 });
    const initial = batteryPresentation(b, level), renderedBattery = new THREE.Object3D(), renderedActor = new THREE.Vector3(human.position.x, human.position.y, human.position.z);
    renderedBattery.position.copy(initial.position); renderedBattery.quaternion.copy(initial.quaternion);
    finishInstall(s, human.id, 1);
    expect(b.installed).toBe(true);
    for (const a of [human, bystander]) {
      expect(batteryClearance(a.position, b)).toBeGreaterThanOrEqual(0.019);
      expect(canOccupy(level, s.doors, a.position)).toBe(true);
      expect(pointInLift(level, a.position)).toBe(true);
      expect(a.carrying).toBeNull();
    }
    expect(distanceXZ(human.position, bystander.position)).toBeGreaterThanOrEqual(0.54);
    // The own camera reconciles at 40 while the crate interpolates at 28.
    // An endpoint beside the crate can still cut through its corner en route.
    for (let frame = 0; frame < 90; frame++) {
      renderedActor.lerp(new THREE.Vector3(human.position.x, human.position.y, human.position.z), 1 - Math.exp(-40 / 60));
      advanceBatteryPresentation(renderedBattery, b, level, 1 / 60);
      expect(batteryClearance(renderedActor, { position: renderedBattery.position, yaw: b.yaw })).toBeGreaterThanOrEqual(0);
    }
  });

  it('clears either carrier at rotated sockets while preserving the neighbouring installed cell', () => {
    for (const yaw of [0, Math.PI / 2, 1.32, Math.PI]) for (const handle of [0, 1] as const) {
      const s = setup(), level = getLevel('pump'), b = s.batteries[0], other = s.batteries[1];
      other.position = { ...level.sockets[0] }; other.installed = true; other.socket = 0; s.sockets[0] = other.id;
      const direction = handle === 0 ? 1 : -1;
      // Both feet must fit inside the real lift even when facing its back wall.
      b.position = { x: level.sockets[1].x + Math.cos(yaw) * .4 * direction, y: 0, z: level.sockets[1].z - Math.sin(yaw) * .4 * direction };
      b.lastStable = { ...b.position }; b.yaw = yaw; b.zoneId = 'L';
      const feet = batteryHandlePositions(b, true);
      for (const [index, a] of s.actors.entries()) {
        a.position = feet[index]; a.zoneId = 'L';
        command(s, a.id, { type: 'takeHandle', batteryId: b.id, handle: index as 0 | 1 });
      }
      finishInstall(s, s.actors[handle].id, 1);
      expect(s.sockets).toEqual([other.id, b.id]);
      for (const a of s.actors) {
        expect(s.batteries.every(cell => batteryClearance(a.position, cell) >= .019)).toBe(true);
        expect(canOccupy(level, s.doors, a.position)).toBe(true);
        expect(pointInLift(level, a.position)).toBe(true);
        expect(a.carrying).toBeNull();
      }
    }
  });
});
