import { describe, expect, it } from 'vitest';
import { connectParticipant, createMission, setInput, stepMission, viewForParticipant } from '../src/core/mission';
import { getLevel } from '../src/core/level';
import { predictPlayerPosition } from '../src/client/prediction';

const input = { moveX: 0, moveZ: 1, yaw: 0, pitch: 0, run: false, quiet: false, interact: false };
function sample() {
  const state = createMission({ seed: 19, settings: { tutorial: true }, participants: [
    { participantId: 'a', displayName: 'A', kind: 'human' }, { participantId: 'b', displayName: 'B', kind: 'human' },
  ] });
  const view = viewForParticipant(state, 'a');
  view.phase = 'active'; view.self.position = { x: 0, y: 0, z: 19 };
  view.actors = [{ ...view.self, id: 'b', position: { x: 0, y: 0, z: 18.46 } }];
  return view;
}

describe('permitted-view camera prediction', () => {
  it('does not oscillate into a blocking crew member between snapshots', () => {
    const view = sample();
    for (const age of [0, .016, .033, .067, .1, .14]) {
      expect(predictPlayerPosition(getLevel('tutorial'), view, input, age)).toEqual(view.self.position);
    }
  });
  it('allows moving away from a nearby crew member', () => {
    const view = sample();
    expect(predictPlayerPosition(getLevel('tutorial'), view, { ...input, moveZ: -1 }, .1).z).toBeGreaterThan(view.self.position.z);
  });
  it('does not invent an unseen actor obstruction', () => {
    const view = sample(); view.actors = [];
    expect(predictPlayerPosition(getLevel('tutorial'), view, input, .1).z).toBeLessThan(view.self.position.z);
  });
  it('stops at a visible crate instead of pushing the camera through it', () => {
    const state = createMission({ participants: [{ participantId: 'a', displayName: 'A', kind: 'human' }, { participantId: 'b', displayName: 'B', kind: 'human' }] });
    state.phase = 'active'; state.actors[0].position = { x: 17.2, y: 0, z: 36 }; state.actors[0].zoneId = 'H';
    state.batteries[0].position = { x: 18, y: 0, z: 36 }; state.batteries[0].yaw = 0; state.batteries[0].zoneId = 'H';
    const view = viewForParticipant(state, 'a'), forward = { ...input, yaw: -Math.PI / 2 };
    expect(view.batteries).toHaveLength(1);
    expect(predictPlayerPosition(getLevel('archive'), view, forward, .14).x).toBeLessThan(17.2451);
    expect(predictPlayerPosition(getLevel('archive'), view, { ...forward, moveZ: -1 }, .14).x).toBeLessThan(17.2);
    view.batteries = [];
    expect(predictPlayerPosition(getLevel('archive'), view, forward, .14).x).toBeGreaterThan(17.5);
  });
  it.each(['paused', 'recovery', 'finished'] as const)('stays aligned with the stationary authority during %s', mode => {
    const state = createMission({ seed: 19, settings: { tutorial: true }, participants: [
      { participantId: 'a', displayName: 'A', kind: 'human' }, { participantId: 'b', displayName: 'B', kind: 'human' },
    ] });
    connectParticipant(state, 'a');
    const self = state.actors[0]; self.position = { x: 0, y: 0, z: 19 }; self.zoneId = 'H';
    state.phase = 'active';
    setInput(state, self.id, { ...self.input, seq: 1, moveX: 0, moveZ: 1 });
    if (mode === 'paused') state.paused = true;
    if (mode === 'recovery') state.resumeRemaining = 5;
    if (mode === 'finished') state.phase = 'finished';
    const position = { ...self.position }, view = viewForParticipant(state, self.id);
    for (const age of [.016, .033, .067, .1, .14]) {
      stepMission(state);
      expect(self.position).toEqual(position);
      expect(predictPlayerPosition(getLevel('tutorial'), view, input, age)).toEqual(position);
    }
  });
});
