import { describe, expect, it } from 'vitest';
import { applyCommand, batteryHandlePositions, connectParticipant, createMission, getLevel, setInput, stepMission, viewForParticipant } from '../src';

describe('completed search sectors', () => {
  it('marks the second search group after it is installed in the first socket, keeping the other placement hidden', () => {
    const state = createMission({ seed: 19, participants: [
      { participantId: 'a', displayName: 'A', kind: 'human' }, { participantId: 'b', displayName: 'B', kind: 'human' },
    ] });
    connectParticipant(state, 'a'); state.phase = 'active';
    const self = state.actors[0], battery = state.batteries.find(b => b.group === 1)!;
    battery.position = { ...getLevel('archive').sockets[0] }; battery.zoneId = 'L'; battery.lastStable = { ...battery.position };
    self.position = batteryHandlePositions(battery, true)[0]; self.zoneId = 'L';
    const command = (actionId: string, payload: Parameters<typeof applyCommand>[2]['payload']) =>
      applyCommand(state, self.id, { actionId, controllerEpoch: self.controllerEpoch, payload });
    expect(command('take', { type: 'takeHandle', batteryId: battery.id, handle: 0 }).ok).toBe(true);
    expect(command('install', { type: 'install', socket: 0 }).ok).toBe(true);
    for (let i = 0; i < 31; i++) { setInput(state, self.id, { ...self.input, seq: self.input.seq + 1, hand: true }); stepMission(state); }
    expect(state.sockets[0]).toBe(battery.id);
    const view = viewForParticipant(state, self.id);
    expect(view.objectiveCompleted).toEqual([false, true]);
    expect(view.objectiveSectors).toEqual([['A', 'C'], ['B', 'W']]);
    expect(view.batteries.map(b => b.id)).toEqual([battery.id]);
  });
});
