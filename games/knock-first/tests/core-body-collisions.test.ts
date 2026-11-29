import { describe, expect, it } from 'vitest';
import { applyCommand, batteryHandlePositions, connectParticipant, createMission, distanceXZ, setInput, stepMission } from '../src';

function room(tutorial = false) {
  const state = createMission({ seed: 31, settings: { tutorial, difficulty: 'calm' }, participants: [
    { participantId: 'human', displayName: 'Human', kind: 'human' },
    { participantId: 'partner', displayName: 'Partner', kind: tutorial ? 'bot' : 'human' },
  ] });
  connectParticipant(state, 'human');
  if (!tutorial) connectParticipant(state, 'partner');
  state.phase = 'active';
  return state;
}

describe('physical portable battery bodies', () => {
  it.each([0, Math.PI / 2])('stops a walking player at the crate body at yaw %s', yaw => {
    const state = room(), self = state.actors[0], battery = state.batteries[0];
    battery.position = { x: 18, y: 0, z: 36 }; battery.yaw = yaw; battery.zoneId = 'H';
    self.position = { x: 16.5, y: 0, z: 36 }; self.zoneId = 'H';
    for (let i = 0; i < 60; i++) { setInput(state, self.id, { ...self.input, seq: self.input.seq + 1, moveX: 1, moveZ: 0, yaw: -Math.PI / 2 }); stepMission(state); }
    expect(self.position.x).toBeLessThan(18 - (yaw === 0 ? .475 : .275) - .28 + .001);
    expect(self.position.x).toBeGreaterThan(17);
    expect(self.position.z).toBeCloseTo(36);
  });

  it('can walk out of an older save whose actor is already inside a crate', () => {
    const state = room(), self = state.actors[0], battery = state.batteries[0];
    battery.position = { x: 18, y: 0, z: 36 }; battery.yaw = 0; battery.zoneId = 'H';
    self.position = { ...battery.position }; self.zoneId = 'H';
    for (let i = 0; i < 30; i++) { setInput(state, self.id, { ...self.input, seq: self.input.seq + 1, moveX: -1, moveZ: 0, yaw: Math.PI / 2 }); stepMission(state); }
    expect(self.position.x).toBeLessThan(17.2);
  });

  it('lets a following bot walk around an observed crate instead of getting stuck against it', () => {
    const state = room(true), [human, bot] = state.actors, battery = state.batteries[0];
    battery.position = { x: 0, y: 0, z: 18 }; battery.lastStable = { ...battery.position }; battery.zoneId = 'L';
    human.position = { x: 3, y: 0, z: 18 }; human.zoneId = 'L';
    bot.position = { x: -2.2, y: 0, z: 18 }; bot.zoneId = 'L';
    for (let i = 0; i < 250; i++) stepMission(state);
    expect(distanceXZ(human.position, bot.position)).toBeLessThan(2.45);
    expect(bot.position.x).toBeGreaterThan(.55);
  });

  it('keeps the partner at their real handle when the learner releases, instead of teleporting them into the crate', () => {
    const state = room(true), [human, bot] = state.actors, battery = state.batteries[1];
    battery.position = { x: 19.2, y: 0, z: -1.2 }; battery.lastStable = { ...battery.position }; battery.zoneId = 'T';
    for (const [handle, holder] of [human, bot].entries()) {
      holder.position = batteryHandlePositions(battery, true)[handle]; holder.zoneId = 'T';
      expect(applyCommand(state, holder.id, { actionId: `take-${handle}`, controllerEpoch: holder.controllerEpoch, payload: { type: 'takeHandle', batteryId: battery.id, handle } }).ok).toBe(true);
    }
    state.tutorial!.step = 6;
    const before = { ...bot.position };
    expect(applyCommand(state, human.id, { actionId: 'release', controllerEpoch: human.controllerEpoch, payload: { type: 'drop' } }).ok).toBe(true);
    stepMission(state);
    expect(state.tutorial!.step).toBe(7);
    expect(bot.status).toBe('downed');
    expect(distanceXZ(before, bot.position)).toBeLessThan(.1);
    expect(Math.abs(bot.position.x - battery.position.x)).toBeGreaterThan(.475 + .28);
  });
});
