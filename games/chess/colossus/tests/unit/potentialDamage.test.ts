import { describe, expect, it } from 'vitest';
import {
  applyAction, boardForecast, createGame, editPractice, previewResponse, publicView,
  type GameState, type IntentStep,
} from '../../src/core';

const king = (s: GameState) => s.units.find(u => u.id === 'king')!;
const area = (...cells: number[]): IntentStep => ({ kind: 'area', label: { ru: 'Удар', en: 'Strike' }, damage: 5, cells });
function position() {
  const g = editPractice(createGame({ mode: 'practice', boss: 'pulsar', difficulty: 'veteran', shadowPawns: false, bossCards: false }),
    { units: [{ id: 'king', hp: 2 }], hand: ['formation', 'king-flight'], focus: 5 });
  g.intent.steps = [area(4, 4), area(4)];
  return g;
}

describe('potential damage and actual HP loss', () => {
  it('counts both hits even when the first ends the battle, without changing the response', () => {
    const g = position();
    const before = structuredClone(g);
    const forecast = boardForecast(g);
    expect(forecast.cells[4]).toMatchObject({ min: 10, max: 10, hits: [[5, 5]], hpLost: { min: 2, max: 2 } });
    expect(forecast.lethal).toBe(true);
    expect(g).toEqual(before);
    expect(previewResponse(g).damage.king).toBe(2);
    const reply = applyAction(g, { type: 'end' });
    expect(reply.events.filter(e => e.type === 'damage').map(e => e.amount)).toEqual([2]);
    expect(reply.outcome?.reason).toBe('king-dead');
    expect(king(reply)).toMatchObject({ hp: 0, square: null });
  });

  it('spends shield once and respects immunity, cancelled and dependent attacks', () => {
    const g = applyAction(position(), { type: 'card', cardId: 'formation', targets: ['king'] });
    expect(boardForecast(g).pieces.king).toMatchObject({ hits: [[2, 5]], max: 7, absorbed: 3, hpLost: { max: 2 } });
    g.intent.cancelledStep = 1;
    g.intent.steps.push({ ...area(4), requires: 1 });
    expect(boardForecast(g).pieces.king?.hits).toEqual([[2]]);
    king(g).invulnerable = 1;
    expect(boardForecast(g).pieces.king).toMatchObject({ max: 0, hpLost: { max: 0 } });
    expect(boardForecast(g).lethal).toBe(false);
  });

  it('counts simultaneous rays once and removes the dead blocker for the next target', () => {
    const g = position();
    king(g).hp = 20;
    const queen = g.units.find(u => u.id === 'queen')!;
    Object.assign(queen, { hp: 2, square: 28 });
    const ray: IntentStep = { ...area(28, 4), kind: 'rays', rays: [[28, 4], [28, 4]] };
    g.intent.steps = [ray, ray];
    const { pieces } = boardForecast(g);
    expect(pieces.queen).toMatchObject({ hits: [[5, 5]], hpLost: { max: 2 } });
    expect(pieces.king).toMatchObject({ hits: [[5]], hpLost: { max: 5 } });
    expect(king(applyAction(g, { type: 'end' })).hp).toBe(15);
  });

  it('prices a moving piece and a royal dash with their own HP and protection', () => {
    const g = position();
    for (const u of g.units) if (u.id !== 'king') Object.assign(u, { hp: 0, square: null });
    king(g).shield = 2;
    g.intent.steps = [area(12, 20), area(12, 20)];
    const { cells } = boardForecast(publicView(g), [
      { type: 'move', unitId: 'king', to: 12 },
      { type: 'card', cardId: 'king-flight', targets: ['king'], to: 20 },
    ]);
    for (const to of [12, 20]) expect(cells[to]).toMatchObject({ max: 8, hits: [[3, 5]], hpLost: { max: 2 } });
  });

  it('includes a shadow hit, burn and old fire but treats a shadow capture as removal', () => {
    const g = position();
    g.shadowPawns = [13, 12];
    king(g).burn = 1;
    g.fire = [4];
    const { pieces } = boardForecast(g);
    expect(pieces.king).toMatchObject({ hits: [[3, 1, 1, 5, 5]], max: 15, hpLost: { max: 2 } });
    expect(pieces.queen).toMatchObject({ captured: true, max: 0 });
  });

  it('keeps the eclipse nonlethal and the chosen axis secret, even with a shield', () => {
    const g = createGame({ boss: 'pulsar', difficulty: 'veteran', shadowPawns: false });
    g.round = 7;
    g.boss.anchor = 28;
    Object.assign(king(g), { hp: 2, square: 4 });
    g.intent.steps = [area(4), area(4)];
    for (const shield of [0, 3]) {
      king(g).shield = shield;
      const forecast = boardForecast(g);
      expect(forecast).toEqual(boardForecast(publicView(g)));
      expect(forecast.pieces.king).toMatchObject({
        min: shield ? 7 : 10, max: shield ? 9 : 11, hpLost: { min: 2, max: 2 },
      });
      expect(king(applyAction(g, { type: 'end' })).hp).toBe(0);
    }
  });
});
