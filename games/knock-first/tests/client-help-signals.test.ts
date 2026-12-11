import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMission, viewForParticipant } from '../src';
import type { PlayerView, TeamMark } from '../src';
import { helpSignals } from '../src/client/helpSignals';
import { RoutePlan } from '../src/client/Lobby';

function permitted(): PlayerView {
  const state = createMission({ seed: 31, settings: { route: 'archive', difficulty: 'calm' }, participants: [
    { participantId: 'self', displayName: 'Self', kind: 'human' },
    { participantId: 'partner', displayName: 'BOT 2', kind: 'bot' },
  ] });
  const view = viewForParticipant(state, 'self');
  view.phase = 'active'; view.time = 10; view.actors = []; view.listener = null;
  view.self.position = { x: 18, y: 0, z: 36 }; view.self.yaw = 0;
  view.team[1].status = 'downed'; view.discoveredZones = ['L', 'H'];
  view.marks = [{ id: 'help', actorId: 'partner', kind: 'help', position: { x: 0, y: 0, z: 18 }, zoneId: 'C', expiresAt: 20 }];
  return view;
}

describe('public help signals', () => {
  it('guides to an explicit mark behind walls without needing an actor or Listener position', () => {
    const view = permitted(), signal = helpSignals(view, 'ru')[0];
    expect(signal.name).toBe('Сова'); expect(signal.direction).toBe('впереди слева');
    expect(signal.rotation).toBeCloseTo(-45); expect(signal.position).toEqual(view.marks[0].position);
    expect(signal.zoneLabel).toBeNull(); expect(view.actors).toEqual([]); expect(view.listener).toBeNull();
    const svg = renderToStaticMarkup(createElement(RoutePlan, { route: 'archive', discovered: ['L', 'H'], helpMarkers: [signal] }));
    expect(svg).toContain('class="kf-map-help" transform="translate(0 18)"');
    expect(svg).not.toMatch(/>C<\/text>/);
    expect(svg).not.toContain('x1="0"'); // The unknown C sector has no revealed paths.
  });
  it('uses the newest report once per participant and follows the current viewing direction', () => {
    const view = permitted();
    view.marks.push({ ...view.marks[0], id: 'fresh', position: { x: 30, y: 0, z: 36 }, zoneId: 'H', expiresAt: 21 });
    const signals = helpSignals(view, 'en'); expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({ name: 'Owl', direction: 'right', distance: 12, expiresAt: 21 });
    view.self.yaw = -Math.PI / 2;
    expect(helpSignals(view, 'en')[0].direction).toBe('ahead');
    expect(signals[0].position).not.toBe(view.marks[1].position);
  });
  it.each(['active', 'returning'] as const)('removes a previous report as soon as the participant is %s', status => {
    const view = permitted(); view.team[1].status = status;
    expect(helpSignals(view, 'ru')).toEqual([]);
  });
  it('does not retain an expired signal, invent one from a countdown, or show one after the result', () => {
    const view = permitted(); view.time = 20; expect(helpSignals(view, 'ru')).toEqual([]);
    view.time = 10; view.marks = []; expect(helpSignals(view, 'ru')).toEqual([]);
    view.marks = permitted().marks; view.phase = 'finished'; expect(helpSignals(view, 'ru')).toEqual([]);
  });
  it('ignores own and non-help marks and reveals a zone name only after that sector is discovered', () => {
    const view = permitted();
    view.marks = [{ ...view.marks[0], actorId: 'self' }, { ...view.marks[0], kind: 'handle' } satisfies TeamMark];
    expect(helpSignals(view, 'ru')).toEqual([]);
    view.marks = permitted().marks; view.discoveredZones.push('C');
    expect(helpSignals(view, 'en')[0].zoneLabel).not.toBeNull();
  });
});
