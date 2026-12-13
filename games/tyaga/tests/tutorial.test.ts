import { describe, expect, it } from 'vitest';
import { NEUTRAL_INPUT } from '../src/core/config';
import { length, V } from '../src/core/math';
import { carryLesson } from '../src/client/lesson-action';
import { advanceTutorial } from '../src/tutorial';
import { TyagaWorld } from '../src/server-world/world';
import { evidence } from './evidence';
import { attachBase, cableAction, observedWinchFixture, participants, steps } from './r04-fixtures';

function lesson(w: TyagaWorld, step: number) {
  // This is a lesson-predicate fixture, never a gameplay completion helper.
  w.state.tutorial = { step, completed: false, flags: {}, stepStartPosition: { ...w.body('person:alice').translation() }, stepStartedAt: w.state.tick, checkpointDone: false };
}

async function pullingLesson() {
  const w = await observedWinchFixture(true);
  expect(attachBase(w).result.ok).toBe(true); lesson(w, 5);
  expect(w.action('alice', cableAction).result.ok).toBe(true); steps(w, 120);
  const rope = Object.values(w.state.links).find(l => l.kind === 'rope')!;
  steps(w, 90, 1);
  expect(w.state.tutorial.step).toBe(5);
  expect(Object.keys(w.state.tutorial.flags).some(key => key.endsWith(':pulled'))).toBe(true);
  return { w, rope };
}

describe('tutorial conditions match the stated physical work', () => {
  it.each(['neutral', 'release'] as const)('accepts an intentional %s after a real secured pull', async stop => {
    const { w, rope } = await pullingLesson();
    try {
      if (stop === 'release') expect(w.action('alice', { type: 'release' }).result.ok).toBe(true);
      steps(w, 35);
      evidence(`R04-tutorial-safe-winch-${stop}`, { ropeLength: rope.length, tension: rope.tension, anchored: w.state.entities['training-anchor'].anchored, tutorial: w.state.tutorial, events: w.state.events });
      expect(w.state.tutorial.step).toBe(6); expect(w.state.entities['training-anchor'].anchored).toBe(true);
    } finally { w.dispose(); }
  });

  it.each(['automatic-release', 'broken-base', 'disconnected', 'takeover', 'rescue-after-release'] as const)('does not pass a pull interrupted by %s', async interruption => {
    const { w } = await pullingLesson();
    try {
      if (interruption === 'automatic-release') w.releaseCharacter('alice');
      if (interruption === 'rescue-after-release') {expect(w.action('alice',{type:'release'}).result.ok).toBe(true);w.beginRescue('alice');}
      if (interruption === 'broken-base') w.detachLink(Object.values(w.state.links).find(l => l.itemId === 'strap-11')!.id, true);
      if (interruption === 'disconnected') w.setControllers([{ participantId: 'alice', kind: 'human', connected: false, controllerGeneration: 1 }, { participantId: 'bob', kind: 'human', connected: true, controllerGeneration: 0 }]);
      if (interruption === 'takeover') w.setControllers([{ participantId: 'alice', kind: 'bot', connected: false, controllerGeneration: 1 }, { participantId: 'bob', kind: 'human', connected: true, controllerGeneration: 0 }]);
      steps(w, 45);
      evidence(`R04-tutorial-invalid-stop-${interruption}`, { tutorial: w.state.tutorial, events: w.state.events });
      expect(w.state.tutorial.step).toBe(5);
    } finally { w.dispose(); }
  });

  it('can secure and reel the loose equipment at the marked practice station', async () => {
    const w = await TyagaWorld.create({ matchId:'practice-station', mapId:'tutorial', participants });
    try {
      // Only the player's initial approach and the previous lesson are set up.
      // All equipment keeps its authored transform, mass, contacts and joints.
      w.body('person:alice').setTranslation(V(29.6, .875, 9.95), true);
      steps(w, 60); lesson(w, 5);
      const action = (command: Parameters<TyagaWorld['action']>[1], duration: number) => {
        const result = w.action('alice', command).result;
        expect(result.ok, result.code).toBe(true); steps(w, duration);
      };
      action({ type:'anchor', itemId:'training-anchor' }, 185);
      action({ type:'attach', kind:'strap', fromId:'training-winch', fromSocket:'base', toId:'training-anchor', toSocket:'ring', itemId:'training-strap' }, 125);
      action({ type:'attach', kind:'rope', fromId:'training-winch', fromSocket:'drum', toId:'training-load', toSocket:'ring--1--1' }, 65);
      const rope = Object.values(w.state.links).find(link => link.kind === 'rope')!;
      expect(w.state.characters.alice.controlling).toBe(rope.id);
      const initial = w.body('training-load').translation();
      let pulled = false;
      for (let frame=0; frame<300 && !pulled; frame++) {
        steps(w, 1, 1);
        pulled = Object.keys(w.state.tutorial.flags).some(key => key.endsWith(':pulled'));
      }
      expect(pulled).toBe(true);
      expect(w.body('training-load').translation().x).toBeGreaterThan(initial.x + .05);
      steps(w, 40);
      expect(w.state.tutorial.step).toBe(6);
    } finally { w.dispose(); }
  });

  it('does not credit an unrelated installed anchor when the winch base has no strap', async () => {
    const w = await observedWinchFixture(true);
    try {
      lesson(w, 5); expect(w.action('alice', cableAction).result.ok).toBe(true); steps(w, 120); steps(w, 90, 1); steps(w, 60);
      expect(w.state.tutorial.step).toBe(5);
    } finally { w.dispose(); }
  });

  it('requires two restored small-cargo straps to lead to the truck', async () => {
    const w = await TyagaWorld.create({ matchId: 'tutorial-straps', mapId: 'tutorial', participants });
    try {
      lesson(w, 3);
      const links = Object.values(w.state.links).filter(l => l.fromId === 'cargo-2' && l.kind === 'strap');
      for (const link of links) { w.state.tutorial.flags[`secured:${link.itemId}`] = 1; link.toId = 'training-anchor'; link.toSocket = 'ring'; }
      advanceTutorial(w); expect(w.state.tutorial.step).toBe(3);
      for (const link of links) { link.toId = 'truck'; link.toSocket = 'ring-3--1'; }
      advanceTutorial(w); expect(w.state.tutorial.step).toBe(4);
    } finally { w.dispose(); }
  });

  it('does not call lateral truck motion a stop and still accepts the real driven climb', async () => {
    const w = await TyagaWorld.create({ matchId: 'tutorial-slope', mapId: 'tutorial', participants });
    let disposed = false;
    try {
      lesson(w, 4);
      // The old predicate ignored vz completely. This separate initial
      // boundary fixture supplies genuine velocity, not a victory state.
      const snapshot = w.serialize();
      w.body('truck').setTranslation(V(32, 2.49, 18), true); w.body('truck').setLinvel(V(0, 0, 2), true);
      w.state.tutorial.flags['climb-start-y'] = .99; w.state.tutorial.flags['climb-driven'] = 1;
      advanceTutorial(w); expect(w.state.tutorial.step).toBe(4);
      w.dispose(); disposed = true;
      const driven = await TyagaWorld.restore(snapshot);
      try {
        driven.body('person:alice').setTranslation(V(15, .875, 20.2), true); driven.step();
        expect(driven.action('alice', { type: 'operate', targetId: 'truck' }).result.ok).toBe(true);
        let reached = false;
        for (let i = 0; i < 1500; i++) {
          if (driven.body('truck').translation().x > 31.5) { reached = true; break; }
          driven.step({ alice: { ...NEUTRAL_INPUT, throttle: 1 } });
        }
        expect(reached).toBe(true);
        for (let i = 0; i < 180; i++) driven.step({ alice: { ...NEUTRAL_INPUT, brake: true } });
        evidence('R04-tutorial-driven-climb', { position: { ...driven.body('truck').translation() }, speed: length(driven.body('truck').linvel()), tutorial: driven.state.tutorial });
        expect(driven.state.tutorial.step).toBe(5);
      } finally { driven.dispose(); }
    } finally { if (!disposed) w.dispose(); }
  });

  it('offers the final training camp without advertising an expedition finish', async () => {
    const w = await TyagaWorld.create({ matchId:'practice-camp', mapId:'tutorial', participants });
    try {
      // The course camp shares a zone with a station marker. Place the intact
      // physical fixture in that camp so the crew is eligible to save it.
      for (const entity of Object.values(w.state.entities)) {
        if (!entity.required && entity.kind !== 'character' && entity.kind !== 'crate') continue;
        const body = w.body(entity.id), position = body.translation();
        body.setTranslation(V(position.x+23, position.y, position.z-10), true);
      }
      steps(w, 260); lesson(w, 7);
      const view = w.view('alice');
      expect(view.checkpoint.ready, view.checkpoint.reason.en).toBe(true);
      expect(view.finishReady).toBe(false);
      expect(w.action('alice', {type:'finish'}).result.code).toBe('TRAINING_ONLY');
      const outside = w.addLink('deck', 'training-deck', 'ring-1-1', 'training-bridge-mount-35.5-1-1', 'ring');
      outside.tension = 250;
      const loaded = w.view('alice');
      expect(loaded.checkpoint.ready).toBe(false);
      expect(loaded.checkpoint.reason.en).toContain(loaded.entities.find(e=>e.id==='training-deck')!.name.en);
      expect(loaded.tutorial?.targetId).toBe(outside.toId);
      w.detachLink(outside.id);
      expect(w.view('alice').tutorial?.targetId).toBe('truck');
    } finally { w.dispose(); }
  });

  it('requires two supported ends of the training deck, not two attachments on one end', async () => {
    const w = await TyagaWorld.create({ matchId: 'tutorial-deck', mapId: 'tutorial', participants });
    try {
      w.body('training-heavy').setTranslation(V(35.5, .6, 28), true); w.body('training-heavy').setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); steps(w, 180); lesson(w, 6);
      w.addLink('deck', 'training-heavy', 'ring--1--1', 'training-bridge-mount-35.5--1--1', 'ring');
      const redundant = w.addLink('deck', 'training-heavy', 'ring--1-1', 'training-bridge-mount-35.5--1-1', 'ring');
      steps(w, 60); expect(w.state.tutorial.step).toBe(6);
      w.detachLink(redundant.id); w.addLink('deck', 'training-heavy', 'ring-1-1', 'training-bridge-mount-35.5-1-1', 'ring');
      steps(w, 60); expect(w.state.tutorial.step).toBe(7);
    } finally { w.dispose(); }
  });
});

it('keeps the handle, action card and E key on the training cargo', async () => {
  const w = await TyagaWorld.create({ matchId: 'carry-hint', mapId: 'tutorial', participants });
  try {
    lesson(w, 1);
    const person = w.body('person:alice');
    const near = (x: number, z: number) => {
      person.setTranslation(V(x, person.translation().y, z), true);
      return w.view('alice');
    };
    const byDeck = near(16.8, 22.35);
    expect(byDeck.interactions.some(i => i.enabled && i.targetId === 'training-heavy')).toBe(true);
    const far = carryLesson(byDeck);
    expect(far?.command?.enabled).not.toBe(true);
    expect(far?.approach).toBeTruthy();
    const atEnd = carryLesson(near(14.9, 21.95));
    expect(atEnd?.grip?.local.z).toBeLessThan(0);
    expect(atEnd?.approach?.arrow).toBe('↗'); // Clear the end, don't push the beam.
    expect(carryLesson(near(14.9, 22.05))?.approach?.arrow).toBe('↗'); // Deck blocks the nearer side.
    expect(carryLesson(near(11.1, 22.05))?.approach?.arrow).toBe('↙');
    expect(carryLesson(near(14.9, 21.25))?.approach?.arrow).toBe('↖');
    const beside = near(13, 21.3);
    const action = carryLesson(beside)?.command;
    expect(action?.enabled).toBe(true);
    expect(action?.action).toMatchObject({ type: 'grab', itemId: 'training-light' });
    lesson(w, 2);
    const changed = w.view('alice');
    changed.participants[0].holding = 'training-light';
    changed.interactions.push({ id: 'release', action: { type: 'release' }, enabled: true, label: { ru: 'Отпустить', en: 'Release' } });
    expect(carryLesson(changed)?.command?.action.type).toBe('release');
    expect(carryLesson({ ...changed, tutorial: null })).toBeUndefined();
    changed.participants[0].holding = 'training-heavy';
    const partner = changed.participants[1];
    partner.controller = 'bot';
    expect(carryLesson(changed)?.helperId).toBe(partner.participantId);
    partner.task = { kind: 'carry', targetId: 'training-heavy', status: 'accepted' };
    expect(carryLesson(changed)?.helperId).toBeUndefined();
    expect(carryLesson(changed)?.text.ru).toContain('идёт');
    partner.holding = 'training-heavy';
    expect(carryLesson(changed)?.text.ru).toContain('держит второй край');
  } finally { w.dispose(); }
});
