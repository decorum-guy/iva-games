import { describe, expect, it } from 'vitest';
import { applyCommand, connectParticipant, createMission, knockTarget, stepMission } from '../src/core/mission';

function aimedAtPlate() {
  const state = createMission({ seed: 19, settings: { tutorial: true }, participants: [
    { participantId: 'a', displayName: 'A', kind: 'human' },
    { participantId: 'b', displayName: 'B', kind: 'bot' },
  ] });
  connectParticipant(state, 'a');
  state.phase = 'active'; state.tutorial!.step = 2;
  const self = state.actors[0];
  self.position = { x: .75, y: 0, z: 16.8 }; self.zoneId = 'L'; self.yaw = -Math.PI / 2;
  // Aim from the real 1.58 m camera at the exported 1.30 m front plate.
  self.pitch = Math.atan2(1.30 - 1.58, 1.6 - .137 - self.position.x);
  return state;
}

describe('visible pipe plate targeting', () => {
  it('accepts aiming into the visible circle and advances the actual lesson action', () => {
    const state = aimedAtPlate(), self = state.actors[0];
    expect(knockTarget(state, self.id).kind).toBe('resonator');
    expect(applyCommand(state, self.id, { actionId: 'plate-hit', controllerEpoch: self.controllerEpoch, payload: { type: 'knock' } }).ok).toBe(true);
    stepMission(state);
    expect(state.tutorial!.step).toBe(3);
    expect(state.noises[0]).toMatchObject({ type: 'resonator', power: 81, echoRadius: 16 });
  });

  it('retains a level approach while rejecting a remote or backwards strike', () => {
    const state = aimedAtPlate(), self = state.actors[0]; self.pitch = 0;
    expect(knockTarget(state, self.id).kind).toBe('resonator');
    self.position.x = -.1;
    expect(knockTarget(state, self.id).kind).not.toBe('resonator');
    self.position.x = .75; self.yaw = Math.PI / 2;
    expect(knockTarget(state, self.id).kind).not.toBe('resonator');
  });
});
