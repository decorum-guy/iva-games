import { describe, expect, it } from 'vitest';
import { HUNT_BOSSES, applyAction, bossCells, createGame, createTutorialGame, legalActions, legalCardActions,
  previewResponse, publicView, restoreGame, squareFromName as sq } from '../../src/core';
import type { CreateOptions, GameState } from '../../src/core';

const end = { type: 'end' } as const;

function quietRound(squares: string[], options: CreateOptions = {}): GameState {
  const state = createGame({ mode: 'practice', difficulty: 'abyss', bossCards: false, ...options });
  state.shadowPawns = squares.map(sq);
  state.intent = { ...state.intent, rest: true, steps: [], bossCard: null };
  return state;
}
const unit = (s: GameState, id: string) => s.units.find(u => u.id === id)!;

describe('shadow waves', () => {
  it('resolves once on the committed reply, with the public forecast and private save replay agreeing', () => {
    const s = quietRound(['b2', 'f2'], { coop: true });
    const queen = unit(s, 'queen');
    queen.square = sq('c1');
    unit(s, 'bishop').square = sq('c3');
    // b2 can capture the rook on a1 or the queen on c1. It only takes the left-hand victim.
    const rook = unit(s, 'rook');
    rook.shield = 3; rook.invulnerable = 2;
    const king = unit(s, 'king');
    king.shield = 1;
    const view = publicView(s);
    expect(view.secret).toBeNull();
    expect(view.shadowPawns).toEqual(s.shadowPawns);
    const forecast = previewResponse(view);
    expect(forecast.deaths).toEqual(['rook']);
    expect(forecast.damage.king).toBe(2);
    expect(unit(forecast.state, 'queen').hp).toBe(queen.hp);
    expect(forecast.state.shadowPawns).toEqual([]);
    expect(s.shadowPawns).toEqual([sq('b2'), sq('f2')]);
    view.shadowPawns!.pop();
    expect(s.shadowPawns).toHaveLength(2);
    const oneConsent = applyAction(s, end, 'A');
    expect(oneConsent.round).toBe(s.round);
    expect(oneConsent.shadowPawns).toEqual(s.shadowPawns);
    expect(unit(oneConsent, 'rook').square).toBe(sq('a1'));
    const next = applyAction(oneConsent, end, 'B');
    expect(unit(next, 'rook')).toMatchObject({ hp: 0, square: null });
    expect(unit(next, 'king').hp).toBe(king.hp - 2);
    expect(next.events.filter(e => e.key === 'shadow-capture')).toHaveLength(1);
    expect(next).toEqual(applyAction(restoreGame(JSON.parse(JSON.stringify(oneConsent))), end, 'B'));
  });

  it('can be evaded by movement or a reposition card after the shadow appears', () => {
    const state = quietRound(['b2']);
    const walk = applyAction(state, { type: 'move', unitId: 'rook', to: sq('a4') });
    const afterWalk = previewResponse(walk);
    expect(unit(afterWalk.state, 'rook').hp).toBe(4);
    // The bishop is the alternate victim on c1.
    expect(afterWalk.deaths).toEqual(['bishop']);
    unit(state, 'bishop').square = sq('e3');
    state.hand = ['reposition'];
    const card = legalCardActions(state, 'reposition').find(a => a.type === 'card' && a.targets?.includes('rook') && a.to === sq('a2'))!;
    const afterCard = previewResponse(applyAction(state, card));
    const flight = afterCard.events.find(e => e.key === 'shadow-miss');
    expect(flight?.from).toBe(sq('b2'));
    expect([sq('a1'), sq('c1')]).toContain(flight?.to);
    expect(afterCard.deaths).toEqual([]);
    expect(afterCard.state.shadowPawns).toEqual([]);
  });

  it('handles edge files and both lethal and protected king hits', () => {
    const state = quietRound(['a2', 'h2']);
    unit(state, 'rook').square = sq('b1');
    const prediction = previewResponse(state);
    expect(prediction.events.filter(e => e.key === 'shadow-capture' && e.unitId === 'rook')).toHaveLength(1);
    expect(prediction.deaths).toContain('knight'); // h2 points to g1.
    expect(prediction.state.shadowPawns).toEqual([]);
    const threatened = quietRound(['d2']);
    // Clear the other diagonal so the king is definitely the victim.
    unit(threatened, 'bishop').square = sq('c3');
    unit(threatened, 'king').invulnerable = 1;
    expect(previewResponse(threatened).damage.king).toBe(0);
    unit(threatened, 'king').invulnerable = 0;
    unit(threatened, 'king').hp = 2;
    const loss = applyAction(threatened, end);
    expect(loss.outcome?.reason).toBe('king-dead');
  });

  it('never allows a move, capture, knight retreat, or reposition onto a shadow', () => {
    const state = quietRound(['a2', 'c3', 'h3']);
    state.hand = ['reposition'];
    const rookMoves = legalActions(state, 'rook').filter(a => a.type === 'move').map(a => a.to);
    expect(rookMoves).not.toContain(sq('a2'));
    expect(rookMoves).not.toContain(sq('a3'));
    expect(legalActions(state, 'pawn-c').filter(a => a.type === 'move')).toEqual([]);
    expect(legalActions(state, 'knight').some(a => a.type === 'move' && a.to === sq('h3'))).toBe(false);
    expect(legalCardActions(state, 'reposition').some(a => a.type === 'card' && state.shadowPawns!.includes(a.to!))).toBe(false);
    expect(legalActions(state).some(a => a.type === 'attack' && state.shadowPawns!.includes(a.target))).toBe(false);
    const shot = quietRound(['d2']);
    shot.boss.anchor = sq('d4');
    expect(legalActions(shot, 'queen').some(a => a.type === 'attack')).toBe(false);
    shot.shadowPawns = [];
    expect(legalActions(shot, 'queen').some(a => a.type === 'attack' && a.target === sq('d4'))).toBe(true);
    const leap = quietRound(['f5']);
    unit(leap, 'knight').square = sq('b5');
    const attacks = legalActions(leap, 'knight').filter(a => a.type === 'attack' && a.target === sq('d6'));
    expect(attacks.length).toBeGreaterThan(0);
    expect(attacks.some(a => a.type === 'attack' && a.retreat === sq('f5'))).toBe(false);
    expect(() => applyAction(leap, { type:'attack', unitId:'knight', target:sq('d6'), retreat:sq('f5') })).toThrow();
  });

  it('keeps older saved games and the base tutorial free of random waves', () => {
    expect(createTutorialGame().shadowPawns).toBeUndefined();
    const classic = createGame({ boss:'pulsar', mode:'practice', seed:5 });
    delete classic.shadowPawns;
    const restored = restoreGame(JSON.parse(JSON.stringify(classic)));
    let next = restored;
    for (let i=0; i<10 && next.phase === 'army'; i++) {
      const action = next.mustDiscard ? legalActions(next).find(a => a.type === 'discard')! : end;
      next = applyAction(next,action);
      expect(next.shadowPawns).toBeUndefined();
    }
    for (const boss of HUNT_BOSSES) {
      for (const mode of ['hunt','practice','builder'] as const) {
        const deployment = mode === 'builder' ? [{ type:'K' as const, square:4 }] : undefined;
        const game = createGame({ mode, boss, deployment, seed:5 });
        expect(Array.isArray(game.shadowPawns)).toBe(true);
      }
    }
    const campaign = createGame({ mode:'campaign', coop:true, seed:5 });
    expect(Array.isArray(campaign.shadowPawns)).toBe(true);
    expect(createGame({ shadowPawns:false }).shadowPawns).toBeUndefined();
  });

  it('telegraphs legal Pulsar waves in solo hunts, co-op, practice and the builder at both levels', () => {
    for (const difficulty of ['veteran', 'abyss'] as const) {
      for (const mode of ['hunt', 'practice', 'builder'] as const) {
        const deployment = mode === 'builder' ? [{ type: 'K' as const, square: 4 }] : undefined;
        const state = createGame({ boss: 'pulsar', mode, difficulty, deployment, seed: 0 });
        expect(state.shadowPawns!.length).toBeGreaterThan(0);
        expect(state.shadowPawns!.length).toBeLessThanOrEqual(difficulty === 'veteran' ? 2 : 3);
        expect(publicView(state).shadowPawns).toEqual(state.shadowPawns);
        expect(restoreGame(JSON.parse(JSON.stringify(state)))).toEqual(state);
        expect(() => restoreGame({ ...state, shadowPawns: [state.boss.anchor] })).toThrow('invalid-shadows');
      }
      const coop = createGame({ boss: 'pulsar', coop: true, difficulty, seed: 0 });
      const consentA = applyAction(coop, end, 'A');
      expect(consentA.shadowPawns).toEqual(coop.shadowPawns);
      expect(applyAction(consentA, end, 'B').round).toBe(2);
    }
  });

  it('settles visible shadows before the hidden eclipse and replays both effects on round seven', () => {
    // The cross on this seed reaches d4. Its nonlethal pulse cannot spend the
    // shield reserved for the publicly forecast shadow from e5.
    const state = quietRound(['e5'], { boss: 'pulsar', mode: 'hunt', seed: 1 });
    state.round = 7;
    Object.assign(unit(state, 'king'), { square: sq('d4'), hp: 3, shield: 1 });
    const forecast = previewResponse(publicView(state));
    expect(forecast.kingDies).toBe(false);
    expect(forecast.damage.king).toBe(2);
    expect(forecast.events.some(e => e.type === 'eclipse')).toBe(false);
    const next = applyAction(state, end);
    const kingHit = next.events.findIndex(e => e.key === 'shadow-king');
    expect(kingHit).toBeGreaterThanOrEqual(0);
    const eclipse = next.events.findIndex(e => e.type === 'eclipse');
    expect(eclipse).toBeGreaterThan(kingHit);
    expect(next.events[eclipse].cells).toContain(sq('d4'));
    expect(unit(next, 'king').hp).toBe(1);
    expect(next.round).toBe(8);
    expect(applyAction(restoreGame(JSON.parse(JSON.stringify(state))), end)).toEqual(next);
  });

  it('restores only non-overlapping waves within the current difficulty limit', () => {
    const state = quietRound(['b2'], {difficulty:'initiate'});
    expect(restoreGame(state)).toEqual(state);
    const overlappingDiagonals = quietRound(['a3','c3']); // Both threaten b2.
    expect(() => restoreGame(overlappingDiagonals)).toThrow('invalid-shadows');
    for (const invalid of [[-1],[64],[1.5],[sq('a1')],[state.boss.anchor],[sq('b2'),sq('b2')],[sq('h4'),sq('g4')]]) {
      expect(() => restoreGame({ ...state, shadowPawns: invalid })).toThrow();
    }
  });

  it('rolls reproducible chance-based waves within the four difficulty caps', () => {
    const levels = ['initiate','knight','veteran','abyss'] as const;
    const counts: number[] = [];
    for (const [index,difficulty] of levels.entries()) {
      const perSeed = [];
      const cap = [1,1,2,3][index];
      for (let seed=0; seed<160; seed++) {
        const state = createGame({ seed, difficulty });
        const wave = state.shadowPawns!;
        perSeed.push(wave.length);
        expect(new Set(wave).size).toBe(wave.length);
        expect(wave.every(square => !bossCells(state.boss).includes(square) && !state.units.some(u => u.square === square))).toBe(true);
      }
      expect(perSeed).toContain(0);
      expect(perSeed).toContain(cap);
      expect(Math.max(...perSeed)).toBe(cap);
      counts.push(perSeed.filter(Boolean).length);
    }
    // A broad seed sweep checks the order without tying future balancing to exact percentages.
    expect(counts).toEqual([...counts].sort((a,b) => a-b));
  });
});
