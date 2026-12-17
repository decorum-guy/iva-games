import { describe, expect, it } from 'vitest';
import { applyAction, BOSSES, BOSS_BEHAVIORS, CAMPAIGN_BOSSES, createGame, createTutorialGame, HUNT_BOSSES, legalActions, planIntent, previewResponse, publicView, restoreGame, validateState } from '../../src/core';
import type { Action, CreateOptions, GameState } from '../../src/core';
import { readWarden, replayWarden, routeStudy, wardenFrame } from '../../src/ui/warden';
import { isLessonActionAllowed, LESSONS, lessonComplete, lessonGuidance, lessonState, tutorialProbe } from '../../src/ui/tutorial';

function step(state: GameState, action: Action): GameState {
  const result = applyAction(state, action);
  expect(validateState(result)).toEqual([]);
  return result;
}

describe('tutorial-only Warden', () => {
  it('has its own opponent, mode and deterministic public policy', () => {
    const state = createTutorialGame();
    expect(state).toMatchObject({ mode: 'tutorial', boss: { id: 'sentinel' }, coop: false, assisted: true, bossCardsEnabled: false, roundLimit: null });
    expect(validateState(state)).toEqual([]);
    expect(planIntent(state)).toEqual(planIntent(publicView(state)));
    expect(restoreGame(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(HUNT_BOSSES).toEqual(['regent', 'spire', 'archivist', 'leviathan', 'oracle', 'furnace', 'pulsar']);
    expect(CAMPAIGN_BOSSES).not.toContain('sentinel');
    expect(Object.keys(BOSS_BEHAVIORS).sort()).toEqual(Object.keys(BOSSES).sort());
    expect(Object.values(BOSSES).filter(b => !b.tutorialOnly).map(b => b.id)).toEqual(HUNT_BOSSES);
  });

  it.each(['hunt', 'campaign', 'practice'])('rejects Warden through ordinary %s creation at runtime', mode => {
    expect(() => createGame({ mode, boss: 'sentinel' } as unknown as CreateOptions)).toThrow('invalid-boss');
    expect(() => createGame({ mode: 'tutorial' } as unknown as CreateOptions)).toThrow('invalid-mode');
    const imported = createTutorialGame();
    imported.mode = mode as GameState['mode'];
    imported.roundLimit = mode === 'practice' ? null : 24;
    expect(validateState(imported)).toContain('tutorial-only');
  });

  it('rejects production opponents or shared control in tutorial saves', () => {
    const ordinary = createGame();
    ordinary.mode = 'tutorial'; ordinary.roundLimit = null; ordinary.assisted = true; ordinary.bossCardsEnabled = false;
    expect(validateState(ordinary)).toContain('tutorial-only');
    const tutorial = createTutorialGame(); tutorial.coop = true;
    expect(validateState(tutorial)).toContain('tutorial-only');
  });
});

describe('short playable tutorial', () => {
  it('all seven lessons validate and teach with legal engine actions', () => {
    expect(LESSONS).toHaveLength(7);
    expect(tutorialProbe()).toBe(true);
    for (let index = 0; index < LESSONS.length; index++) {
      const state = lessonState(index), guidance = lessonGuidance(index, state);
      expect(guidance.actions.length).toBeGreaterThan(0);
      for (const action of guidance.actions) {
        expect(legalActions(state)).toContainEqual(action);
        expect(isLessonActionAllowed(index, state, action)).toBe(true);
        expect(() => step(state, action)).not.toThrow();
      }
    }
  });

  it('guided actions complete every scene and the final scene genuinely wins', () => {
    for (let index = 0; index < LESSONS.length; index++) for (const fire of index === 3 ? [false, true] : [false]) {
      let state = lessonState(index, fire), completed = false;
      for (let count = 0; count < 6 && !completed; count++) {
        const guidance = lessonGuidance(index, state, fire), action = guidance.actions[0];
        expect(action, 'guided action at lesson ' + index).toBeDefined();
        const after = step(state, action);
        completed = lessonComplete(index, state, after, action, fire);
        state = after;
      }
      expect(completed, 'completed lesson ' + index).toBe(true);
      if (index === LESSONS.length - 1) {
        expect(state.outcome).toMatchObject({ winner: 'army', reason: 'boss-defeated' });
        expect(state.units.find(u => u.id === 'pawn-c')).toMatchObject({ type: 'Q', hp: 2, maxHp: 6, activated: true });
        expect(state.events.map(e => e.type)).toContain('victory');
      }
    }
  });

  it('the first lesson prevents ending into the ray, then teaches a real safe response', () => {
    let state = lessonState(0);
    expect(state.shadowPawns).toEqual([13]);
    expect(previewResponse(state).damage.king).toBe(5);
    expect(isLessonActionAllowed(0, state, { type: 'end' })).toBe(false);
    expect(isLessonActionAllowed(0, state, { type: 'move', unitId: 'king', to: 12 })).toBe(false);
    state = step(state, { type: 'move', unitId: 'king', to: 3 });
    expect(lessonGuidance(0, state).actions).toEqual([{ type: 'end' }]);
    const after = step(state, { type: 'end' });
    expect(after.units.find(u => u.id === 'king')!.hp).toBe(20);
    expect(after.shadowPawns).toEqual([]);
  });

  it('breaks armor before exposing HP without changing the announced intent', () => {
    let state = lessonState(1); const intent = structuredClone(state.intent);
    state = step(state, { type: 'attack', unitId: 'rook', target: 35 });
    expect([state.boss.armor, state.boss.hp]).toEqual([0, 12]);
    expect(state.intent).toEqual(intent);
    expect(legalActions(state, 'queen')).toContainEqual({ type: 'attack', unitId: 'queen', target: 35 });
    state = step(state, { type: 'move', unitId: 'queen', to: 19 });
    expect(legalActions(state, 'queen')).toEqual([]);
    state = step(state, { type: 'end' });
    expect(lessonGuidance(1, state).actions).toContainEqual({ type: 'attack', unitId: 'queen', target: 35 });
    state = step(state, { type: 'attack', unitId: 'queen', target: 35 });
    expect(state.boss.hp).toBe(9);
  });

  it('retreat completes atomically and a pointless return is omitted from the exercise', () => {
    const state = lessonState(2), action = lessonGuidance(2, state).actions[0];
    expect(action.type).toBe('attack');
    if (action.type !== 'attack') throw new Error('Expected a knight attack');
    expect(action.retreat).not.toBe(37);
    const after = step(state, action);
    expect(after.units.find(u => u.id === 'knight')!.square).toBe(action.retreat);
    expect(after.commands).toBe(2);
  });

  it.each([false, true])('shows ray/fire protection from real damage (fire=%s)', fire => {
    const state = lessonState(3, fire), action: Action = { type: 'end' };
    expect(lessonComplete(3, state, step(state, action), action, fire)).toBe(true);
  });

  it('consumes shield before the second packet', () => {
    const guarded = step(lessonState(4), { type: 'guard', unitId: 'pawn-e' });
    const after = step(guarded, { type: 'end' });
    expect(after.events.filter(e => e.type === 'damage').map(e => [e.amount, e.absorbed])).toEqual([[0, 1], [1, 0]]);
  });

  it('keeps the e-file pair alone and shows why a ray aimed at e1 bypasses the pawn', () => {
    for (const index of [3, 4, 5]) {
      const army = lessonState(index).units.filter(u => u.hp > 0);
      expect(army.map(u => u.square ?? -1).sort((a, b) => a - b)).toEqual([4, 12]);
    }
    const before = lessonState(5);
    expect(before.intent.steps[0]).toMatchObject({ rays: [[4]], damage: 2 });
    expect(before.focus).toBe(5);
    for (const lang of ['ru', 'en'] as const) {
      expect(lessonGuidance(5, before).text[lang]).toContain('e1');
      expect(LESSONS[5].done[lang]).toContain('◇1');
    }
    const missed = step(before, { type: 'end' });
    expect(missed.units.find(u => u.id === 'pawn-e')?.hp).toBe(2);
    expect(missed.units.find(u => u.id === 'king')?.hp).toBe(18);
  });

  it('pays focus but no army command for a two-response ward', () => {
    const state = step(lessonState(5), { type: 'card', cardId: 'marble-vow', targets: ['king'] });
    expect([state.focus, state.commands]).toEqual([0, 3]);
    expect(state.units.find(u => u.id === 'king')?.invulnerable).toBe(2);
    expect(lessonGuidance(5, state).text.ru).toContain('◇2');
    expect(lessonGuidance(5, state).text.en).toContain('◇2');
    const after = step(state, { type: 'end' });
    expect(after.focus).toBe(1);
    expect(after.units.find(u => u.id === 'king')).toMatchObject({ hp: 20, invulnerable: 1 });
  });

  it.each(['Q', 'B'] as const)('accepts a winning %s promotion and shows recovery before the strike', promotion => {
    let state = lessonState(6);
    expect(lessonGuidance(6, state).actions).toHaveLength(4);
    expect(lessonGuidance(6, state).actions).toContainEqual({ type: 'move', unitId: 'pawn-c', to: 58, promotion });
    state = step(state, { promotion, to: 58, unitId: 'pawn-c', type: 'move' });
    expect(state.events.map(e => e.type)).toEqual(['move', 'promote']);
    expect(state.units.find(u => u.id === 'pawn-c')!.hp).toBe(2);
    state = step(state, { type: 'end' });
    expect(state.round).toBe(4); expect(state.intent.rest).toBe(true);
    const action = lessonGuidance(6, state).actions[0], won = step(state, action);
    expect(lessonComplete(6, state, won, action)).toBe(true);
    expect(lessonGuidance(6, won).actions).toEqual([]);
  });

  it('tutorial gating compares action meaning, not object field order', () => {
    expect(isLessonActionAllowed(6, lessonState(6), { promotion: 'Q', to: 58, type: 'move', unitId: 'pawn-c' })).toBe(true);
    expect(() => lessonState(-1)).toThrow();
    expect(() => lessonState(7)).toThrow();
  });
});

describe('Warden decisions are replayable without touching a hunt', () => {
  it('teaches a direct strike at four while preserving saved approaches', () => {
    const exposed = step(lessonState(1), { type: 'attack', unitId: 'rook', target: 35 });
    const actions = lessonGuidance(1, exposed).actions;
    const direct = { type: 'attack', unitId: 'queen', target: 35 } as const;
    expect(actions).toContainEqual(direct);
    expect(lessonComplete(1, exposed, step(exposed, direct), direct)).toBe(true);
    const moves = actions.filter(a => a.type === 'move');
    expect(moves.length).toBeGreaterThanOrEqual(8);
    for (const move of moves) {
      const after = step(step(exposed, move), { type: 'end' });
      const attacks = lessonGuidance(1, after).actions;
      expect(attacks.length).toBeGreaterThan(0);
      for (const attack of attacks) {
        expect(lessonComplete(1, after, step(after, attack), attack)).toBe(true);
      }
    }
  });

  it('lets the boss demonstrate what happens without the move, guard or card', () => {
    for (const [index, unitId, hp] of [[0, 'king', 15], [4, 'pawn-e', 0], [5, 'king', 18]] as const) {
      const f = { ...wardenFrame(index), compare: true };
      expect(readWarden(f)).toEqual(f);
      const { game, done, blocked } = replayWarden(f);
      expect(game.units.find(u => u.id === unitId)?.hp).toBe(hp);
      expect([done, blocked]).toEqual([false, true]);
    }
  });

  it('restores a pending retreat, selected card and promotion, rejecting invalid actions', () => {
    const knight = lessonGuidance(2, lessonState(2)).actions.filter(a => a.type === 'attack' && a.target === 43);
    expect(knight.length).toBeGreaterThan(0);
    for (const f of [
      { ...wardenFrame(2), selected: 'knight', pendingAttack: knight, actionMode: 'attack' },
      { ...wardenFrame(5), selectedCard: 'marble-vow', cardTargets: ['king'] },
      { ...wardenFrame(6), selected: 'pawn-c', choice: lessonGuidance(6, lessonState(6)).actions },
    ]) expect(readWarden(JSON.parse(JSON.stringify(f)))).toEqual(f);
    expect(readWarden(wardenFrame(0, false, [{ type: 'end' }]))).toBeNull();
    expect(readWarden({ ...wardenFrame(0), selected: 'queen' })).toBeNull();
    expect(readWarden({ ...wardenFrame(6), choice: [{ type: 'surrender' }] })).toBeNull();
    expect(readWarden({ ...wardenFrame(), route: 'hunt', example: 'revive' })).toBeNull();
  });

  it('allows the player to see why rook and knight promotions fail', () => {
    for (const promotion of ['R', 'N'] as const) {
      const f = wardenFrame(6, false, [{ type: 'move', unitId: 'pawn-c', promotion, to: 58 }, { type: 'end' }]);
      const { game, stuck } = replayWarden(f);
      expect(stuck).toBe(promotion === 'R');
      expect(readWarden(f)).toEqual(f);
      if (promotion === 'N') {
        const jumps = lessonGuidance(6, game).actions;
        expect(jumps.length).toBeGreaterThan(0);
        for (const jump of jumps) {
          const attempt = wardenFrame(6, false, [...f.moves, jump]);
          expect(readWarden(attempt)).toEqual(attempt);
          const outcome = replayWarden(attempt);
          expect(outcome).toMatchObject({ done: false, stuck: true, game: { boss: { hp: 1 } } });
        }
      }
    }
  });

  it('shows round 25, camp choices, editor, budget and shared commands in the five modes', () => {
    const continued = routeStudy('hunt', 'wait').game;
    expect(continued).toMatchObject({ round: 25, phase: 'army', outcome: null });
    expect(continued.units.find(u => u.id === 'pawn-e')?.hp).toBe(0);
    expect(routeStudy('hunt', 'strike').game.outcome?.winner).toBe('army');
    expect(routeStudy('campaign', 'camp').game.phase).toBe('camp');
    for (const [example, knight, queen] of [['revive', 1, 3], ['heal', 0, 6]] as const) {
      const camp = routeStudy('campaign', example).game;
      expect(camp.boss.id).toBe('spire');
      expect(camp.units.find(u => u.id === 'knight')?.hp).toBe(knight);
      expect(camp.units.find(u => u.id === 'queen')?.hp).toBe(queen);
    }
    expect(routeStudy('practice', 'strike').game.boss).toMatchObject({ armor: 0, hp: 3 });
    expect(routeStudy('practice', 'edit').game.boss.hp).toBe(0);
    expect(routeStudy('builder', 'queen').budget).toBe(11);
    expect(routeStudy('builder', 'rook').budget).toBe(13);
    expect(routeStudy('coop', 'guard').game.commands).toBe(2);
    expect(routeStudy('coop', 'transfer').game.commands).toBe(3);
  });
});
