import { DECK, deckForSize, PROMOTIONS, RULES_VERSION, RuleError } from "./types";
import type {
  Action,
  Card,
  CardAction,
  CardType,
  Command,
  Effect,
  GameEvent,
  GameState,
  Move,
  Piece,
  PieceInput,
  PlayerView,
  Side,
  Square,
  Transition,
} from "./types";
import {
  DIAG,
  KING,
  KNIGHT,
  ORTHO,
  direction,
  file,
  offset,
  opposite,
  rank,
  squareAt,
  validSquare,
} from "./geometry";
const sides: Side[] = ["white", "black"];
const fail = (code: string): never => {
  throw new RuleError(code);
};
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function createDeck(side: Side, random: () => number, composition: Readonly<Partial<Record<CardType, number>>> = DECK): Card[] {
  const cards = Object.entries(composition).flatMap(([type, n]) =>
    Array.from({ length: n }, (_, i) => ({
      id: `${side}-${type}-${i}`,
      type: type as CardType,
    })),
  );
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
export function createInitialState(seed: number = Date.now(), composition: Readonly<Partial<Record<CardType, number>>> = DECK): GameState {
  const pieces: Piece[] = [];
  const back = [
    "rook",
    "knight",
    "bishop",
    "queen",
    "king",
    "bishop",
    "knight",
    "rook",
  ] as const;
  for (const side of sides)
    for (let x = 0; x < 8; x++)
      for (const y of [side === "white" ? 0 : 7, side === "white" ? 1 : 6]) {
        const type = y === 0 || y === 7 ? back[x] : "pawn";
        pieces.push({
          id: `${side}-${squareAt(x, y)}`,
          side,
          type,
          square: squareAt(x, y)!,
          pawnDoubleStepEligible: type === "pawn",
          castleEligible: type === "king" || type === "rook",
        });
      }
  const random = seededRandom(seed),
    decks = {
      white: createDeck("white", random, composition),
      black: createDeck("black", random, composition),
    };
  const state: GameState = {
    rulesVersion: RULES_VERSION,
    pieces,
    side: "white",
    turnSerial: 0,
    hands: { white: decks.white.splice(0, 3), black: decks.black.splice(0, 3) },
    decks,
    discards: { white: [], black: [] },
    playedCards: [],
    effects: [],
    enPassant: null,
    quietPly: 0,
    repetition: {},
    outcome: null,
    drawOffer: null,
    lastMove: null,
  };
  state.repetition[positionKey(state)] = 1;
  return state;
}
export function createPosition(
  pieces: readonly PieceInput[],
  options: Partial<Omit<GameState, "pieces" | "rulesVersion">> = {},
): GameState {
  const state = createInitialState(1);
  state.pieces = pieces.map((p, i) => ({
    id: `fixture-${i}`,
    pawnDoubleStepEligible: false,
    castleEligible: false,
    ...p,
  }));
  Object.assign(state, options);
  state.repetition = {};
  state.repetition[positionKey(state)] = 1;
  return state;
}
export const pieceAt = (s: Pick<GameState, "pieces">, square: Square) =>
  s.pieces.find((p) => p.square === square);
export const frozen = (s: Pick<GameState, "effects">, id: string) =>
  s.effects.some((e) => e.kind === "freeze" && e.pieceIds.includes(id));
export const marked = (s: Pick<GameState, "effects">, id: string) =>
  s.effects.some((e) => e.kind === "debt" && e.pieceIds.includes(id));
export const forbidden = (
  s: Pick<GameState, "effects">,
  side: Side,
  square: Square,
) =>
  s.effects.some(
    (e) =>
      e.kind === "quarantine" && e.square === square && e.affected === side,
  );
export function attacks(
  s: Pick<GameState, "pieces" | "effects">,
  p: Piece,
  target: Square,
): boolean {
  if (p.square === target || (p.type !== "king" && frozen(s, p.id)))
    return false;
  const dx = file(target) - file(p.square),
    dy = rank(target) - rank(p.square);
  if (p.type === "pawn") return Math.abs(dx) === 1 && dy === direction(p.side);
  if (p.type === "knight") return Math.abs(dx) * Math.abs(dy) === 2;
  if (p.type === "king") return Math.max(Math.abs(dx), Math.abs(dy)) === 1;
  if (p.type === "rook" && dx !== 0 && dy !== 0) return false;
  if (p.type === "bishop" && Math.abs(dx) !== Math.abs(dy)) return false;
  if (
    p.type === "queen" &&
    dx !== 0 &&
    dy !== 0 &&
    Math.abs(dx) !== Math.abs(dy)
  )
    return false;
  const sx = Math.sign(dx),
    sy = Math.sign(dy);
  let q = offset(p.square, sx, sy);
  while (q && q !== target) {
    if (pieceAt(s, q)) return false;
    q = offset(q, sx, sy);
  }
  return q === target;
}
export const attacked = (
  s: Pick<GameState, "pieces" | "effects">,
  square: Square,
  by: Side,
) => s.pieces.some((p) => p.side === by && attacks(s, p, square));
export function inCheck(
  s: Pick<GameState, "pieces" | "effects">,
  side: Side,
): boolean {
  const king = s.pieces.find((p) => p.side === side && p.type === "king");
  return !king || attacked(s, king.square, opposite(side));
}
function copy(s: GameState): GameState {
  return {
    ...s,
    pieces: s.pieces.map((p) => ({ ...p })),
    hands: { white: [...s.hands.white], black: [...s.hands.black] },
    decks: { white: [...s.decks.white], black: [...s.decks.black] },
    discards: { white: [...s.discards.white], black: [...s.discards.black] },
    playedCards: [...(s.playedCards ?? [])],
    effects: s.effects.map((e) => ({ ...e, pieceIds: [...e.pieceIds] })),
    repetition: s.repetition,
  };
}
type Movement = "ordinary" | "reverse" | "jester_leap" | "phase";
function rays(p: Piece) {
  return p.type === "rook" ? ORTHO : p.type === "bishop" ? DIAG : p.type === "queen" ? KING : [];
}
function movesFor(s: GameState, p: Piece, mode: Movement = "ordinary"): Move[] {
  if (p.side !== s.side || frozen(s, p.id)) return [];
  const result: Move[] = [];
  const add = (to: Square | null) => {
    if (!to || forbidden(s, p.side, to)) return;
    const target = pieceAt(s, to);
    if (target?.side === p.side || target?.type === "king") return;
    if (p.type === "pawn" && (rank(to) === 0 || rank(to) === 7)) {
      if (rank(to) === (p.side === "white" ? 0 : 7)) return;
      for (const promotion of PROMOTIONS)
        result.push({ pieceId: p.id, to, promotion });
    } else result.push({ pieceId: p.id, to });
  };
  if (mode === "jester_leap") {
    if (p.type !== "king" && p.type !== "knight")
      for (const [dx, dy] of KNIGHT) {
        const to = offset(p.square, dx, dy);
        if (to && !pieceAt(s, to)) add(to);
      }
    return result;
  }
  if (mode === "phase") {
    for (const [dx, dy] of rays(p)) {
      let crossed = false;
      for (let to = offset(p.square, dx, dy); to; to = offset(to, dx, dy)) {
        const blocker = pieceAt(s, to);
        if (blocker) {
          if (crossed || blocker.type === "king") break;
          crossed = true;
        } else if (crossed) add(to);
      }
    }
    return result;
  }
  const reverse = mode === "reverse";
  if (p.type === "pawn") {
    const dy = direction(p.side) * (reverse ? -1 : 1),
      one = offset(p.square, 0, dy);
    if (one && !pieceAt(s, one)) {
      add(one);
      const two = offset(p.square, 0, dy * 2);
      if (
        !reverse &&
        p.pawnDoubleStepEligible &&
        rank(p.square) === (p.side === "white" ? 1 : 6) &&
        two &&
        !pieceAt(s, two)
      )
        add(two);
    }
    for (const dx of [-1, 1]) {
      const to = offset(p.square, dx, dy);
      if (!to) continue;
      const victim = pieceAt(s, to);
      if (victim && victim.side !== p.side) add(to);
      else if (
        !reverse &&
        s.enPassant?.availableTo === p.side &&
        s.enPassant.target === to
      ) {
        const ep = s.pieces.find((q) => q.id === s.enPassant!.pawnId);
        if (
          ep?.type === "pawn" &&
          ep.side !== p.side &&
          rank(ep.square) === rank(p.square) &&
          file(ep.square) === file(to)
        )
          add(to);
      }
    }
  } else if (p.type === "knight" || p.type === "king") {
    for (const [dx, dy] of p.type === "knight" ? KNIGHT : KING)
      add(offset(p.square, dx, dy));
    if (
      p.type === "king" &&
      p.castleEligible &&
      p.square === `e${p.side === "white" ? 1 : 8}` &&
      !inCheck(s, p.side)
    )
      for (const dir of [-1, 1]) {
        const home = p.side === "white" ? 0 : 7,
          rook = pieceAt(s, squareAt(dir === 1 ? 7 : 0, home)!);
        if (
          !rook ||
          rook.type !== "rook" ||
          rook.side !== p.side ||
          !rook.castleEligible ||
          frozen(s, rook.id)
        )
          continue;
        const between = dir === 1 ? [5, 6] : [1, 2, 3];
        if (between.some((x) => pieceAt(s, squareAt(x, home)!))) continue;
        const mid = squareAt(4 + dir, home)!,
          end = squareAt(4 + 2 * dir, home)!;
        if (forbidden(s, p.side, mid) || forbidden(s, p.side, end)) continue;
        const transit = {
          ...s,
          pieces: s.pieces.map((q) =>
            q.id === p.id ? { ...q, square: mid } : q,
          ),
        };
        if (!attacked(transit, mid, opposite(p.side))) add(end);
      }
  } else
    for (const [dx, dy] of p.type === "rook"
      ? ORTHO
      : p.type === "bishop"
        ? DIAG
        : KING) {
      let to = offset(p.square, dx, dy);
      while (to) {
        const target = pieceAt(s, to);
        add(to);
        if (target) break;
        to = offset(to, dx, dy);
      }
    }
  return result;
}
function sameMove(a: Move, b: Move) {
  return (
    a.pieceId === b.pieceId && a.to === b.to && a.promotion === b.promotion
  );
}
function relocate(s: GameState, p: Piece, to: Square, events: GameEvent[]) {
  if (forbidden(s, p.side, to)) fail("quarantine");
  if (p.type === "pawn" && rank(to) === (p.side === "white" ? 0 : 7))
    fail("pawnEdge");
  events.push({
    type: "move",
    side: p.side,
    pieceId: p.id,
    pieceType: p.type,
    from: p.square,
    to,
  });
  p.square = to;
  p.pawnDoubleStepEligible = false;
  p.castleEligible = false;
}
function executeMove(
  s: GameState,
  m: Move,
  events: GameEvent[],
  mode: Movement = "ordinary",
) {
  const p = s.pieces.find((q) => q.id === m.pieceId);
  if (
    !p ||
    !movesFor(s, p, mode).some((candidate) => sameMove(candidate, m))
  )
    fail("illegalMovement");
  const moving = p!,
    from = moving.square;
  let victim = pieceAt(s, m.to);
  if (
    moving.type === "pawn" &&
    mode === "ordinary" &&
    !victim &&
    file(from) !== file(m.to) &&
    s.enPassant?.target === m.to
  )
    victim = s.pieces.find((q) => q.id === s.enPassant!.pawnId);
  const double =
    mode === "ordinary" && moving.type === "pawn" && Math.abs(rank(m.to) - rank(from)) === 2;
  if (victim) {
    if (victim.type === "king") fail("kingCapture");
    s.pieces = s.pieces.filter((q) => q.id !== victim!.id);
    events.push({
      type: "capture",
      side: victim.side,
      pieceId: victim.id,
      pieceType: victim.type,
      to: victim.square,
    });
  }
  const castle =
    moving.type === "king" && Math.abs(file(m.to) - file(from)) === 2;
  if (castle) {
    const rook = pieceAt(
      s,
      squareAt(file(m.to) > file(from) ? 7 : 0, rank(from))!,
    )!;
    relocate(
      s,
      rook,
      squareAt(file(m.to) > file(from) ? 5 : 3, rank(from))!,
      events,
    );
  }
  relocate(s, moving, m.to, events);
  if (victim && marked(s, victim.id) && moving.type !== "king") {
    s.pieces = s.pieces.filter((q) => q.id !== moving.id);
    events.push({
      type: "capture",
      side: moving.side,
      pieceId: moving.id,
      pieceType: moving.type,
      to: m.to,
    });
  }
  s.enPassant =
    double && s.pieces.includes(moving)
      ? {
          pawnId: moving.id,
          target: offset(from, 0, direction(moving.side))!,
          availableTo: opposite(moving.side),
        }
      : null;
  if (
    s.pieces.includes(moving) &&
    moving.type === "pawn" &&
    rank(m.to) === (moving.side === "white" ? 7 : 0)
  ) {
    if (!m.promotion || !PROMOTIONS.includes(m.promotion))
      fail("promotionRequired");
    moving.type = m.promotion!;
    events.push({
      type: "promotion",
      side: moving.side,
      pieceId: moving.id,
      pieceType: moving.type,
      to: m.to,
    });
  }
}
function cardOf(s: GameState, a: CardAction) {
  const card = s.hands[s.side].find((c) => c.id === a.cardId);
  if (!card) fail("invalidCard");
  return card!;
}
function* harpoonTargets(s: GameState, source: Piece) {
  if (source.side !== s.side || frozen(s, source.id)) return;
  for (const [dx, dy] of rays(source)) {
    const dest = offset(source.square, dx, dy);
    if (!dest || pieceAt(s, dest)) continue;
    for (let square = offset(dest, dx, dy); square; square = offset(square, dx, dy)) {
      const victim = pieceAt(s, square);
      if (!victim) continue;
      if (victim.type !== "king") yield { victim, dest };
      break;
    }
  }
}
function applyRaw(
  original: GameState,
  action: Action,
  validate = true,
): Transition {
  const s = copy(original),
    events: GameEvent[] = [],
    actor = s.side,
    next = s.turnSerial + 1;
  let used: Card | undefined;
  if (action.type === "move") executeMove(s, action, events);
  else if (action.type === "play") {
    used = cardOf(s, action);
    const type = used.type,
      common = type === "quarantine" || type === "reverse" || type === "mirror" || type === "phase" || type === "jester_leap";
    if (common !== !!action.move) fail("cardCost");
    const effect = (
      kind: Effect["kind"],
      ids: string[],
      expires: number,
      extra: Partial<Effect> = {},
    ) =>
      s.effects.push({ id: used!.id, kind, pieceIds: ids, expires, ...extra });
    if (type === "quarantine") {
      if (
        !action.target ||
        !validSquare(action.target) ||
        pieceAt(s, action.target)
      )
        fail("invalidTarget");
      effect("quarantine", [], next + 3, {
        square: action.target,
        affected: opposite(actor),
      });
      executeMove(s, action.move!, events);
    } else if (type === "reverse") {
      const p = s.pieces.find((q) => q.id === action.targetId);
      if (
        !p ||
        p.side !== actor ||
        p.type !== "pawn" ||
        action.move!.pieceId !== p.id
      )
        fail("invalidTarget");
      executeMove(s, action.move!, events, "reverse");
    } else if (type === "phase" || type === "jester_leap") {
      executeMove(s, action.move!, events, type);
    } else if (type === "mirror") {
      const previous = original.lastMove, mover = s.pieces.find(p => p.id === action.move?.pieceId);
      if (!previous || previous.side === actor || !mover || mover.side !== actor || mover.type !== previous.type ||
          action.move?.to !== offset(mover.square, file(previous.from) - file(previous.to), rank(previous.from) - rank(previous.to))) fail("invalidTarget");
      executeMove(s, action.move!, events);
    } else {
      s.enPassant = null;
      if (type === "cryo" || type === "debt") {
        const p = s.pieces.find((q) => q.id === action.targetId);
        if (
          !p ||
          p.type === "king" ||
          p.side !== (type === "cryo" ? opposite(actor) : actor)
        )
          fail("invalidTarget");
        effect(
          type === "cryo" ? "freeze" : "debt",
          [p!.id],
          next + (type === "cryo" ? 3 : 2),
        );
      } else if (type === "front") {
        if (
          !["file", "rank"].includes(action.axis!) ||
          !Number.isInteger(action.line) ||
          action.line! < 0 ||
          action.line! > 7
        )
          fail("invalidTarget");
        const targets = s.pieces.filter(
          (p) =>
            p.type !== "king" &&
            (action.axis === "file" ? file(p.square) : rank(p.square)) ===
              action.line,
        );
        if (!targets.length) fail("invalidTarget");
        effect(
          "freeze",
          targets.map((p) => p.id),
          next + 2,
        );
      } else if (type === "tectonic") {
        if (
          !Number.isInteger(action.line) ||
          action.line! < 0 ||
          action.line! > 7 ||
          ![1, -1].includes(action.direction!)
        )
          fail("invalidTarget");
        const targets = s.pieces.filter((p) => rank(p.square) === action.line);
        if (!targets.length) fail("invalidTarget");
        const destinations = targets.map((p) =>
          offset(p.square, action.direction!, 0),
        );
        if (destinations.some((x) => !x)) fail("boardEdge");
        targets.forEach((p, i) => relocate(s, p, destinations[i]!, events));
      } else if (type === "harpoon") {
        const source = s.pieces.find(p => p.id === action.targetId);
        const pull = source && [...harpoonTargets(s, source)].find(({ victim, dest }) =>
          victim.id === action.secondId && dest === action.target);
        if (!pull) fail("invalidTarget");
        relocate(s, pull!.victim, pull!.dest, events);
      } else if (type === "royal_swap") {
        const king = s.pieces.find(p => p.type === "king" && p.side === actor)!;
        const ally = s.pieces.find(p => p.id === action.targetId);
        if (!ally || ally.side !== actor || ally.type === "king" || ally.type === "pawn" || frozen(s, ally.id))
          fail("invalidTarget");
        const home = king.square;
        relocate(s, king, ally!.square, events);
        relocate(s, ally!, home, events);
      } else if (type === "fate") {
        const first = s.pieces.find((p) => p.id === action.targetId),
          second = s.pieces.find((p) => p.id === action.secondId);
        if (
          !first ||
          !second ||
          first === second ||
          first.type === "king" ||
          second.type === "king"
        )
          fail("invalidTarget");
        const from = first!.square;
        relocate(s, first!, second!.square, events);
        relocate(s, second!, from, events);
      } else if (type === "duplicate") {
        const source = s.pieces.find(p => p.id === action.targetId);
        if (!source || source.side !== actor || !["pawn", "knight", "bishop"].includes(source.type) ||
            !action.target || !validSquare(action.target) || pieceAt(s, action.target) ||
            Math.max(Math.abs(file(source.square) - file(action.target)), Math.abs(rank(source.square) - rank(action.target))) !== 1 ||
            (source.type === "pawn" && [0, 7].includes(rank(action.target))) || s.pieces.length >= 38) fail("invalidTarget");
        if (forbidden(s, actor, action.target!)) fail("quarantine");
        s.pieces.push({ ...source!, id: `${used.id}-copy`, square: action.target!, castleEligible: false, pawnDoubleStepEligible: false });
      } else if (type === "metamorphosis") {
        const source = s.pieces.find(p => p.id === action.targetId);
        if (!source || source.side !== actor || source.type !== "pawn") fail("invalidTarget");
        source!.type = "knight";
        source!.pawnDoubleStepEligible = false;
      }
    }
    events.unshift({ type: "card", side: actor, cardType: type });
  } else fail("invalidCommand");
  for (const p of s.pieces)
    if (p.type === "pawn" && (rank(p.square) === 0 || rank(p.square) === 7)) {
      if (rank(p.square) === (p.side === "white" ? 0 : 7)) fail("pawnEdge");
      const promotion =
        p.side === actor && action.type === "play"
          ? action.promotions?.[p.id]
          : "queen";
      if (!promotion || !PROMOTIONS.includes(promotion))
        fail("promotionRequired");
      p.type = promotion!;
      p.castleEligible = false;
      p.pawnDoubleStepEligible = false;
      events.push({
        type: "promotion",
        side: p.side,
        pieceId: p.id,
        pieceType: p.type,
        to: p.square,
      });
    }
  s.turnSerial = next;
  const beforeFrozen = s.pieces.filter((p) => frozen(s, p.id)).map((p) => p.id);
  s.effects = s.effects
    .filter((e) => e.expires > next)
    .map((e) => ({
      ...e,
      pieceIds: e.pieceIds.filter((id) => s.pieces.some((p) => p.id === id)),
    }))
    .filter((e) => e.kind === "quarantine" || e.pieceIds.length);
  for (const id of beforeFrozen)
    if (!frozen(s, id)) events.push({ type: "thaw", pieceId: id });
  if (validate && inCheck(s, actor)) fail("kingSafety");
  if (used) {
    s.hands[actor] = s.hands[actor].filter((c) => c.id !== used!.id);
    s.discards[actor].push(used);
    s.playedCards = [...(s.playedCards ?? []), used.id];
  }
  s.quietPly = events.some(
    (e) =>
      e.type === "capture" || (e.type === "move" && e.pieceType === "pawn"),
  )
    ? 0
    : s.quietPly + 1;
  s.side = opposite(actor);
  s.lastMove = action.type === "move" ? {
    side: actor, type: original.pieces.find(p => p.id === action.pieceId)!.type,
    from: original.pieces.find(p => p.id === action.pieceId)!.square, to: action.to,
  } : null;
  s.drawOffer = original.drawOffer === actor ? actor : null;
  return { state: s, events };
}
function promotionsFor(s: GameState, a: CardAction): CardAction[] {
  if (cardOf(s, a).type !== "fate") return [a];
  const p = s.pieces.find((p) => p.id === a.targetId),
    q = s.pieces.find((p) => p.id === a.secondId);
  if (!p || !q) return [a];
  const destinations = [
    { p, to: q.square }, { p: q, to: p.square },
  ];
  const candidates = destinations.filter(
    (x) =>
      x.p.side === s.side &&
      x.p.type === "pawn" &&
      rank(x.to) === (s.side === "white" ? 7 : 0),
  );
  let result = [a];
  for (const { p } of candidates)
    result = result.flatMap((action) =>
      PROMOTIONS.map((promotion) => ({
        ...action,
        promotions: { ...action.promotions, [p.id]: promotion },
      })),
    );
  return result;
}
export function legalActions(s: GameState, firstOnly = false): Action[] {
  if (s.outcome) return [];
  const result: Action[] = [];
  const accept = (a: Action) => {
    try {
      applyRaw(s, a);
      result.push(a);
      return true;
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      return false;
    }
  };
  const ordinary = s.pieces
    .filter((p) => p.side === s.side)
    .flatMap((p) => movesFor(s, p));
  for (const m of ordinary)
    if (accept({ type: "move", ...m }) && firstOnly) return result;
  const seen = new Set<CardType>();
  for (const card of s.hands[s.side]) {
    if (seen.has(card.type)) continue;
    seen.add(card.type);
    const a: CardAction = { type: "play", cardId: card.id };
    if (card.type === "quarantine") {
      // The new prohibition changes no geometric attacks and applies only to the enemy.
      const safeMoves = result.filter(
        (x): x is Extract<Action, { type: "move" }> => x.type === "move",
      );
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const target = squareAt(x, y)!;
          if (pieceAt(s, target)) continue;
          for (const m of safeMoves) {
            result.push({
              ...a,
              target,
              move: {
                pieceId: m.pieceId,
                to: m.to,
                ...(m.promotion ? { promotion: m.promotion } : {}),
              },
            });
            if (firstOnly) return result;
          }
        }
    } else if (card.type === "reverse") {
      for (const p of s.pieces.filter(
        (p) => p.side === s.side && p.type === "pawn",
      ))
        for (const move of movesFor(s, p, "reverse"))
          if (accept({ ...a, targetId: p.id, move }) && firstOnly)
            return result;
    } else if (card.type === "phase" || card.type === "jester_leap") {
      for (const p of s.pieces)
        for (const move of movesFor(s, p, card.type))
          if (accept({ ...a, move }) && firstOnly) return result;
    } else if (card.type === "royal_swap") {
      for (const ally of s.pieces.filter(p => p.side === s.side && p.type !== "pawn" && p.type !== "king"))
        if (accept({ ...a, targetId: ally.id }) && firstOnly) return result;
    } else if (card.type === "harpoon") {
      for (const source of s.pieces)
        for (const { victim, dest } of harpoonTargets(s, source))
          if (accept({ ...a, targetId: source.id, secondId: victim.id, target: dest }) && firstOnly) return result;
    } else if (card.type === "mirror") {
      const previous = s.lastMove;
      if (previous && previous.side !== s.side)
        for (const p of s.pieces.filter(p => p.side === s.side && p.type === previous.type)) {
          const to = offset(p.square, file(previous.from) - file(previous.to), rank(previous.from) - rank(previous.to));
          if (!to) continue;
          for (const move of movesFor(s, p).filter(m => m.to === to))
            if (accept({ ...a, move }) && firstOnly) return result;
        }
    } else if (card.type === "cryo" || card.type === "debt" || card.type === "metamorphosis") {
      for (const p of s.pieces.filter(
        (p) =>
          (card.type === "metamorphosis" ? p.type === "pawn" : p.type !== "king") &&
          p.side === (card.type === "cryo" ? opposite(s.side) : s.side),
      ))
        if (accept({ ...a, targetId: p.id }) && firstOnly) return result;
    } else if (card.type === "duplicate") {
      for (const p of s.pieces.filter(p => p.side === s.side && ["pawn", "knight", "bishop"].includes(p.type)))
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const target = offset(p.square, dx, dy);
          if (target && accept({ ...a, targetId: p.id, target }) && firstOnly) return result;
        }
    } else if (card.type === "front") {
      for (const axis of ["rank", "file"] as const)
        for (let line = 0; line < 8; line++)
          if (accept({ ...a, axis, line }) && firstOnly) return result;
    } else if (card.type === "tectonic") {
      for (let line = 0; line < 8; line++)
        for (const direction of [-1, 1] as const)
          if (accept({ ...a, line, direction }) && firstOnly) return result;
    } else {
      const pieces = s.pieces.filter((p) => p.type !== "king");
      for (let i = 0; i < pieces.length; i++)
        for (let j = i + 1; j < pieces.length; j++)
          for (const candidate of promotionsFor(s, {
            ...a,
            targetId: pieces[i].id,
            secondId: pieces[j].id,
          }))
            if (accept(candidate) && firstOnly) return result;
    }
  }
  return result;
}
export function positionKey(s: GameState): string {
  const expandedDeck = s.hands.white.length + s.decks.white.length + s.discards.white.length > 25;
  const status = (p: Piece) =>
    s.effects
      .filter((e) => e.pieceIds.includes(p.id))
      .map((e) => `${e.kind}:${e.expires - s.turnSerial}`)
      .sort();
  const pieces = s.pieces
    .map((p) => [
      p.square,
      p.side,
      p.type,
      +p.castleEligible,
      +p.pawnDoubleStepEligible,
      status(p),
    ])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  let ep: Square | null = null;
  if (s.enPassant)
    for (const p of s.pieces.filter(
      (p) => p.side === s.side && p.type === "pawn",
    )) {
      const m = movesFor(s, p).find(
        (m) => m.to === s.enPassant!.target && file(p.square) !== file(m.to),
      );
      if (m)
        try {
          applyRaw(s, { type: "move", ...m });
          ep = s.enPassant.target;
          break;
        } catch {
          /* Only legal en passant changes identity. */
        }
    }
  return JSON.stringify([
    s.side,
    pieces,
    ep,
    ...(expandedDeck ? [s.lastMove ? [s.lastMove.side, s.lastMove.type, s.lastMove.from, s.lastMove.to] : null] : []),
    s.effects
      .filter((e) => e.kind === "quarantine")
      .map((e) => [e.square, e.affected, e.expires - s.turnSerial])
      .sort(),
    sides.map((side) => [
      s.hands[side].map((c) => c.type).sort(),
      s.decks[side].map((c) => c.type),
      s.discards[side].map((c) => c.type).sort(),
    ]),
    s.decks.white.length || s.decks.black.length ? s.turnSerial % 6 : null,
  ]);
}
function draw(s: GameState, events: GameEvent[]) {
  for (const side of sides) {
    const card = s.decks[side].shift();
    if (!card) continue;
    if (s.hands[side].length < 5) {
      s.hands[side].push(card);
      events.push({ type: "draw", side });
    } else {
      s.discards[side].push(card);
      events.push({ type: "overflow", side, cardType: card.type });
    }
  }
}
export function applyCommand(
  original: GameState,
  command: Command,
  actor: Side = original.side,
): Transition {
  if (original.outcome) fail("finished");
  if (!command || typeof command !== "object") fail("invalidCommand");
  if (command.type === "resign")
    return {
      state: {
        ...original,
        outcome: { winner: opposite(actor), reason: "resignation" },
        drawOffer: null,
      },
      events: [
        {
          type: "outcome",
          outcome: { winner: opposite(actor), reason: "resignation" },
        },
      ],
    };
  if (command.type === "offerDraw")
    return { state: { ...original, drawOffer: actor }, events: [] };
  if (command.type === "acceptDraw") {
    if (original.drawOffer !== opposite(actor)) fail("noDrawOffer");
    const outcome = { winner: null, reason: "agreement" } as const;
    return {
      state: { ...original, outcome, drawOffer: null },
      events: [{ type: "outcome", outcome }],
    };
  }
  if (actor !== original.side) fail("wrongSide");
  if (command.type === "claimDraw") {
    if (
      command.reason === "fiftyMoves"
        ? original.quietPly < 100
        : command.reason !== "repetition" ||
          (original.repetition[positionKey(original)] ?? 0) < 3
    )
      fail("noDraw");
    const outcome = { winner: null, reason: command.reason } as const;
    return {
      state: { ...original, outcome, drawOffer: null },
      events: [{ type: "outcome", outcome }],
    };
  }
  const { state: s, events } = applyRaw(original, command);
  // Keep the board only. The previous hand or draw order must never enter a player view.
  const played = command.type === "play" ? cardOf(original, command) : undefined;
  const affected = new Set<Square>();
  if (command.type === "play") {
    for (const id of [command.targetId, command.secondId]) {
      const piece = original.pieces.find(p => p.id === id);
      if (piece) affected.add(piece.square);
    }
    if (command.target) affected.add(command.target);
    const effect = s.effects.find(e => e.id === played?.id);
    for (const id of effect?.pieceIds ?? []) {
      const piece = s.pieces.find(p => p.id === id);
      if (piece) affected.add(piece.square);
    }
  }
  for (const event of events) {
    if (event.from) affected.add(event.from);
    if (event.to) affected.add(event.to);
  }
  s.lastTurn = {
    pieces: original.pieces,
    effects: original.effects,
    squares: [...affected],
    ...(played && { cardType: played.type }),
  };
  if (s.turnSerial % 6 === 0) draw(s, events);
  const key = positionKey(s);
  s.repetition = {
    ...original.repetition,
    [key]: (original.repetition[key] ?? 0) + 1,
  };
  if (!legalActions(s, true).length) {
    const check = inCheck(s, s.side);
    const thawCheck = !check && inCheck({
      ...s,
      effects: s.effects.filter((effect) => effect.expires > s.turnSerial + 1),
    }, s.side);
    s.outcome = {
      winner: check || thawCheck ? opposite(s.side) : null,
      reason: check ? "checkmate" : thawCheck ? "thawMate" : "stalemate",
    };
  }
  else if (s.pieces.every((p) => p.type === "king"))
    s.outcome = { winner: null, reason: "bareKings" };
  else if (s.repetition[key] >= 5)
    s.outcome = { winner: null, reason: "repetition" };
  else if (s.quietPly >= 150)
    s.outcome = { winner: null, reason: "seventyFiveMoves" };
  if (s.outcome) events.push({ type: "outcome", outcome: s.outcome });
  return { state: s, events };
}
export const actionKey = (a: Action) => JSON.stringify(a);
export function projectState(s: GameState, viewer: Side | null): PlayerView {
  return {
    rulesVersion: s.rulesVersion,
    pieces: s.pieces.map((p) => ({ ...p })),
    side: s.side,
    turnSerial: s.turnSerial,
    effects: s.effects.map((e) => ({ ...e, pieceIds: [...e.pieceIds] })),
    enPassant: s.enPassant ? { ...s.enPassant } : null,
    quietPly: s.quietPly,
    outcome: s.outcome ? { ...s.outcome } : null,
    drawOffer: s.drawOffer,
    lastMove: s.lastMove ?? null,
    ...(s.lastTurn && { lastTurn: {
      ...s.lastTurn,
      pieces: s.lastTurn.pieces.map(p => ({ ...p })),
      effects: s.lastTurn.effects.map(e => ({ ...e, pieceIds: [...e.pieceIds] })),
      squares: [...s.lastTurn.squares],
    } }),
    viewer,
    hand: viewer ? s.hands[viewer].map((c) => ({ ...c })) : [],
    handCounts: { white: s.hands.white.length, black: s.hands.black.length },
    deckCounts: { white: s.decks.white.length, black: s.decks.black.length },
    discards: {
      white: s.discards.white.map((c) => ({ ...c })),
      black: s.discards.black.map((c) => ({ ...c })),
    },
    playedCards: [...(s.playedCards ?? [])],
    canClaimDraw:
      viewer === s.side
        ? [
            ...(s.quietPly >= 100 ? ["fiftyMoves" as const] : []),
            ...((s.repetition[positionKey(s)] ?? 0) >= 3
              ? ["repetition" as const]
              : []),
          ]
        : [],
    legalActions: viewer === s.side ? legalActions(s) : [],
  };
}
export function validateState(value: unknown): value is GameState {
  const object = (v: unknown, keys: string[]) =>
    !!v &&
    typeof v === "object" &&
    !Array.isArray(v) &&
    Object.keys(v).every((k) => keys.includes(k));
  const bounded = (v: unknown, max: number) =>
    typeof v === "string" && v.length > 0 && v.length <= max;
  try {
    if (
      !object(value, [
        "rulesVersion",
        "pieces",
        "side",
        "turnSerial",
        "hands",
        "decks",
        "discards",
        "effects",
        "enPassant",
        "quietPly",
        "repetition",
        "outcome",
        "drawOffer",
        "lastMove",
        "lastTurn",
        "playedCards",
      ])
    )
      return false;
    const s = value as GameState;
    if (
      s.rulesVersion !== RULES_VERSION ||
      !sides.includes(s.side) ||
      !Number.isSafeInteger(s.turnSerial) ||
      s.turnSerial < 0 ||
      s.turnSerial > 10000 ||
      !Number.isSafeInteger(s.quietPly) ||
      s.quietPly < 0 ||
      s.quietPly > 150 ||
      !Array.isArray(s.pieces) ||
      s.pieces.length > 38 ||
      !Array.isArray(s.effects) ||
      s.effects.length > 10 ||
      !s.repetition ||
      typeof s.repetition !== "object" ||
      Array.isArray(s.repetition) ||
      Object.keys(s.repetition).length > 10001
    )
      return false;
    if (s.lastTurn !== undefined) {
      const last = s.lastTurn;
      if (s.turnSerial === 0 || !object(last, ["pieces", "effects", "squares", "cardType"]) ||
          !Array.isArray(last.squares) || !last.squares.length || last.squares.length > 64 ||
          !last.squares.every(validSquare) || new Set(last.squares).size !== last.squares.length ||
          (last.cardType !== undefined && !Object.hasOwn(DECK, last.cardType))) return false;
      // Apply the same board constraints to the previous position. No nesting is allowed.
      if (!validateState({ ...s, lastTurn: undefined, pieces: last.pieces, effects: last.effects,
        side: opposite(s.side), turnSerial: s.turnSerial - 1, enPassant: null })) return false;
    }
    if (s.drawOffer !== null && !sides.includes(s.drawOffer)) return false;
    if (s.lastMove !== undefined && s.lastMove !== null &&
        (!object(s.lastMove, ["side", "type", "from", "to"]) ||
         !sides.includes(s.lastMove.side) ||
         !["pawn", "knight", "bishop", "rook", "queen", "king"].includes(s.lastMove.type) ||
         !validSquare(s.lastMove.from) || !validSquare(s.lastMove.to))) return false;
    if (
      s.outcome !== null &&
      (!object(s.outcome, ["winner", "reason"]) ||
        (s.outcome.winner !== null && !sides.includes(s.outcome.winner)) ||
        ![
          "checkmate",
          "thawMate",
          "stalemate",
          "bareKings",
          "repetition",
          "fiftyMoves",
          "seventyFiveMoves",
          "resignation",
          "agreement",
        ].includes(s.outcome.reason))
    )
      return false;
    const ids = new Set<string>(),
      squares = new Set<string>();
    for (const p of s.pieces) {
      if (
        !object(p, [
          "id",
          "side",
          "type",
          "square",
          "pawnDoubleStepEligible",
          "castleEligible",
        ]) ||
        !bounded(p.id, 80) ||
        ids.has(p.id) ||
        !validSquare(p.square) ||
        squares.has(p.square) ||
        !sides.includes(p.side) ||
        !["pawn", "knight", "bishop", "rook", "queen", "king"].includes(
          p.type,
        ) ||
        typeof p.castleEligible !== "boolean" ||
        typeof p.pawnDoubleStepEligible !== "boolean" ||
        (p.type === "pawn" && [0, 7].includes(rank(p.square)))
      )
        return false;
      if (
        p.pawnDoubleStepEligible &&
        (p.type !== "pawn" || rank(p.square) !== (p.side === "white" ? 1 : 6))
      )
        return false;
      if (
        p.castleEligible &&
        ((p.type !== "king" && p.type !== "rook") ||
          rank(p.square) !== (p.side === "white" ? 0 : 7) ||
          (p.type === "king" && file(p.square) !== 4) ||
          (p.type === "rook" && ![0, 7].includes(file(p.square))))
      )
        return false;
      ids.add(p.id);
      squares.add(p.square);
    }
    for (const zone of [s.hands, s.decks, s.discards])
      if (!object(zone, ["white", "black"])) return false;
    const allCardIds = new Set<string>();
    for (const side of sides) {
      if (
        s.pieces.filter((p) => p.type === "king" && p.side === side).length !==
          1 ||
        !Array.isArray(s.hands[side]) ||
        !Array.isArray(s.decks[side]) ||
        !Array.isArray(s.discards[side]) ||
        s.hands[side].length > 5
      )
        return false;
      const cards = [...s.hands[side], ...s.decks[side], ...s.discards[side]];
      const deck = deckForSize(cards.length);
      if (cards.length !== Object.values(deck).reduce((sum, count) => sum + count, 0) || new Set(cards.map((c) => c.id)).size !== cards.length)
        return false;
      for (const [type, count] of Object.entries(deck))
        if (cards.filter((c) => c.type === type).length !== count) return false;
      for (const c of cards) {
        if (
          !object(c, ["id", "type"]) ||
          !bounded(c.id, 80) ||
          !c.id.startsWith(side + "-") ||
          !(c.type in DECK) ||
          allCardIds.has(c.id)
        )
          return false;
        allCardIds.add(c.id);
      }
    }
    if (s.playedCards !== undefined) {
      const discardedIds = new Set([...s.discards.white, ...s.discards.black].map(card => card.id));
      if (!Array.isArray(s.playedCards) || s.playedCards.length > discardedIds.size ||
          new Set(s.playedCards).size !== s.playedCards.length ||
          s.playedCards.some(id => typeof id !== "string" || !discardedIds.has(id))) return false;
    }
    const effectIds = new Set<string>();
    for (const e of s.effects) {
      if (
        !object(e, [
          "id",
          "kind",
          "pieceIds",
          "square",
          "affected",
          "expires",
        ]) ||
        !bounded(e.id, 80) ||
        effectIds.has(e.id) ||
        !allCardIds.has(e.id) ||
        !["freeze", "debt", "quarantine"].includes(e.kind) ||
        !Array.isArray(e.pieceIds) ||
        e.pieceIds.length > 38 ||
        new Set(e.pieceIds).size !== e.pieceIds.length ||
        e.pieceIds.some(
          (id) =>
            !ids.has(id) || s.pieces.find((p) => p.id === id)?.type === "king",
        ) ||
        !Number.isSafeInteger(e.expires) ||
        e.expires <= s.turnSerial ||
        e.expires > s.turnSerial + 3
      )
        return false;
      if (
        e.kind === "quarantine"
          ? !validSquare(e.square) ||
            !sides.includes(e.affected!) ||
            e.pieceIds.length !== 0
          : !e.pieceIds.length ||
            e.square !== undefined ||
            e.affected !== undefined
      )
        return false;
      effectIds.add(e.id);
    }
    const kings = s.pieces.filter((p) => p.type === "king");
    if (
      Math.max(
        Math.abs(file(kings[0].square) - file(kings[1].square)),
        Math.abs(rank(kings[0].square) - rank(kings[1].square)),
      ) <= 1
    )
      return false;
    if (s.enPassant) {
      const ep = s.enPassant,
        p = s.pieces.find((p) => p.id === ep.pawnId);
      if (
        !object(ep, ["pawnId", "target", "availableTo"]) ||
        !validSquare(ep.target) ||
        ep.availableTo !== s.side ||
        !p ||
        p.type !== "pawn" ||
        p.side !== opposite(ep.availableTo) ||
        rank(p.square) !== (p.side === "white" ? 3 : 4) ||
        ep.target !== offset(p.square, 0, -direction(p.side)) ||
        pieceAt(s, ep.target)
      )
        return false;
    }
    return Object.entries(s.repetition).every(
      ([key, n]) =>
        bounded(key, 24000) && Number.isSafeInteger(n) && n >= 1 && n <= 5,
    );
  } catch {
    return false;
  }
}
