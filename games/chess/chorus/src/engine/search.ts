import { searchGame } from "@chess-2/engine-sdk";
import type {
  GameAdapter,
  SearchBudget,
  SearchOptions,
} from "@chess-2/engine-sdk";
import {
  actionKey,
  applyAction,
  attacks,
  inCheck,
  representativeActions,
  positionKey,
  previewAction,
} from "../core";
import type { Action, Side, State } from "../core";
export const ENGINE_VERSION = "chorus-search-v1";
export const PRESET_VERSION = "chorus-presets-v1";
export interface Preset extends SearchBudget {
  id: number;
  anchor: number;
}
export const PRESETS: Preset[] = [
  [1, 100, 100, 1.4],
  [1, 220, 140, 1],
  [2, 450, 220, 0.7],
  [2, 900, 350, 0.45],
  [2, 1800, 550, 0.28],
  [3, 3500, 850, 0.18],
  [3, 7000, 1200, 0.1],
  [4, 14000, 1800, 0.05],
  [4, 28000, 2500, 0.02],
  [5, 56000, 3600, 0],
].map(([maxDepth, maxNodes, maxTimeMs, temperature], i) => ({
  id: i + 1,
  anchor: 400 + 200 * i,
  maxDepth,
  maxNodes,
  maxTimeMs,
  temperature,
}));
const values = { P: 100, N: 305, B: 315, R: 500, Q: 900, K: 0 };
export function evaluate(state: State, perspective: Side): number {
  let score = 0;
  for (const p of state.pieces) {
    const sign = p.side === perspective ? 1 : -1,
      x = p.square % 8,
      y = Math.floor(p.square / 8),
      centre = 7 - Math.abs(3.5 - x) - Math.abs(3.5 - y),
      forward = p.side === "white" ? y : 7 - y;
    let v =
      values[p.type] +
      (p.type === "P" ? forward * 9 : centre * (p.type === "N" ? 10 : 3));
    if (p.type !== "K") {
      const defended = state.pieces.some(
        (q) =>
          q.side === p.side && q.id !== p.id && attacks(state, q, p.square),
      );
      const threatened = state.pieces.some(
        (q) => q.side !== p.side && attacks(state, q, p.square),
      );
      if (threatened) v -= values[p.type] * (defended ? 0.09 : 0.26);
    } else {
      v -= centre * 5;
      if (
        p.square === 6 ||
        p.square === 2 ||
        p.square === 62 ||
        p.square === 58
      )
        v += 25;
    }
    score += sign * v;
  }
  if (inCheck(state, perspective)) score -= 35;
  if (inCheck(state, perspective === "white" ? "black" : "white")) score += 35;
  return score;
}
export const chorusAdapter: GameAdapter<State, Action, Side> = {
  id: "chorus",
  version: ENGINE_VERSION,
  information: "perfect",
  player: (s) => s.turn,
  legalActions: representativeActions,
  outcomes: () => [{ chance: undefined, weight: 1 }],
  apply: (s, a) => applyAction(s, a, { record: false }),
  terminal: (s) => s.result,
  evaluate,
  actionKey,
  turnsElapsed: (a, b) => b.ply - a.ply,
  canEvaluate: () => true,
  cacheIdentity: (s) => ({
    position: positionKey(s) + "|" + s.quietPly,
    history: s.repetition,
  }),
  orderActions: (s, actions) =>
    actions.map((action) => {
      const moves = ["order", "king", "castle"].includes(action.kind)
        ? previewAction(s, action as Parameters<typeof previewAction>[1])
        : null;
      const priority = (moves ?? []).reduce(
        (n, m) =>
          n +
          (m.captured
            ? values[s.pieces.find((p) => p.id === m.captured)!.type] * 10
            : 0) +
          (m.promotion ? values[m.promotion] * 8 : 0) +
          2,
        0,
      );
      return { action, priority };
    }),
  fallbackScore: (s, a, side, priority) =>
    a.kind === "claim-draw" || a.kind === "accept-draw"
      ? 0
      : evaluate(s, side) + priority * 0.01,
};
export function search(
  state: State,
  preset: Preset,
  options: SearchOptions = {},
) {
  const result = searchGame(chorusAdapter, state, preset, options);
  return { command: result.action, diagnostics: result.diagnostics };
}
