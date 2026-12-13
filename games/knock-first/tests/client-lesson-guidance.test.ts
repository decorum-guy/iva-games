import { describe, expect, it } from 'vitest';
import { batteryClearance, canOccupy, createMission, distanceXZ, getLevel, moveCapsule, viewForParticipant } from '../src';
import { lessonCopy } from '../src/client/copy';
import { lessonGuidance, recentSnag } from '../src/client/lessonGuidance';

const participants = [{ participantId: 'learner', displayName: 'Learner', kind: 'human' as const },
  { participantId: 'partner', displayName: 'Partner', kind: 'bot' as const }];

describe('lesson orientation without extending ordinary information', () => {
  it('keeps obstruction advice while stopped but clears it on recovery or installation', () => {
    const mission = createMission({ participants, settings: { tutorial: true } });
    mission.tutorial!.step = 10;
    const view = viewForParticipant(mission, 'learner');
    const battery = { ...mission.batteries[0], obstruction: 'blocked' as const };
    view.self.carrying = battery.id;
    view.batteries = [battery];
    const hit = recentSnag(view, null);
    expect(hit).toBeTruthy();
    view.batteries[0].obstruction = null;
    view.time += 2;
    expect(recentSnag(view, hit)).toEqual(hit);
    expect(lessonCopy(view, true)[0]).toMatch(/Груз зацепился|Освободите проход/);
    expect(recentSnag({ ...view, time: view.time + 4 }, hit)).toBeNull();
    expect(recentSnag({ ...view, prompt: { ...view.prompt, type: 'install' } }, hit)).toBeNull();
    view.batteries[0].position.z += .6;
    expect(recentSnag(view, hit)).toBeNull();
  });

  it('does not provide a target in an ordinary mission', () => {
    const mission = createMission({ participants });
    expect(lessonGuidance(viewForParticipant(mission, 'learner'), 'ru')).toBeNull();
  });

  it('does not point to hidden battery coordinates while teaching the carry exercise', () => {
    const mission = createMission({ participants, settings: { tutorial: true } });
    mission.tutorial!.step = 5;
    const first = viewForParticipant(mission, 'learner');
    expect(first.batteries).toEqual([]);
    const guide = lessonGuidance(first, 'en');
    for (const battery of mission.batteries) battery.position.x += 0.5;
    const changed = viewForParticipant(mission, 'learner');
    expect(changed.batteries).toEqual([]);
    expect(lessonGuidance(changed, 'en')).toEqual(guide);
    expect(guide).not.toBeNull();
  });

  it('stops pointing at the battery when the learner is already holding a handle', () => {
    const mission = createMission({ participants, settings: { tutorial: true } });
    mission.tutorial!.step = 5;
    const view = viewForParticipant(mission, 'learner');
    view.self.carrying = 'battery-1';
    expect(lessonGuidance(view, 'ru')).toBeNull();
  });

  it('guides the rescue around the dropped crate between the actual handle positions', () => {
    const mission = createMission({ participants, settings: { tutorial: true } }), level = getLevel('tutorial');
    mission.tutorial!.step = 7;
    const view = viewForParticipant(mission, 'learner'), battery = mission.batteries[0];
    battery.position = { x: 0, y: 0, z: 18 }; battery.zoneId = 'L';
    view.batteries = [{ ...battery }];
    view.self.position = { x: -.93, y: 0, z: 18 }; view.self.yaw = 0;
    view.actors = [{ ...mission.actors[1], position: { x: .93, y: 0, z: 18 }, status: 'downed' }];
    for (let tick = 0; tick < 120 && distanceXZ(view.self.position, view.actors[0].position) > .8; tick++) {
      const guide = lessonGuidance(view, 'en'); expect(guide).not.toBeNull();
      const angle = guide!.rotation * Math.PI / 180;
      const next = moveCapsule(level, view.doors, view.self.position, Math.sin(angle) * .1, -Math.cos(angle) * .1, .28, view.batteries);
      expect(batteryClearance(next, battery)).toBeGreaterThanOrEqual(-1e-8);
      expect(distanceXZ(next, view.self.position)).toBeGreaterThan(.005);
      view.self.position = next;
    }
    expect(distanceXZ(view.self.position, view.actors[0].position)).toBeLessThan(.8);
  });

  it.each([{ x: 19.5, y: 0, z: -2 }, { x: 4.5, y: 0, z: 4.7 }])('leads a real capsule through the doorway and around the shelf from %j', start => {
    const mission = createMission({ participants, settings: { tutorial: true } }), level = getLevel('tutorial');
    mission.tutorial!.step = 9; delete mission.tutorial!.soloDistance; mission.discoveredZones = ['L', 'H', 'T'];
    for (const door of mission.doors) door.open = door.targetOpen = true;
    const view = viewForParticipant(mission, 'learner');
    view.self.position = { ...start }; view.self.yaw = 0;
    const target = { x: 3.85, y: 0, z: 2.1 };
    expect(canOccupy(level, view.doors, start)).toBe(true);
    let stalled = 0;
    for (let tick = 0; tick < 550 && distanceXZ(view.self.position, target) > 0.25; tick++) {
      const guide = lessonGuidance(view, 'en'); expect(guide, JSON.stringify({ tick, at: view.self.position })).not.toBeNull();
      if (guide!.action === 'aim') break;
      const angle = guide!.rotation * Math.PI / 180;
      const next = moveCapsule(level, view.doors, view.self.position, Math.sin(angle) * 0.1, -Math.cos(angle) * 0.1);
      stalled = distanceXZ(next, view.self.position) < 0.005 ? stalled + 1 : 0;
      expect(stalled).toBeLessThan(5); expect(canOccupy(level, view.doors, next)).toBe(true);
      view.self.position = next;
    }
    const pipe = level.resonators.find(pipe => pipe.zoneId === 'H')!, actor = mission.actors[0];
    actor.position = { ...view.self.position }; actor.zoneId = 'H';
    actor.yaw = Math.atan2(-(pipe.position.x - actor.position.x), -(pipe.position.z - actor.position.z));
    actor.pitch = Math.atan2(pipe.position.y + .25 - actor.position.y - 1.58, distanceXZ(actor.position, pipe.position));
    expect(viewForParticipant(mission, actor.id).knockKind).toBe('resonator');
    expect(distanceXZ(view.self.position, target)).toBeLessThan(0.9);
  });

  it('changes from a standing point to the actual pipe direction when close enough to strike', () => {
    const mission = createMission({ participants, settings: { tutorial: true } }), pipe = getLevel('tutorial').resonators[0], actor = mission.actors[0];
    mission.tutorial!.step = 2;
    actor.position = { x: pipe.position.x + pipe.normal.x * .85, y: 0, z: pipe.position.z }; actor.yaw = 0;
    const guide = lessonGuidance(viewForParticipant(mission, actor.id), 'ru')!;
    expect(guide.action).toBe('aim'); expect(guide.label).toContain('Круг на трубе'); expect(guide.rotation).toBeCloseTo(90);
    actor.yaw = -Math.PI / 2; actor.pitch = Math.atan2(pipe.position.y + .25 - 1.58, .85);
    const aimed = viewForParticipant(mission, actor.id); expect(aimed.knockKind).toBe('resonator');
    expect(lessonGuidance(aimed, 'en')?.label).toBe('Press Q');
  });
});

describe('the tutorial waits for an actionable prompt', () => {
  for (const side of [-1, 1]) it('approaches the centre of the door from jamb ' + side, () => {
    const mission = createMission({ participants, settings: { tutorial: true } });
    mission.tutorial!.step = 3;
    const door = getLevel('tutorial').portals.find(p => p.door && p.initiallyClosed)!;
    const actor = mission.actors[0];
    const x = Math.sin(door.yaw), z = Math.cos(door.yaw);
    const near = { ...door.position, x: door.position.x + x * .85, z: door.position.z + z * .85 };
    const offset = (door.width / 2 + .03) * side;
    actor.position = { ...near, x: near.x + z * offset, z: near.z - x * offset };
    const outside = viewForParticipant(mission, actor.id);
    expect(outside.prompt.type).not.toBe('door');
    expect(lessonGuidance(outside, 'ru')?.label).not.toMatch(/рядом|открыть дверь/);
    expect(lessonCopy(outside)[2]).not.toMatch(/ E/);
    actor.position = near;
    const inside = viewForParticipant(mission, actor.id);
    expect(inside.prompt.label).toBe('openDoor');
    expect(lessonGuidance(inside, 'ru')?.label).toContain('открыть дверь');
    expect(lessonCopy(inside)[3]).toContain('Press E');
    expect(lessonGuidance(inside, 'ru')?.label).toContain('E');
  });
  it('only asks for Q when a strike is possible and off cooldown', () => {
    const mission = createMission({ participants, settings: { tutorial: true } });
    mission.tutorial!.step = 2;
    const view = viewForParticipant(mission, 'learner');
    view.knockKind = 'click';
    expect(lessonCopy(view)[3]).not.toMatch(/press Q/i);
    view.knockKind = 'resonator';
    view.self.knockReadyIn = 1;
    expect(lessonCopy(view)[3]).not.toMatch(/press Q/i);
    view.self.knockReadyIn = 0;
    expect(lessonCopy(view)[3]).toContain('Press Q');
  });
});
