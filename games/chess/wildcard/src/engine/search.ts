import { searchGame } from "@chess-2/engine-sdk";
import type { GameAdapter, SearchOptions } from "@chess-2/engine-sdk";
import {
  actionKey,
  attacks,
  applyCommand,
  createInitialState,
  deckForSize,
  frozen,
  inCheck,
  legalActions,
  pieceAt,
  positionKey,
  rank,
  file,
  seededRandom,
} from "../core";
import type {
  Action,
  Card,
  CardType,
  GameState,
  PlayerView,
  Side,
} from "../core";
const worth = {
  pawn: 100,
  knight: 320,
  bishop: 335,
  rook: 510,
  queen: 930,
  king: 0,
};
export const LEVELS = Array.from({ length: 10 }, (_, i) => ({
  level: i + 1,
  elo: 600 + i * 150,
  depth: i < 3 ? 1 : i < 7 ? 2 : 3,
  nodes: 50 + i * i * 24,
  time: 160 + i * 65,
  noise: Math.max(0, 8 - i) * 22,
}));
/** This boundary accepts a projection, never the server state or shuffle seed. */
export function sampleBelief(view: PlayerView, seed: number): GameState {
  const random = seededRandom(seed),
    s = createInitialState(0);
  Object.assign(s, {
    pieces: view.pieces.map((p) => ({ ...p })),
    side: view.side,
    turnSerial: view.turnSerial,
    effects: view.effects.map((e) => ({ ...e, pieceIds: [...e.pieceIds] })),
    enPassant: view.enPassant,
    quietPly: view.quietPly,
    outcome: view.outcome,
    drawOffer: view.drawOffer,
    lastMove: view.lastMove ?? null,
    playedCards: [...(view.playedCards ?? [])],
    repetition: {},
  });
  for (const side of ["white", "black"] as const) {
    const total = view.handCounts[side] + view.deckCounts[side] + view.discards[side].length;
    const pool: CardType[] = Object.entries(deckForSize(total)).flatMap(([type, n]) =>
      Array<CardType>(n).fill(type as CardType),
    );
    const revealed = [
      ...view.discards[side],
      ...(view.viewer === side ? view.hand : []),
    ];
    for (const card of revealed) {
      const i = pool.indexOf(card.type);
      if (i >= 0) pool.splice(i, 1);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let counter = 0;
    const sampled = (): Card => ({
      id: `belief-${side}-${counter++}`,
      type: pool.shift()!,
    });
    s.hands[side] =
      view.viewer === side
        ? view.hand.map((c) => ({ ...c }))
        : Array.from({ length: view.handCounts[side] }, sampled);
    s.decks[side] = Array.from({ length: view.deckCounts[side] }, sampled);
    s.discards[side] = view.discards[side].map((c) => ({ ...c }));
  }
  s.repetition[positionKey(s)] = 1;
  return s;
}
export function evaluate(s: GameState, perspective: Side): number {
  let score = 0;
  for (const p of s.pieces) {
    const sign = p.side === perspective ? 1 : -1,
      center =
        3.5 -
        Math.abs(file(p.square) - 3.5) +
        3.5 -
        Math.abs(rank(p.square) - 3.5);
    score +=
      sign *
      (worth[p.type] +
        (p.type === "pawn"
          ? directionalProgress(p.side, rank(p.square)) * 6
          : center * 5) -
        (frozen(s, p.id) ? worth[p.type] * 0.12 : 0));
  }
  // At a shallow leaf, account for an immediate recapture before valuing a material gain.
  let bestCapture = 0;
  for (const target of s.pieces) {
    if (target.side === s.side || target.type === "king") continue;
    const attackers = s.pieces.filter(p => p.side === s.side && attacks(s, p, target.square));
    if (!attackers.length) continue;
    const defended = s.pieces.some(p => p.side === target.side && attacks(s, p, target.square));
    const cost = defended ? Math.min(...attackers.map(p => p.type === "king" ? 2000 : worth[p.type])) : 0;
    bestCapture = Math.max(bestCapture, worth[target.type] - cost);
  }
  score += (s.side === perspective ? 1 : -1) * bestCapture * 0.8;
  // With mating material left, coordinate the king and drive the lone king to the edge.
  for (const side of ["white", "black"] as const) {
    const defenders = s.pieces.filter(p => p.side !== side);
    if (defenders.length !== 1 || !s.pieces.some(p => p.side === side && (p.type === "rook" || p.type === "queen"))) continue;
    const enemy = defenders[0].square;
    const king = s.pieces.find(p => p.side === side && p.type === "king")!.square;
    const edge = Math.min(file(enemy), 7 - file(enemy), rank(enemy), 7 - rank(enemy));
    const distance = Math.max(Math.abs(file(king) - file(enemy)), Math.abs(rank(king) - rank(enemy)));
    score += (side === perspective ? 1 : -1) * (72 - edge * 16 - distance * 8);
  }
  score +=
    (s.hands[perspective].length -
      s.hands[perspective === "white" ? "black" : "white"].length) *
    16;
  if (inCheck(s, perspective)) score -= 35;
  if (inCheck(s, perspective === "white" ? "black" : "white")) score += 35;
  return score;
}
const directionalProgress = (side: Side, y: number) =>
  side === "white" ? y : 7 - y;
function priority(s: GameState, a: Action): number {
  const m = a.type === "move" ? a : a.move;
  let v = 0;
  if (m) {
    const p = s.pieces.find((p) => p.id === m.pieceId),
      target = pieceAt(s, m.to);
    v +=
      (target ? worth[target.type] * 8 - (p ? worth[p.type] : 0) : 0) +
      (m.promotion ? worth[m.promotion] : 0) +
      20 -
      Math.abs(file(m.to) - 3.5) * 3 -
      Math.abs(rank(m.to) - 3.5) * 3;
    if (p?.type === "pawn") v += 12;
  }
  if (a.type === "play") {
    const type = s.hands[s.side].find((c) => c.id === a.cardId)?.type;
    v -= 12;
    if (type === "cryo") {
      const target = s.pieces.find((p) => p.id === a.targetId);
      v += target ? worth[target.type] * 0.08 : 0;
    }
    if (type === "quarantine" && a.target) {
      const close = s.pieces.filter(
        (p) =>
          p.side !== s.side &&
          Math.abs(file(p.square) - file(a.target!)) +
            Math.abs(rank(p.square) - rank(a.target!)) ===
            1,
      );
      v += close.length * 8;
    }
    if (type === "harpoon") {
      const victim = s.pieces.find(p => p.id === a.secondId);
      if (victim && victim.side !== s.side) v += 20 + worth[victim.type] * 0.04;
    }
    if (type === "duplicate" || type === "metamorphosis") v += 28;
    if (type === "fate") v += 30;
  }
  return v;
}
export function chooseAction(
  view: PlayerView,
  level = 4,
  seed = 1,
  options: SearchOptions = {},
): { action: Action | null; nodes: number; depth: number } {
  if (view.viewer !== view.side || view.outcome || !view.legalActions.length)
    return { action: null, nodes: 0, depth: 0 };
  const preset = LEVELS[Math.max(0, Math.min(9, level - 1))],
    belief = sampleBelief(view, seed),
    random = seededRandom(seed ^ 0x51f15e);
  const beam = 12 + level * 4;
  const adapter: GameAdapter<GameState, Action, Side> = {
    id: "wildcard-belief",
    version: "wildcard-v1-belief-1",
    information: "perfect",
    player: (s) => s.side,
    legalActions: (s) => {
      const list = s === belief ? view.legalActions : legalActions(s);
      const placements = new Map<string, number>();
      return list
        .map((a) => ({ a, p: priority(s, a) }))
        .sort((a, b) => b.p - a.p)
        .filter(({ a }) => {
          if (a.type !== "play" || !a.move || !a.target) return true;
          const key = JSON.stringify(a.move);
          const count = placements.get(key) ?? 0;
          placements.set(key, count + 1);
          return count < 2;
        })
        .slice(0, beam)
        .map((x) => x.a);
    },
    outcomes: () => [{ chance: undefined, weight: 1 }],
    apply: (s, a) => applyCommand(s, a).state,
    terminal: (s) => s.outcome,
    evaluate,
    actionKey,
    orderActions: (s, actions) =>
      actions.map((action) => ({ action, priority: priority(s, action) })),
    turnsElapsed: (a, b) => b.turnSerial - a.turnSerial,
    canEvaluate: () => true,
    cacheIdentity: (s) => ({
      position: positionKey(s) + ":" + s.quietPly,
      history: s.repetition,
    }),
  };
  const result = searchGame(
    adapter,
    belief,
    {
      maxDepth: preset.depth,
      maxNodes: preset.nodes,
      maxTimeMs: preset.time,
      temperature: preset.noise,
    },
    { random, ...options },
  );
  return {
    action: result.action,
    nodes: result.diagnostics.nodes,
    depth: result.diagnostics.depth,
  };
}
