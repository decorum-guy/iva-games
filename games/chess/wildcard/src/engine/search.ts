import { searchGame } from "@chess-2/engine-sdk";
import type { GameAdapter, SearchOptions } from "@chess-2/engine-sdk";
import {
  DIAG,
  KING,
  KNIGHT,
  ORTHO,
  actionKey,
  attacks,
  applyCommand,
  createInitialState,
  deckForSize,
  direction,
  frozen,
  forbidden,
  marked,
  offset,
  opposite,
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
  Move,
  Piece,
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
type Board = Pick<GameState, "pieces" | "effects">;

// Net value of the best immediate capture of one victim, allowing a recapture.
// A quarantine blocks landing, and a blood-debt victim can take its capturer with it.
function exposedMaterial(board: Board, victim: Piece): number {
  if (victim.type === "king") return 0;
  const enemy = opposite(victim.side);
  if (forbidden(board, enemy, victim.square)) return 0;
  let best = 0;
  for (const attacker of board.pieces) {
    if (attacker.side !== enemy || !attacks(board, attacker, victim.square)) continue;
    const mutualLoss = attacker.type !== "king" && marked(board, victim.id);
    const remaining = board.pieces.filter(p => p !== victim && p !== attacker);
    if (!mutualLoss) remaining.push({ ...attacker, square: victim.square });
    const after = { pieces: remaining, effects: board.effects };
    if (inCheck(after, enemy)) continue;
    const defended = remaining.some(p => p.side === victim.side && attacks(after, p, victim.square));
    const cost = mutualLoss || defended ? worth[attacker.type] : 0;
    best = Math.max(best, worth[victim.type] - cost);
  }
  return best;
}
// A blocked queen has little tempo to lose. Count the directions the piece could
// actually use once thawed, including pawn captures and the forward push.
function freezeValue(s: GameState, piece: Piece): number {
  const forward = direction(piece.side);
  const directions = piece.type === "pawn"
    ? [[0, forward], [-1, forward], [1, forward]]
    : { knight: KNIGHT, bishop: DIAG, rook: ORTHO, queen: KING, king: KING }[piece.type];
  let exits = 0;
  for (const [dx, dy] of directions) {
    const square = offset(piece.square, dx, dy);
    if (!square || forbidden(s, piece.side, square)) continue;
    const target = pieceAt(s, square);
    if (target?.side === piece.side || (piece.type === "pawn" && Boolean(target) !== (dx !== 0))) continue;
    exits++;
  }
  return worth[piece.type] * 0.03 * Math.min(exits, 4);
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
        (frozen(s, p.id) ? freezeValue(s, p) : 0));
  }
  // At a shallow leaf, account for an immediate recapture before valuing a material gain.
  let bestCapture = 0;
  for (const target of s.pieces) {
    if (target.side === s.side || target.type === "king") continue;
    bestCapture = Math.max(bestCapture, exposedMaterial(s, target));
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
function rankCandidates(s: GameState, actions: readonly Action[], beam: number, probe?: () => void) {
  // Quarantine can attach dozens of target squares to the same ordinary move.
  const moveValues = new Map<string, { score: number; recapture: number }>();
  const exposure = new Map<string, number>();
  const hand = new Map(s.hands[s.side].map(card => [card.id, card.type]));
  function valueMove(move: Move) {
    const key = `${move.pieceId}:${move.to}:${move.promotion ?? ""}`;
    const cached = moveValues.get(key);
    if (cached) return cached;
    const piece = s.pieces.find(p => p.id === move.pieceId)!;
    let victim = pieceAt(s, move.to);
    if (!victim && piece.type === "pawn" && s.enPassant?.target === move.to && file(piece.square) !== file(move.to)) {
      victim = s.pieces.find(p => p.id === s.enPassant!.pawnId);
    }
    const moved = { ...piece, square: move.to, type: move.promotion ?? piece.type };
    const mutualLoss = victim && piece.type !== "king" && marked(s, victim.id);
    const pieces = s.pieces.filter(p => p !== piece && p !== victim);
    if (!mutualLoss) pieces.push(moved);
    const recapture = mutualLoss ? worth[piece.type] : exposedMaterial({ pieces, effects: s.effects }, moved);
    let previousRisk = exposure.get(piece.id);
    if (previousRisk === undefined) {
      previousRisk = exposedMaterial(s, piece);
      exposure.set(piece.id, previousRisk);
    }
    const center = 7 - Math.abs(file(move.to) - 3.5) - Math.abs(rank(move.to) - 3.5);
    const score = (victim ? worth[victim.type] : 0) + (move.promotion ? worth[move.promotion] - worth.pawn : 0)
      + previousRisk - recapture + center * 3 + (piece.type === "pawn" ? 5 : 0);
    const value = { score, recapture };
    moveValues.set(key, value);
    return value;
  }
  // Actual ordinary destinations distinguish a useful blockade from a square
  // that happens to be adjacent to an enemy piece on a packed back rank.
  const enemyDestinations = new Map<string, number>();
  if (s.hands[s.side].some(card => card.type === "quarantine")) {
    const enemy = opposite(s.side);
    const enemyMoves = legalActions({ ...s, side: enemy, hands: { white: [], black: [] }, enPassant: null });
    for (const move of enemyMoves) {
      if (move.type === "move") enemyDestinations.set(move.to, move.promotion ? 100 : 8);
    }
  }
  const ranked = actions.map((action, index) => {
    if (index % 64 === 0) probe?.();
    const move = action.type === "move" ? action : action.move;
    const value = move && valueMove(move);
    let priority = value?.score ?? 0;
    if (action.type === "play") {
      const type = hand.get(action.cardId);
      priority -= 16;
      if (type === "quarantine" && action.target) {
        // Landing on the newly forbidden square prevents the immediate recapture.
        const cover = action.target === move?.to ? value?.recapture ?? 0 : 0;
        priority += cover || (enemyDestinations.get(action.target) ?? -80);
      }
      if (type === "cryo" || type === "duplicate" || type === "debt") {
        const target = s.pieces.find(p => p.id === action.targetId)!;
        if (type === "cryo") priority += frozen(s, target.id) ? 0 : freezeValue(s, target);
        else if (type === "debt") priority += exposedMaterial(s, target) * 0.4;
        else priority += worth[target.type];
      }
      if (type === "harpoon") {
        const target = s.pieces.find(p => p.id === action.secondId);
        if (target && target.side !== s.side) priority += worth[target.type] * 0.04;
      }
      if (type === "metamorphosis") priority += worth.knight - worth.pawn;
      if (type === "fate" && action.promotions) {
        for (const promotion of Object.values(action.promotions)) priority += worth[promotion] - worth.pawn;
      }
    }
    return { action, priority };
  }).sort((a, b) => b.priority - a.priority);

  // Dozens of equally ranked placements or swaps must not crowd out quiet escapes.
  const ordinary = ranked.filter(item => item.action.type === "move").slice(0, Math.ceil(beam / 2));
  const selected = new Set(ordinary);
  const representedCards = new Set<string>();
  for (const item of ranked) {
    if (item.action.type === "play" && !representedCards.has(item.action.cardId)) {
      selected.add(item);
      representedCards.add(item.action.cardId);
    }
  }
  const placements = new Map<string, number>();
  for (const item of ranked) {
    if (selected.size >= beam) break;
    if (selected.has(item)) continue;
    const a = item.action;
    if (a.type === "play" && a.move && a.target) {
      const key = `${a.cardId}:${a.move.pieceId}:${a.move.to}:${a.move.promotion ?? ""}`;
      const count = placements.get(key) ?? 0;
      if (count >= 2) continue;
      placements.set(key, count + 1);
    }
    selected.add(item);
  }
  return [...selected];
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
  const priorities = new WeakMap<Action, number>();
  const adapter: GameAdapter<GameState, Action, Side> = {
    id: "wildcard-belief",
    version: "wildcard-v1-belief-2",
    information: "perfect",
    player: (s) => s.side,
    legalActions: (s, probe) => {
      const actions = s === belief ? view.legalActions : legalActions(s);
      return rankCandidates(s, actions, beam, probe).map(({ action, priority }) => {
        priorities.set(action, priority);
        return action;
      });
    },
    outcomes: () => [{ chance: undefined, weight: 1 }],
    apply: (s, a) => applyCommand(s, a).state,
    terminal: (s) => s.outcome,
    evaluate,
    actionKey,
    orderActions: (_, actions) =>
      actions.map((action) => ({ action, priority: priorities.get(action)! })),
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
