import { describe, expect, it } from 'vitest';
import {
  CARD_LIST,
  DECK_LIMITS,
  PRESETS,
  STARTER_CARDS,
  applyAction,
  createGame,
  deckPoints,
  fitDeck,
  legalActions,
  presetDeck,
  publicView,
  replayGame,
  restoreGame,
  validateDeck,
  undoGame,
  validateState,
} from '../../src/core';
import type { Difficulty, Preset } from '../../src/core';

describe('budget decks', () => {
  for (const difficulty of Object.keys(DECK_LIMITS) as Difficulty[]) {
    for (const preset of Object.keys(PRESETS) as Preset[])
      it(difficulty + ' ' + preset, () => {
        const deck = presetDeck(preset, difficulty);
        expect(validateDeck(deck, difficulty)).toEqual([]);
        expect(deck.length).toBe(DECK_LIMITS[difficulty].size);
        if (preset === 'royal') {
          expect(deck.filter((c) => c.startsWith('king-'))).toHaveLength(4);
          expect(deck).toContain('formation');
        }
        const g = createGame({ deck, difficulty, seed: 123, budgetDeck: true });
        expect(restoreGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
        expect(g.hand).toHaveLength(3);
        expect(g.deckRemaining).toBe(deck.length - 3);
        for (const cards of [[g.hand[1]], g.hand.slice(0, 2), g.hand]) {
          const action = { type: 'redraw' as const, cards };
          const next = applyAction(g, action);
          expect(next.hand.some((id) => cards.includes(id))).toBe(false);
          expect(next.hand).toEqual(expect.arrayContaining(g.hand.filter((id) => !cards.includes(id))));
          expect(next.commands).toBe(g.commands);
          expect(next.focus).toBe(g.focus);
          expect(next.deckRemaining).toBe(g.deckRemaining);
          expect(validateState(next)).toEqual([]);
          expect(() => undoGame(next, g)).toThrow();
          expect(replayGame(g, [{ action }])).toEqual(next);
          expect(() => applyAction(next, { type: 'redraw', cards: next.hand })).toThrow();
        }
      });
  }
  it('allows the seven strongest together and charges for any extra', () => {
    const elite = CARD_LIST.filter((c) => ['epic', 'legendary'].includes(c.rarity)).map((c) => c.id);
    expect(deckPoints(elite)).toBe(24);
    expect(validateDeck(elite, 'abyss')).toEqual([]);
    expect(validateDeck([...elite, 'bandage'], 'abyss')).toEqual(['over-budget']);
    expect(fitDeck([...elite, 'bandage'], 'abyss')).toEqual(elite);
    expect(validateDeck(elite.slice(1), 'abyss')).not.toEqual([]);
    expect(validateDeck([...elite, elite[0]], 'initiate')).not.toEqual([]);
    expect(validateDeck(presetDeck('balanced', 'initiate'), 'abyss')).not.toEqual([]);
    const g = createGame({ budgetDeck: true, deck: elite, difficulty: 'abyss' });
    for (const cards of [[], [g.hand[0], g.hand[0]], ['bandage' as const]])
      expect(() => applyAction(g, { type: 'redraw', cards })).toThrow();
    expect(() => applyAction(publicView(g), { type: 'redraw', cards: g.hand })).toThrow();
    const moved = applyAction(g, legalActions(g).find((a) => a.type === 'move')!);
    expect(() => applyAction(moved, { type: 'redraw', cards: g.hand })).toThrow();
  });
  it('keeps classic archives intact and deals varied hands to new players', () => {
    const g = createGame();
    expect(g.hand).toEqual(STARTER_CARDS);
    expect(restoreGame(g)).toEqual(g);
    expect(() => applyAction(g, { type: 'redraw', cards: g.hand })).toThrow();
    const hands = Array.from({ length: 20 }, (_, seed) => createGame({ seed, budgetDeck: true }).hand.join());
    expect(new Set(hands).size).toBeGreaterThan(10);
  });
});
