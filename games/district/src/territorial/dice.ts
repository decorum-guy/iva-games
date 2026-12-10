import { randomStream } from '../random';
import type { TerritoryState } from './types';

const faces = (pair: number): [number, number] => [Math.floor(pair / 6) + 1, pair % 6 + 1];

/** Draw once per committed turn. The remaining ordered pairs stay in the private save. */
export function drawTerritoryDice(state: TerritoryState): [number, number] {
  if (!state.rules.balancedDice) {
    const draw = randomStream(state.seed, `roll:${state.turn}`);
    return [draw(6) + 1, draw(6) + 1];
  }

  if (!state.diceDeck || state.diceDeck.length <= 12) {
    state.diceDeck = Array.from({ length: 36 }, (_, pair) => pair);
  }
  const deck = state.diceDeck;
  const previous = state.latestRoll?.sum;
  const weights = deck.map(pair => {
    const [left, right] = faces(pair);
    return left + right === previous ? 7 : 10;
  });
  const draw = randomStream(state.seed, `balanced-roll:${state.turn}`);
  let ticket = draw(weights.reduce((total, weight) => total + weight, 0));
  let index = 0;
  while (ticket >= weights[index]) {
    ticket -= weights[index];
    index++;
  }
  return faces(deck.splice(index, 1)[0]);
}
