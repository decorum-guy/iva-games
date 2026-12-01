import { describe, expect, it } from 'vitest';
import { BOSSES, builderBudget, HUNT_BOSSES, applyAction, bossCells, bossDifficulties, builderCanPlace,
  builderCost, builderErrors, createGame, defaultBuilderDeployment, eclipseAnnounced, legalActions,
  legalCardActions, publicView, restoreGame } from '../../src/core';
import type { DeploymentPiece } from '../../src/core';

describe('army builder', () => {
  const king = { type: 'K', square: 4 } as const;
  const make = (type: DeploymentPiece['type'], square: number) => ({ type, square });

  it('keeps the free king and all purchases within ranks one through three, with pawns on two or three', () => {
    for (const boss of HUNT_BOSSES) {
      const body = bossCells(BOSSES[boss]);
      for (let square = 0; square < 64; square++) {
        for (const type of ['K','Q','R','B','N'] as const) {
          expect(builderCanPlace(type, square, boss)).toBe(square < 24 && !body.includes(square));
        }
        expect(builderCanPlace('P', square, boss)).toBe(square >= 8 && square < 24 && !body.includes(square));
      }
      for (const difficulty of bossDifficulties(boss)) {
        const deployment = defaultBuilderDeployment();
        expect(builderCost(deployment)).toBe(0);
        const game = createGame({ boss, mode: 'builder', difficulty, deployment });
        expect(game.units).toHaveLength(1);
        expect(restoreGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
        expect(legalActions(game).some(action => action.type === 'move')).toBe(true);
      }
    }
    expect(() => createGame({ mode: 'builder', deployment: [king], coop: true })).toThrow('empty-coop-army');
    expect(() => createGame({ mode: 'builder', boss: 'pulsar', difficulty: 'knight', deployment: [king] })).toThrow('invalid-difficulty');
  });

  it('checks individual caps, point budgets, king count, allowed ranks and boss footprint', () => {
    const bishops = [0,1,2,3,5].map(i => make('B', i));
    expect(builderErrors([king, ...bishops.slice(0,4)], 'pulsar', 'abyss')).toEqual([]);
    expect(builderErrors([king, ...bishops], 'regent', 'initiate')).toEqual(['cap']);
    const all = [king, make('N', 3), make('Q', 2), make('R', 1)];
    expect(builderCost(all)).toBe(13);
    expect(builderErrors(all, 'oracle', 'veteran')).toEqual([]);
    expect(builderErrors(all, 'regent', 'veteran')).toEqual(['budget']);
    expect(builderErrors(all, 'regent', 'abyss')).toEqual(['budget']);
    expect(bossDifficulties('pulsar').map(difficulty => builderBudget('pulsar', difficulty))).toEqual([15,12]);
    expect(bossDifficulties('regent').map(difficulty => builderBudget('regent', difficulty))).toEqual([20,17,12,9]);
    expect(builderErrors([make('P',8)], 'regent', 'initiate')).toContain('king');
    expect(builderErrors([king,make('K', 5)], 'regent', 'initiate')).toContain('king');
    expect(builderErrors([king,make('P', 4)], 'regent', 'initiate')).toEqual(expect.arrayContaining(['zone','occupied']));
    expect(builderErrors([make('K',44)], 'regent', 'initiate')).toContain('occupied');
    for (const square of [24,32,63]) {
      const deployment = [make('K', square)];
      expect(builderErrors(deployment, 'regent', 'initiate')).toContain('zone');
      expect(() => createGame({ mode: 'builder', deployment })).toThrow('invalid-deployment');
    }
    expect(builderErrors([king,make('N', 25)], 'regent', 'initiate')).toContain('zone');
    expect(builderErrors([make('K', -1)], 'regent', 'initiate')).toContain('square');
    for (const invalid of [null, {}, [{type:['K'], square:4}], [king, null], [{...king, hp:20}]]) {
      expect(builderErrors(invalid, 'regent', 'initiate')).toContain('army');
    }
    expect(() => createGame({ mode: 'hunt', deployment: [king] })).toThrow('invalid-deployment');
  });

  it('plays from the purchased squares, keeps the deployment independent and checks it on reload', () => {
    const deployment = [make('R',21), make('K',23), make('P',11)];
    const game = createGame({ mode: 'builder', coop: true, deployment });
    expect(game.units.find(u => u.type === 'K')).toMatchObject({ owner:'A', square:23, startSquare:23 });
    expect(game.units.find(u => u.type === 'R')).toMatchObject({ square:21, startSquare:21 });
    const first = legalActions(game, undefined, 'A').find(a => a.type === 'move')!;
    const next = applyAction(game, first, 'A');
    expect(next.units.filter(u => u.owner === 'B')).toHaveLength(1);
    expect(restoreGame(JSON.parse(JSON.stringify(next)))).toEqual(next);
    publicView(next).deployment![0].square = 63;
    deployment[0].square = 40;
    expect(next.deployment![0].square).toBe(21);
    expect(() => restoreGame({ ...next, deployment: next.deployment!.slice(0,2) })).toThrow();
    expect(() => restoreGame({ ...next, mode: 'hunt' })).toThrow('invalid-deployment');
  });

  it('preserves the Pulsar adaptive attack and eclipse in builder games', () => {
    const state = createGame({ boss:'pulsar', mode:'builder', deployment:[king,make('N',1),make('N',6)], bossCards:false });
    const next = applyAction(state, { type:'end' });
    expect(next.intent.name.en).toBe('Knightfall');
    expect(eclipseAnnounced({ ...next, round:7 })).toBe(true);
  });

  it('enforces living piece caps for board, card and forced promotions, releasing the slot on death', () => {
    const state = createGame({ mode:'builder', deployment:[king,make('Q',3),make('P',8)] });
    const pawn = state.units.find(u => u.type === 'P')!;
    pawn.square = 48;
    state.hand = ['reposition'];
    const targets = () => legalCardActions(state, 'reposition').filter(a => a.type === 'card' && a.to === 56)
      .map(a => a.type === 'card' && a.promotions![pawn.id]);
    expect(targets()).toEqual(['R','B','N']);
    expect(legalActions(state, pawn.id).filter(a => a.type === 'move' && a.to === 56)).toHaveLength(3);
    const queen = state.units.find(u => u.type === 'Q')!;
    queen.hp = 0; queen.square = null;
    expect(targets()).toContain('Q');
    queen.hp = 6; queen.square = 3;
    state.phase = 'promotion'; state.pendingPromotions = [pawn.id]; pawn.square = 56;
    expect(legalActions(state).map(a => a.type === 'promote' && a.promotion)).toEqual(['R','B','N']);
  });
});
