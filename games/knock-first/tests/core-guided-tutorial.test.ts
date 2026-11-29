import { describe, expect, it } from 'vitest';
import { applyCommand, batteryHandlePositions, connectParticipant, createMission, getLevel, setInput, stepMission, viewForParticipant } from '../src';
import type { CommandPayload, MissionState } from '../src';

let next = 0;
function lesson() {
  const state = createMission({ settings: { tutorial: true, difficulty: 'calm' }, participants: [
    { participantId: 'human', displayName: 'Learner', kind: 'human' },
    { participantId: 'bot', displayName: 'Partner', kind: 'bot' },
  ] });
  connectParticipant(state, 'human');
  command(state, 'human', { type: 'ready' }); stepMission(state);
  return state;
}
function command(state: MissionState, id: string, payload: CommandPayload) {
  return applyCommand(state, id, { actionId: `guided-${next++}`, controllerEpoch: state.actors.find(a => a.id === id)!.controllerEpoch, payload });
}
function tick(state: MissionState, moveX = 0, hand = false) {
  const human = state.actors[0];
  setInput(state, human.id, { ...human.input, seq: human.input.seq + 1, moveX, moveZ: 0, hand });
  stepMission(state);
}
function take(state: MissionState, id = 'human', handle = 0) {
  const actor = state.actors.find(a => a.id === id)!, battery = state.batteries[0];
  actor.position = batteryHandlePositions(battery, true)[handle]; actor.zoneId = battery.zoneId;
  expect(command(state, id, { type: 'takeHandle', batteryId: battery.id, handle }).ok).toBe(true);
}

describe('learner-first battery practice', () => {
  it('requires real solo travel, then an explicit public call, before the bot joins', () => {
    const state = lesson(), battery = state.batteries[0], bot = state.actors[1];
    state.tutorial!.step = 5;
    bot.position = batteryHandlePositions(battery, true)[1]; bot.zoneId = battery.zoneId;
    take(state);
    expect(command(state, 'human', { type: 'mark', kind: 'handle' }).ok).toBe(true);
    for (let i = 0; i < 55; i++) tick(state, -1);
    expect(state.tutorial!.soloDistance).toBeGreaterThanOrEqual(1.5);
    expect(state.tutorial!.helpRequested).toBe(false);
    expect(battery.holders).toEqual(['human', null]);
    expect(state.tutorial!.step).toBe(5);
    expect(command(state, 'human', { type: 'mark', kind: 'handle' }).ok).toBe(true);
    for (let i = 0; i < 240 && state.tutorial!.step === 5; i++) tick(state);
    expect(battery.holders).toEqual(['human', 'bot']);
    expect(state.tutorial!.step).toBe(6);
    const learner = viewForParticipant(state, 'human'), partner = viewForParticipant(state, 'bot');
    expect(learner.marks.at(-1)?.kind).toBe('handle');
    expect(partner.marks.at(-1)).toEqual(learner.marks.at(-1));
  });

  it('keeps the ten-step completion of a legacy saved course', () => {
    const state = lesson(), course = state.tutorial!;
    delete course.soloDistance; delete course.helpRequested;
    course.step = 8; course.lastEvent = 'knock'; stepMission(state);
    expect(course.step).toBe(9); expect(course.completed).toBe(false);
    course.lastEvent = 'resonator';
    stepMission(state);
    expect(course.step).toBe(10); expect(course.completed).toBe(true);
    expect(state.outcome?.reason).toBe('tutorialComplete');
  });

  it('finishes a new course only after a real learner-held installation', () => {
    const state = lesson(), course = state.tutorial!, battery = state.batteries[0];
    course.step = 8; course.lastEvent = 'knock'; stepMission(state);
    expect(course.step).toBe(10); expect(state.outcome).toBeNull();
    battery.position = { ...getLevel('tutorial').sockets[0] }; battery.lastStable = { ...battery.position }; battery.zoneId = 'L';
    take(state);
    expect(command(state, 'human', { type: 'install', socket: 0 }).ok).toBe(true);
    for (let i = 0; i < 25; i++) tick(state, 0, true);
    expect(battery.installed).toBe(true);
    expect(course.installedByLearner).toBe(true); expect(course.step).toBe(11);
    expect(state.outcome?.reason).toBe('tutorialComplete');
    expect(state.outcome?.batteries).toBe(1);
  });

  it('recovers an in-progress new course at the removed repeat without awarding delivery', () => {
    const state = lesson(), course = state.tutorial!;
    course.step = 9; course.lastEvent = null; stepMission(state);
    expect(course.step).toBe(10); expect(course.completed).toBe(false);
    expect(state.outcome).toBeNull(); expect(state.sockets).toEqual([null, null]);
  });

  it('a tutorial helper waits with released cargo rather than stealing the installation', () => {
    const state = lesson(), battery = state.batteries[0], course = state.tutorial!;
    course.step = 10;
    battery.position = { ...getLevel('tutorial').sockets[0] }; battery.lastStable = { ...battery.position }; battery.zoneId = 'L';
    take(state, 'bot');
    for (let i = 0; i < 120; i++) tick(state);
    expect(battery.installed).toBe(false); expect(battery.holders[0]).toBe('bot');
    expect(course.completed).toBe(false); expect(state.outcome).toBeNull();
  });
});
