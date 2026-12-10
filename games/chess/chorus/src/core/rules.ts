import type {
  Action,
  EpOffer,
  Movement,
  Piece,
  PieceType,
  PlayAction,
  Promotion,
  Side,
  State,
} from "./types";
export const RULES_VERSION = "chorus-v1" as const;
export const other = (side: Side): Side =>
  side === "white" ? "black" : "white";
export const file = (square: number) => square % 8;
export const rank = (square: number) => Math.floor(square / 8);
export const squareName = (square: number) =>
  "abcdefgh"[file(square)] + (rank(square) + 1);
export const parseSquare = (square: string) =>
  /^[a-h][1-8]$/.test(square)
    ? "abcdefgh".indexOf(square[0]) + 8 * (Number(square[1]) - 1)
    : -1;
const inside = (x: number, y: number) => x >= 0 && x < 8 && y >= 0 && y < 8;
const squareValid = (s: unknown): s is number =>
  Number.isInteger(s) && Number(s) >= 0 && Number(s) < 64;
const promoTypes: Promotion[] = ["Q", "R", "B", "N"];
const pieceTypes: PieceType[] = ["P", "N", "B", "R", "Q", "K"];
export function createInitialState(): State {
  const pieces: Piece[] = [];
  for (const side of ["white", "black"] as Side[]) {
    const y = side === "white" ? 0 : 7,
      py = side === "white" ? 1 : 6;
    for (let x = 0; x < 8; x++) {
      const type: PieceType = (
        ["R", "N", "B", "Q", "K", "B", "N", "R"] as PieceType[]
      )[x];
      pieces.push({
        id: side[0] + type + x,
        side,
        type,
        square: y * 8 + x,
        origin: y * 8 + x,
        moved: false,
      });
      pieces.push({
        id: side[0] + "P" + x,
        side,
        type: "P",
        square: py * 8 + x,
        origin: py * 8 + x,
        moved: false,
      });
    }
  }
  const state: State = {
    gameId: "chorus",
    rulesVersion: RULES_VERSION,
    turn: "white",
    ply: 0,
    pieces,
    epOffers: [],
    quietPly: 0,
    repetition: {},
    result: null,
    drawOffer: null,
    history: [],
  };
  state.repetition[positionKey(state)] = 1;
  return state;
}
export function pieceAt(state: State, square: number): Piece | undefined {
  return state.pieces.find((p) => p.square === square);
}
function clearRay(state: State, from: number, to: number): boolean {
  const dx = Math.sign(file(to) - file(from)),
    dy = Math.sign(rank(to) - rank(from));
  let x = file(from) + dx,
    y = rank(from) + dy;
  while (x !== file(to) || y !== rank(to)) {
    if (pieceAt(state, y * 8 + x)) return false;
    x += dx;
    y += dy;
  }
  return true;
}
function geometry(type: PieceType, dx: number, dy: number): boolean {
  if (dx === 0 && dy === 0) return false;
  const x = Math.abs(dx),
    y = Math.abs(dy);
  if (x > 7 || y > 7) return false;
  switch (type) {
    case "N":
      return x * y === 2;
    case "K":
      return Math.max(x, y) === 1;
    case "R":
      return x === 0 || y === 0;
    case "B":
      return x === y;
    case "Q":
      return x === 0 || y === 0 || x === y;
    default:
      return false;
  }
}
export function attacks(state: State, piece: Piece, to: number): boolean {
  const dx = file(to) - file(piece.square),
    dy = rank(to) - rank(piece.square);
  if (piece.type === "P")
    return Math.abs(dx) === 1 && dy === (piece.side === "white" ? 1 : -1);
  return (
    geometry(piece.type, dx, dy) &&
    (piece.type === "K" ||
      piece.type === "N" ||
      clearRay(state, piece.square, to))
  );
}
export function isAttacked(state: State, square: number, by: Side): boolean {
  return state.pieces.some((p) => p.side === by && attacks(state, p, square));
}
export function inCheck(state: State, side: Side = state.turn): boolean {
  const king = state.pieces.find((p) => p.side === side && p.type === "K");
  return !king || isAttacked(state, king.square, other(side));
}
export function actionKey(action: Action): string {
  if (action.kind === "order")
    return action.piece === "P"
      ? `P:${action.order}:${Object.entries(action.promotions ?? {})
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([id, t]) => id + "=" + t)
          .join(",")}`
      : `${action.piece}:${action.dx},${action.dy}`;
  if (action.kind === "king") return `K:${action.to}`;
  if (action.kind === "castle") return `O:${action.wing}`;
  return action.kind;
}
function validAction(value: unknown): value is Action {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const a = value as Record<string, unknown>;
  if (typeof a.kind !== "string") return false;
  const fields = (keys: string[]) =>
    Object.keys(a).every((k) => keys.includes(k));
  if (a.kind === "king") return fields(["kind", "to"]) && squareValid(a.to);
  if (a.kind === "castle")
    return (
      fields(["kind", "wing"]) && (a.wing === "king" || a.wing === "queen")
    );
  if (["claim-draw", "resign", "offer-draw", "accept-draw"].includes(a.kind))
    return fields(["kind"]);
  if (a.kind !== "order") return false;
  if (a.piece === "P") {
    if (
      !fields(["kind", "piece", "order", "promotions"]) ||
      typeof a.order !== "string" ||
      !["QUIET_1", "QUIET_2", "CAPTURE_LEFT", "CAPTURE_RIGHT"].includes(a.order)
    )
      return false;
    return (
      a.promotions === undefined ||
      (!!a.promotions &&
        typeof a.promotions === "object" &&
        !Array.isArray(a.promotions) &&
        Object.entries(a.promotions).every(
          ([id, t]) =>
            id.length < 100 &&
            typeof t === "string" &&
            promoTypes.includes(t as Promotion),
        ))
    );
  }
  return (
    fields(["kind", "piece", "dx", "dy"]) &&
    typeof a.piece === "string" &&
    ["N", "B", "R", "Q"].includes(a.piece) &&
    Number.isInteger(a.dx) &&
    Number.isInteger(a.dy) &&
    geometry(a.piece as PieceType, Number(a.dx), Number(a.dy))
  );
}
/** Uses only the original snapshot. It never releases paths midway through a chorus. */
export function previewAction(
  state: State,
  action: PlayAction,
): Movement[] | null {
  if (!validAction(action) || state.result) return null;
  const side = state.turn;
  const moving: Movement[] = [];
  if (action.kind === "castle") {
    const y = side === "white" ? 0 : 7,
      king = pieceAt(state, y * 8 + 4),
      rook = pieceAt(state, y * 8 + (action.wing === "king" ? 7 : 0));
    if (
      !king ||
      king.type !== "K" ||
      king.side !== side ||
      king.moved ||
      king.origin !== king.square ||
      !rook ||
      rook.type !== "R" ||
      rook.side !== side ||
      rook.moved ||
      rook.origin !== rook.square ||
      inCheck(state, side)
    )
      return null;
    const step = action.wing === "king" ? 1 : -1;
    for (let x = 4 + step; x !== (action.wing === "king" ? 7 : 0); x += step)
      if (pieceAt(state, y * 8 + x)) return null;
    const transit = {
      ...state,
      pieces: state.pieces.map((p) =>
        p.id === king.id ? { ...p, square: y * 8 + 4 + step } : p,
      ),
    };
    if (inCheck(transit, side)) return null;
    return [
      { id: king.id, from: king.square, to: y * 8 + 4 + 2 * step },
      { id: rook.id, from: rook.square, to: y * 8 + 4 + step },
    ];
  }
  if (action.kind === "king") {
    const p = state.pieces.find((p) => p.side === side && p.type === "K");
    if (
      !p ||
      !geometry(
        "K",
        file(action.to) - file(p.square),
        rank(action.to) - rank(p.square),
      )
    )
      return null;
    const target = pieceAt(state, action.to);
    if (target?.side === side || target?.type === "K") return null;
    return [
      {
        id: p.id,
        from: p.square,
        to: action.to,
        ...(target ? { captured: target.id } : {}),
      },
    ];
  }
  for (const p of state.pieces.filter(
    (p) => p.side === side && p.type === action.piece,
  )) {
    let dx: number, dy: number;
    const forward = side === "white" ? 1 : -1;
    if (action.piece === "P") {
      dx =
        action.order === "CAPTURE_LEFT"
          ? -1
          : action.order === "CAPTURE_RIGHT"
            ? 1
            : 0;
      dy = forward * (action.order === "QUIET_2" ? 2 : 1);
    } else {
      dx = action.dx;
      dy = action.dy;
    }
    const x = file(p.square) + dx,
      y = rank(p.square) + dy;
    if (!inside(x, y)) continue;
    const to = y * 8 + x,
      target = pieceAt(state, to);
    let captured = target?.id;
    if (action.piece === "P") {
      if (dx === 0) {
        if (target) continue;
        if (
          action.order === "QUIET_2" &&
          (p.moved ||
            p.origin !== p.square ||
            rank(p.square) !== (side === "white" ? 1 : 6) ||
            pieceAt(state, p.square + forward * 8))
        )
          continue;
      } else {
        if (target?.side === side) continue;
        if (!target) {
          const offer = state.epOffers.find((e) => e.target === to);
          const victim =
            offer &&
            state.pieces.find(
              (v) =>
                v.id === offer.victim &&
                v.square === offer.square &&
                v.side !== side &&
                v.type === "P" &&
                rank(v.square) === rank(p.square) &&
                file(v.square) === x,
            );
          if (!victim) continue;
          captured = victim.id;
        }
      }
    } else {
      if (target?.side === side) continue;
      if (p.type !== "N" && !clearRay(state, p.square, to)) continue;
    }
    if (target?.type === "K") return null;
    const promotion =
      p.type === "P" && (y === 0 || y === 7)
        ? action.piece === "P"
          ? action.promotions?.[p.id]
          : undefined
        : undefined;
    moving.push({
      id: p.id,
      from: p.square,
      to,
      ...(captured ? { captured } : {}),
      ...(promotion ? { promotion } : {}),
    });
  }
  return moving.length ? moving : null;
}
function promotionIds(state: State, moves: Movement[]): string[] {
  return moves
    .filter((m) => {
      const p = state.pieces.find((p) => p.id === m.id)!;
      return p.type === "P" && (rank(m.to) === 0 || rank(m.to) === 7);
    })
    .map((m) => m.id);
}
function completePromotions(
  state: State,
  action: PlayAction,
  moves: Movement[],
): boolean {
  const needed = promotionIds(state, moves),
    got =
      action.kind === "order" && action.piece === "P"
        ? Object.keys(action.promotions ?? {})
        : [];
  return (
    needed.length === got.length &&
    needed.every(
      (id) => got.includes(id) && moves.some((m) => m.id === id && m.promotion),
    )
  );
}
function moveSnapshot(state: State, moves: Movement[]): State {
  const captured = new Set(
    moves.flatMap((m) => (m.captured ? [m.captured] : [])),
  );
  const pieces = state.pieces
    .filter((p) => !captured.has(p.id))
    .map((p) => {
      const m = moves.find((m) => m.id === p.id);
      return m
        ? { ...p, square: m.to, moved: true, type: m.promotion ?? p.type }
        : p;
    });
  return { ...state, pieces };
}
export function isLegalAction(state: State, action: Action): boolean {
  if (state.result || !validAction(action)) return false;
  if (action.kind === "resign") return true;
  if (action.kind === "offer-draw") return state.drawOffer !== state.turn;
  if (action.kind === "accept-draw")
    return state.drawOffer === other(state.turn);
  if (action.kind === "claim-draw") return canClaimDraw(state);
  const moves = previewAction(state, action);
  return (
    !!moves &&
    completePromotions(state, action, moves) &&
    !inCheck(moveSnapshot(state, moves), state.turn)
  );
}
function* promotionActions(
  action: PlayAction,
  ids: string[],
  i = 0,
  promotions: Record<string, Promotion> = {},
): Generator<PlayAction> {
  if (!ids.length) {
    yield action;
    return;
  }
  if (i === ids.length) {
    yield { ...action, promotions } as PlayAction;
    return;
  }
  for (const t of promoTypes)
    yield* promotionActions(action, ids, i + 1, { ...promotions, [ids[i]]: t });
}
function* candidateActions(
  state: State,
  representative = false,
): Generator<PlayAction> {
  for (const type of [
    ...new Set(
      state.pieces.filter((p) => p.side === state.turn).map((p) => p.type),
    ),
  ]) {
    if (type === "P") {
      for (const order of [
        "QUIET_1",
        "QUIET_2",
        "CAPTURE_LEFT",
        "CAPTURE_RIGHT",
      ] as const) {
        const a: PlayAction = { kind: "order", piece: "P", order };
        const moves = previewAction(state, a);
        if (moves) {
          const ids = promotionIds(state, moves);
          if (representative && ids.length) {
            const seen = new Set<string>();
            const choices: Record<string, Promotion>[] = [];
            for (const type of promoTypes)
              choices.push(Object.fromEntries(ids.map((id) => [id, type])));
            for (const id of ids)
              for (const type of promoTypes.slice(1))
                choices.push(
                  Object.fromEntries(
                    ids.map((key) => [key, key === id ? type : "Q"]),
                  ),
                );
            for (const promotions of choices) {
              const next = { ...a, promotions };
              const key = actionKey(next);
              if (!seen.has(key)) {
                seen.add(key);
                yield next;
              }
            }
          } else yield* promotionActions(a, ids);
        }
      }
    } else if (type === "K") {
      const k = state.pieces.find(
        (p) => p.side === state.turn && p.type === "K",
      )!;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          if (
            geometry("K", dx, dy) &&
            inside(file(k.square) + dx, rank(k.square) + dy)
          )
            yield { kind: "king", to: k.square + dx + 8 * dy };
      yield { kind: "castle", wing: "king" };
      yield { kind: "castle", wing: "queen" };
    } else
      for (let dx = -7; dx <= 7; dx++)
        for (let dy = -7; dy <= 7; dy++)
          if (geometry(type, dx, dy))
            yield { kind: "order", piece: type, dx, dy };
  }
}
export function legalActions(state: State, probe?: () => void): Action[] {
  if (state.result) return [];
  const actions: Action[] = [];
  for (const a of candidateActions(state)) {
    probe?.();
    if (isLegalAction(state, a)) actions.push(a);
  }
  if (canClaimDraw(state)) actions.push({ kind: "claim-draw" });
  if (state.drawOffer === other(state.turn))
    actions.push({ kind: "accept-draw" });
  return actions;
}
/** Bounded move discovery for UI, transport and selective engine search. Players may
 * choose any independent promotion map; applyAction/isLegalAction validate it.
 * Four uniform outcomes plus one-piece underpromotions retain O(pawns) size. */
export function representativeActions(
  state: State,
  probe?: () => void,
): Action[] {
  if (state.result) return [];
  const actions: Action[] = [];
  for (const a of candidateActions(state, true)) {
    probe?.();
    if (isLegalAction(state, a)) actions.push(a);
  }
  if (canClaimDraw(state)) actions.push({ kind: "claim-draw" });
  if (state.drawOffer === other(state.turn))
    actions.push({ kind: "accept-draw" });
  return actions;
}
export function hasLegalPlay(state: State): boolean {
  for (const a of candidateActions(state))
    if (isLegalAction(state, a)) return true;
  return false;
}
function effectiveEp(state: State): string[] {
  if (!state.epOffers.length) return [];
  const result = new Set<string>();
  for (const order of ["CAPTURE_LEFT", "CAPTURE_RIGHT"] as const) {
    const action: PlayAction = { kind: "order", piece: "P", order };
    const moves = previewAction({ ...state, result: null }, action);
    if (!moves) continue;
    for (const a of promotionActions(action, promotionIds(state, moves))) {
      const full = previewAction({ ...state, result: null }, a)!;
      if (!inCheck(moveSnapshot(state, full), state.turn)) {
        for (const e of state.epOffers)
          if (full.some((m) => m.captured === e.victim && m.to === e.target))
            result.add(`${e.square}>${e.target}`);
        break;
      }
    }
  }
  return [...result].sort();
}
export function positionKey(state: State): string {
  const pieces = state.pieces
    .map((p) => {
      const home = p.side === "white" ? 0 : 7;
      const virgin = (piece: Piece) =>
        !piece.moved && piece.origin === piece.square;
      const kingHasRight = state.pieces.some(
        (q) =>
          q.side === p.side &&
          q.type === "K" &&
          q.square === home * 8 + 4 &&
          virgin(q),
      );
      const rookHasRight = state.pieces.some(
        (q) =>
          q.side === p.side &&
          q.type === "R" &&
          rank(q.square) === home &&
          (file(q.square) === 0 || file(q.square) === 7) &&
          virgin(q),
      );
      const rights =
        virgin(p) &&
        ((p.type === "P" && rank(p.square) === (p.side === "white" ? 1 : 6)) ||
          (rank(p.square) === home &&
            ((p.type === "K" && file(p.square) === 4 && rookHasRight) ||
              (p.type === "R" &&
                (file(p.square) === 0 || file(p.square) === 7) &&
                kingHasRight))));
      return `${p.square}:${p.side[0]}${p.type}${rights ? "!" : ""}`;
    })
    .sort();
  return `${RULES_VERSION}|${state.turn}|${pieces.join(";")}|${effectiveEp(state).join(",")}`;
}
export function canClaimDraw(state: State): boolean {
  return (
    !state.result &&
    (state.quietPly >= 100 || (state.repetition[positionKey(state)] ?? 0) >= 3)
  );
}
export function settleResult(state: State): State {
  if (state.result) return state;
  let result: State["result"] = null;
  if (!hasLegalPlay(state))
    result = inCheck(state)
      ? { winner: other(state.turn), reason: "checkmate" }
      : { winner: null, reason: "stalemate" };
  else if (state.pieces.every((p) => p.type === "K"))
    result = { winner: null, reason: "bare-kings" };
  else if ((state.repetition[positionKey(state)] ?? 0) >= 5)
    result = { winner: null, reason: "repetition" };
  else if (state.quietPly >= 150) result = { winner: null, reason: "quiet" };
  return result ? { ...state, result, drawOffer: null } : state;
}
/** Administrative decisions belong to a player, including while the opponent is moving. */
function assertPlayer(state: State, side: Side) {
  if (state.result || !["white", "black"].includes(side))
    throw new Error("Game is not active");
}
export function resign(state: State, side: Side): State {
  assertPlayer(state, side);
  return {
    ...state,
    result: { winner: other(side), reason: "resignation" },
    drawOffer: null,
  };
}
export function offerDraw(state: State, side: Side): State {
  assertPlayer(state, side);
  if (state.drawOffer === side) throw new Error("Draw already offered");
  return { ...state, drawOffer: side };
}
export function acceptDraw(state: State, side: Side): State {
  assertPlayer(state, side);
  if (state.drawOffer !== other(side))
    throw new Error("No opponent draw offer");
  return {
    ...state,
    result: { winner: null, reason: "agreement" },
    drawOffer: null,
  };
}
/** Server/local/AI share the same immutable transition. Invalid commands throw before any mutation. */
export function applyAction(
  state: State,
  action: Action,
  options: { record?: boolean; settle?: boolean } = {},
): State {
  if (!isLegalAction(state, action)) throw new Error("Illegal chorus command");
  if (action.kind === "offer-draw") return offerDraw(state, state.turn);
  if (action.kind === "resign") return resign(state, state.turn);
  if (action.kind === "accept-draw") return acceptDraw(state, state.turn);
  if (action.kind === "claim-draw")
    return {
      ...state,
      result: {
        winner: null,
        reason: state.quietPly >= 100 ? "quiet" : "repetition",
      },
      drawOffer: null,
    };
  const moves = previewAction(state, action)!;
  const captures = state.pieces.filter((p) =>
    moves.some((m) => m.captured === p.id),
  );
  const pawnMoved = moves.some(
    (m) => state.pieces.find((p) => p.id === m.id)?.type === "P",
  );
  const epOffers: EpOffer[] =
    action.kind === "order" &&
    action.piece === "P" &&
    action.order === "QUIET_2"
      ? moves.map((m) => ({
          victim: m.id,
          square: m.to,
          target: (m.to + m.from) / 2,
        }))
      : [];
  let next: State = {
    ...moveSnapshot(state, moves),
    turn: other(state.turn),
    ply: state.ply + 1,
    epOffers,
    quietPly: pawnMoved || captures.length ? 0 : state.quietPly + 1,
    drawOffer: state.drawOffer === state.turn ? state.drawOffer : null,
    repetition: { ...state.repetition },
  };
  const key = positionKey(next);
  next.repetition[key] = (next.repetition[key] ?? 0) + 1;
  if (options.record !== false)
    next.history = [
      ...state.history,
      {
        ply: next.ply,
        side: state.turn,
        action,
        moves,
        captures,
        check: inCheck(next),
      },
    ];
  if (options.settle !== false) next = settleResult(next);
  return next;
}
export function validateState(value: unknown): value is State {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const s = value as State;
  if (
    s.gameId !== "chorus" ||
    s.rulesVersion !== RULES_VERSION ||
    !["white", "black"].includes(s.turn) ||
    !Number.isSafeInteger(s.ply) ||
    s.ply < 0 ||
    !Number.isSafeInteger(s.quietPly) ||
    s.quietPly < 0 ||
    !Array.isArray(s.pieces) ||
    s.pieces.length < 2 ||
    s.pieces.length > 32 ||
    !Array.isArray(s.epOffers) ||
    s.epOffers.length > 8 ||
    !Array.isArray(s.history) ||
    s.history.length > 10000 ||
    !s.repetition ||
    typeof s.repetition !== "object" ||
    Array.isArray(s.repetition)
  )
    return false;
  const ids = new Set<string>(),
    squares = new Set<number>();
  for (const p of s.pieces) {
    if (
      !p ||
      typeof p.id !== "string" ||
      p.id.length > 99 ||
      !p.id ||
      ids.has(p.id) ||
      !["white", "black"].includes(p.side) ||
      !pieceTypes.includes(p.type) ||
      !squareValid(p.square) ||
      !squareValid(p.origin) ||
      typeof p.moved !== "boolean" ||
      squares.has(p.square) ||
      (p.type === "P" && (rank(p.square) === 0 || rank(p.square) === 7))
    )
      return false;
    ids.add(p.id);
    squares.add(p.square);
  }
  if (
    ["white", "black"].some(
      (side) =>
        s.pieces.filter((p) => p.side === side && p.type === "K").length !== 1,
    )
  )
    return false;
  const epIds = new Set<string>();
  for (const e of s.epOffers) {
    if (!e || typeof e !== "object") return false;
    const p = s.pieces.find((p) => p.id === e.victim);
    if (
      !p ||
      p.type !== "P" ||
      p.side === s.turn ||
      p.square !== e.square ||
      !squareValid(e.target) ||
      file(e.target) !== file(e.square) ||
      rank(e.square) !== (p.side === "white" ? 3 : 4) ||
      e.target !== e.square + (p.side === "white" ? -8 : 8) ||
      epIds.has(e.victim) ||
      pieceAt(s, e.target)
    )
      return false;
    epIds.add(e.victim);
  }
  if (s.drawOffer !== null && !["white", "black"].includes(s.drawOffer))
    return false;
  if (
    s.result !== null &&
    (!s.result ||
      ![
        "checkmate",
        "stalemate",
        "bare-kings",
        "repetition",
        "quiet",
        "resignation",
        "agreement",
      ].includes(s.result.reason) ||
      (s.result.winner !== null &&
        !["white", "black"].includes(s.result.winner)))
  )
    return false;
  if (Object.keys(s.repetition).length > 10000) return false;
  if (
    s.history.some(
      (h) =>
        !h ||
        typeof h !== "object" ||
        !Number.isSafeInteger(h.ply) ||
        h.ply < 1 ||
        !["white", "black"].includes(h.side) ||
        !validAction(h.action) ||
        typeof h.check !== "boolean" ||
        !Array.isArray(h.moves) ||
        h.moves.length > 32 ||
        !Array.isArray(h.captures) ||
        h.captures.length > 30 ||
        h.moves.some(
          (m) =>
            !m ||
            typeof m.id !== "string" ||
            !squareValid(m.from) ||
            !squareValid(m.to) ||
            (m.captured !== undefined && typeof m.captured !== "string") ||
            (m.promotion !== undefined && !promoTypes.includes(m.promotion)),
        ) ||
        h.captures.some(
          (p) =>
            !p ||
            typeof p.id !== "string" ||
            !pieceTypes.includes(p.type) ||
            !["white", "black"].includes(p.side) ||
            !squareValid(p.square),
        ),
    )
  )
    return false;
  if (
    Object.entries(s.repetition).some(
      ([k, v]) => k.length > 2500 || !Number.isSafeInteger(v) || v < 1,
    )
  )
    return false;
  const kings = s.pieces.filter((p) => p.type === "K");
  if (
    geometry(
      "K",
      file(kings[0].square) - file(kings[1].square),
      rank(kings[0].square) - rank(kings[1].square),
    )
  )
    return false;
  return true;
}
