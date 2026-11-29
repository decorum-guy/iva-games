import { searchGame } from "@chess-2/engine-sdk";
import type { GameAdapter, SearchBudget } from "@chess-2/engine-sdk";
import {
  actionKey,
  applyAction,
  applyLegalMove,
  file,
  inCheck,
  legalActions,
  materialValue,
  opposite,
  positionKey,
  rank,
} from "../core";
import type { Action, Color, State } from "../core";
export const levels = Array.from(
  { length: 10 },
  (_, i) =>
    ({
      level: i + 1,
      elo: 600 + i * 150,
      budget: {
        maxDepth: i < 2 ? 1 : i < 5 ? 2 : i < 8 ? 3 : 4,
        maxNodes: [80, 160, 350, 700, 1200, 2000, 3500, 5500, 8000, 12000][i],
        maxTimeMs: [120, 180, 250, 350, 500, 700, 1000, 1300, 1700, 2200][i],
        temperature: [180, 130, 90, 65, 40, 25, 15, 8, 3, 0][i],
      },
    }) satisfies { level: number; elo: number; budget: SearchBudget },
);
export function evaluate(state: State, perspective: Color): number {
  let result = 0;
  state.board.forEach((unit, at) => {
    if (!unit) return;
    let value = 0;
    const center = 7 - (Math.abs(file(at) - 3.5) + Math.abs(rank(at) - 3.5));
    for (const c of unit.components) {
      value += materialValue[c.kind];
      if (c.kind === "P")
        value += (unit.color === "white" ? rank(at) - 1 : 6 - rank(at)) * 8;
      if (c.kind === "N" || c.kind === "B") value += center * 7;
    }
    if (unit.components.length === 2) {
      const types = new Set(unit.components.map((c) => c.kind));
      value += types.size === 2 ? 75 : 8;
      value -= 25;
    }
    if (unit.components[0].kind !== "K") value += center * 2;
    result += (unit.color === perspective ? 1 : -1) * value;
  });
  if (inCheck(state, perspective)) result -= 32;
  if (inCheck(state, opposite(perspective))) result += 32;
  return result;
}
export const adapter: GameAdapter<State, Action, Color> = {
  id: "chimera",
  version: "chimera-search@1",
  information: "perfect",
  player: (s) => s.turn,
  legalActions,
  outcomes: () => [{ chance: undefined, weight: 1 }],
  apply: (s, a) => (!("from" in a) ? applyAction(s, a) : applyLegalMove(s, a)),
  terminal: (s) => s.result,
  evaluate,
  actionKey,
  orderActions: (s, actions) =>
    actions.map((action) => ({
      action,
      priority: !("from" in action)
        ? 0
        : (action.kind === "fuse"
            ? 25
            : (s.board[action.to]?.components.reduce(
                (n, c) => n + materialValue[c.kind],
                0,
              ) ?? 0) * 10) +
          (action.promotion ? materialValue[action.promotion] : 0) +
          (action.kind === "split" ? 8 : 0),
    })),
  turnsElapsed: () => 1,
  canEvaluate: () => true,
  cacheIdentity: (s) => ({
    position: positionKey(s),
    history: JSON.stringify([s.quietPly, s.repetitions]),
  }),
};
export function chooseAction(
  state: State,
  level = 4,
  options: {
    random?: () => number;
    timeLimitMs?: number;
    nodeLimit?: number;
  } = {},
) {
  return searchGame(
    adapter,
    state,
    levels[Math.max(0, Math.min(9, level - 1))].budget,
    options,
  );
}
