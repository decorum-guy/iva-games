import { file, rank, opposite, squareName, unitName } from "./types";
import type {
  Action,
  Color,
  Component,
  Kind,
  Move,
  State,
  Unit,
} from "./types";
const TYPES: Kind[] = ["P", "N", "B", "R", "Q", "K"];
const MERGE = new Set<Kind>(["R", "N", "B"]);
const back: Kind[] = ["R", "N", "B", "Q", "K", "B", "N", "R"];
export function createGame(seed?: number): State {
  void seed;
  const board: (Unit | null)[] = Array(64).fill(null);
  for (const color of ["white", "black"] as const) {
    const offset = color === "white" ? 0 : 56,
      pawnOffset = color === "white" ? 8 : 48;
    for (let f = 0; f < 8; f++)
      for (const [at, kind] of [
        [offset + f, back[f]],
        [pawnOffset + f, "P"],
      ] as [number, Kind][])
        board[at] = {
          color,
          components: [
            { id: color[0] + squareName(at), kind, moved: false, origin: at },
          ],
        };
  }
  return finalizeFixture({
    version: "chimera@1",
    board,
    turn: "white",
    ply: 0,
    quietPly: 0,
    enPassant: null,
    drawOffer: null,
    repetitions: {},
    history: [],
    result: null,
  });
}
export function finalizeFixture(state: State): State {
  const copy = structuredClone(state);
  copy.repetitions = { [positionKey(copy)]: 1 };
  return copy;
}
export function actionKey(action: Action): string {
  return !("from" in action)
    ? action.kind
    : [
        action.kind,
        action.from,
        action.to,
        action.componentId ?? "",
        action.promotion ?? "",
      ].join(":");
}
function pathClear(board: State["board"], from: number, to: number): boolean {
  const dx = Math.sign(file(to) - file(from)),
    dy = Math.sign(rank(to) - rank(from));
  let x = file(from) + dx,
    y = rank(from) + dy;
  while (x !== file(to) || y !== rank(to)) {
    if (board[y * 8 + x]) return false;
    x += dx;
    y += dy;
  }
  return true;
}
/** Raw geometry includes pinned attackers and friendly occupied targets. */
export function geometricAttack(
  board: State["board"],
  from: number,
  to: number,
  kind: Kind,
  color: Color,
): boolean {
  if (from === to) return false;
  const dx = file(to) - file(from),
    dy = rank(to) - rank(from),
    ax = Math.abs(dx),
    ay = Math.abs(dy);
  if (kind === "P") return ax === 1 && dy === (color === "white" ? 1 : -1);
  if (kind === "N") return ax * ay === 2;
  if (kind === "K") return Math.max(ax, ay) === 1;
  return (
    (((kind === "R" || kind === "Q") && (dx === 0 || dy === 0)) ||
      ((kind === "B" || kind === "Q") && ax === ay)) &&
    pathClear(board, from, to)
  );
}
export function isAttacked(
  board: State["board"],
  target: number,
  by: Color,
): boolean {
  return board.some(
    (unit, from) =>
      unit?.color === by &&
      unit.components.some((c) =>
        geometricAttack(board, from, target, c.kind, by),
      ),
  );
}
export function kingSquare(state: Pick<State, "board">, color: Color): number {
  return state.board.findIndex(
    (u) => u?.color === color && u.components.some((c) => c.kind === "K"),
  );
}
export function inCheck(state: Pick<State, "board">, color: Color): boolean {
  const king = kingSquare(state, color);
  return king < 0 || isAttacked(state.board, king, opposite(color));
}
function moveOptions(state: State, from: number, component: Component): Move[] {
  const unit = state.board[from]!,
    moves: Move[] = [];
  for (let to = 0; to < 64; to++) {
    if (from === to) continue;
    const target = state.board[to];
    if (target?.color === unit.color || target?.components[0].kind === "K")
      continue;
    let allowed = false;
    if (component.kind === "P") {
      const dy = rank(to) - rank(from),
        direction = unit.color === "white" ? 1 : -1;
      if (file(from) === file(to) && !target)
        allowed =
          dy === direction ||
          (dy === 2 * direction &&
            !component.moved &&
            component.origin === from &&
            rank(from) === (unit.color === "white" ? 1 : 6) &&
            !state.board[from + direction * 8]);
      else if (geometricAttack(state.board, from, to, "P", unit.color)) {
        const ep = state.enPassant,
          victim = ep && state.board[ep.victim];
        allowed =
          !!target ||
          !!(
            ep &&
            ep.target === to &&
            !target &&
            victim?.color === opposite(unit.color) &&
            victim.components.length === 1 &&
            victim.components[0].kind === "P" &&
            victim.components[0].id === ep.id
          );
      }
    } else
      allowed = geometricAttack(
        state.board,
        from,
        to,
        component.kind,
        unit.color,
      );
    if (allowed) {
      if (
        component.kind === "P" &&
        rank(to) === (unit.color === "white" ? 7 : 0)
      )
        for (const promotion of ["Q", "R", "B", "N"] as const)
          moves.push({ kind: "move", from, to, promotion });
      else moves.push({ kind: "move", from, to });
    }
  }
  return moves;
}
function castling(state: State, from: number): Move[] {
  const unit = state.board[from]!,
    king = unit.components[0],
    home = unit.color === "white" ? 4 : 60;
  if (
    unit.components.length !== 1 ||
    king.kind !== "K" ||
    king.moved ||
    king.origin !== home ||
    from !== home ||
    inCheck(state, unit.color)
  )
    return [];
  const moves: Move[] = [];
  for (const side of [-1, 1]) {
    const rookAt = from + (side === 1 ? 3 : -4),
      rook = state.board[rookAt];
    if (
      rook?.color !== unit.color ||
      rook.components.length !== 1 ||
      rook.components[0].kind !== "R" ||
      rook.components[0].moved ||
      rook.components[0].origin !== rookAt ||
      !pathClear(state.board, from, rookAt)
    )
      continue;
    const middle = state.board.slice();
    middle[from] = null;
    middle[from + side] = unit;
    if (!isAttacked(middle, from + side, opposite(unit.color)))
      moves.push({ kind: "move", from, to: from + 2 * side });
  }
  return moves;
}
function pseudoActions(state: State): Move[] {
  const actions: Move[] = [];
  state.board.forEach((unit, from) => {
    if (!unit || unit.color !== state.turn) return;
    const seen = new Set<string>();
    for (const component of unit.components)
      for (const move of moveOptions(state, from, component)) {
        const key = actionKey(move);
        if (!seen.has(key)) {
          actions.push(move);
          seen.add(key);
        }
        if (unit.components.length === 2)
          actions.push({
            kind: "split",
            from,
            to: move.to,
            componentId: component.id,
          });
      }
    if (unit.components.length === 1) {
      actions.push(...castling(state, from));
      const component = unit.components[0];
      if (MERGE.has(component.kind))
        state.board.forEach((target, to) => {
          if (
            target?.color === unit.color &&
            target.components.length === 1 &&
            MERGE.has(target.components[0].kind) &&
            geometricAttack(state.board, from, to, component.kind, unit.color)
          )
            actions.push({ kind: "fuse", from, to });
        });
    }
  });
  return actions;
}
/** Applies a geometric candidate without adjudication/history. Never mutates input. */
function transition(state: State, move: Move): State {
  const board = state.board.slice(),
    source = board[move.from]!,
    target = board[move.to],
    moved = source.components.map((c) => ({ ...c, moved: true }));
  let captured = !!target,
    pawn = source.components[0].kind === "P",
    enPassant: State["enPassant"] = null;
  if (move.kind === "fuse") {
    board[move.from] = null;
    board[move.to] = {
      color: source.color,
      components: [
        ...moved,
        ...target!.components.map((c) => ({ ...c, moved: true })),
      ].sort((a, b) => a.id.localeCompare(b.id)),
    };
    captured = false;
    pawn = false;
  } else if (move.kind === "split") {
    board[move.from] = {
      color: source.color,
      components: moved.filter((c) => c.id !== move.componentId),
    };
    board[move.to] = {
      color: source.color,
      components: moved.filter((c) => c.id === move.componentId),
    };
  } else {
    board[move.from] = null;
    board[move.to] = {
      color: source.color,
      components: moved.map((c) => ({ ...c, kind: move.promotion ?? c.kind })),
    };
    if (
      pawn &&
      !target &&
      file(move.to) !== file(move.from) &&
      state.enPassant?.target === move.to
    ) {
      board[state.enPassant.victim] = null;
      captured = true;
    }
    if (pawn && Math.abs(move.to - move.from) === 16)
      enPassant = {
        target: (move.from + move.to) / 2,
        victim: move.to,
        id: moved[0].id,
      };
    if (
      source.components[0].kind === "K" &&
      Math.abs(move.to - move.from) === 2
    ) {
      const side = Math.sign(move.to - move.from),
        rookAt = move.from + (side > 0 ? 3 : -4),
        rook = board[rookAt]!;
      board[rookAt] = null;
      board[move.from + side] = {
        color: rook.color,
        components: rook.components.map((c) => ({ ...c, moved: true })),
      };
    }
  }
  return {
    ...state,
    board,
    turn: opposite(state.turn),
    ply: state.ply + 1,
    quietPly: pawn || captured ? 0 : state.quietPly + 1,
    enPassant,
    drawOffer: state.drawOffer === state.turn ? state.drawOffer : null,
    result: null,
  };
}
export function legalMoves(state: State): Move[] {
  return state.result
    ? []
    : pseudoActions(state).filter(
        (move) => !inCheck(transition(state, move), state.turn),
      );
}
export function canClaimDraw(state: State): boolean {
  return (
    !state.result &&
    (state.quietPly >= 100 || (state.repetitions[positionKey(state)] ?? 0) >= 3)
  );
}
export function legalActions(state: State): Action[] {
  const moves: Action[] = legalMoves(state);
  if (canClaimDraw(state)) moves.push({ kind: "claim-draw" });
  return moves;
}
export function positionKey(state: State): string {
  const board = state.board
    .map((unit, at) =>
      !unit
        ? "-"
        : unit.color[0] +
          unit.components
            .map(
              (c) =>
                c.kind +
                (!c.moved &&
                (c.kind === "P" || c.kind === "K" || c.kind === "R") &&
                c.origin === at
                  ? "!" + c.origin
                  : ""),
            )
            .sort()
            .join("+"),
    )
    .join(",");
  let ep = "-";
  if (state.enPassant) {
    const candidate = { ...state, result: null },
      target = state.enPassant.target;
    if (
      pseudoActions(candidate).some(
        (move) =>
          move.kind === "move" &&
          move.to === target &&
          candidate.board[move.from]?.components[0].kind === "P" &&
          file(move.from) !== file(target) &&
          !inCheck(transition(candidate, move), state.turn),
      )
    )
      ep = String(target);
  }
  return "chimera@1|" + state.turn + "|" + board + "|" + ep;
}
export function resign(state: State, color: Color): State {
  if (state.result) throw new Error("Game is finished");
  return {
    ...state,
    result: { winner: opposite(color), reason: "resignation" },
  };
}
export function offerDraw(state: State, color: Color): State {
  if (state.result) throw new Error("Game is finished");
  if (state.drawOffer && state.drawOffer !== color)
    throw new Error("Respond to the existing offer");
  return { ...state, drawOffer: color };
}
export function acceptDraw(state: State, color: Color): State {
  if (state.result || state.drawOffer !== opposite(color))
    throw new Error("No opponent draw offer");
  return {
    ...state,
    drawOffer: null,
    result: { winner: null, reason: "agreement" },
  };
}
export function applyAction(state: State, action: Action): State {
  if (state.result) throw new Error("Game is finished");
  if (action.kind === "resign") return resign(state, state.turn);
  if (action.kind === "offer-draw") return offerDraw(state, state.turn);
  if (action.kind === "accept-draw") return acceptDraw(state, state.turn);
  if (action.kind === "claim-draw") {
    if (!canClaimDraw(state)) throw new Error("Draw cannot be claimed");
    return {
      ...state,
      result: {
        winner: null,
        reason: state.quietPly >= 100 ? "quiet" : "repetition",
      },
    };
  }
  const chosen = legalMoves(state).find(
    (a) => actionKey(a) === actionKey(action),
  );
  if (!chosen) throw new Error("Illegal command");
  return applyLegalMove(state, chosen);
}
/** Search fast path: callers must obtain the exact move from legalMoves first. */
export function applyLegalMove(state: State, move: Move): State {
  const source = state.board[move.from]!,
    target = state.board[move.to];
  const captured: Kind[] =
    move.kind === "fuse"
      ? []
      : (target?.components.map((c) => c.kind) ??
        (source.components[0].kind === "P" && file(move.from) !== file(move.to)
          ? ["P"]
          : []));
  const next = transition(state, move),
    key = positionKey(next);
  next.repetitions = {
    ...state.repetitions,
    [key]: (state.repetitions[key] ?? 0) + 1,
  };
  const moves = legalMoves(next),
    checked = inCheck(next, next.turn);
  if (!moves.length)
    next.result = {
      winner: checked ? state.turn : null,
      reason: checked ? "checkmate" : "stalemate",
    };
  else if (next.board.filter(Boolean).length === 2)
    next.result = { winner: null, reason: "kings" };
  else if (next.repetitions[key] >= 5)
    next.result = { winner: null, reason: "repetition" };
  else if (next.quietPly >= 150)
    next.result = { winner: null, reason: "quiet" };
  const notation =
    unitName(source) +
    " " +
    squareName(move.from) +
    (move.kind === "fuse"
      ? " ⊕ "
      : move.kind === "split"
        ? " ↗ "
        : captured.length
          ? " × "
          : "–") +
    squareName(move.to) +
    (move.promotion ? "=" + move.promotion : "") +
    (next.result?.reason === "checkmate" ? "#" : checked ? "+" : "");
  next.history = [
    ...state.history,
    { ply: next.ply, action: move, notation, captured },
  ];
  return next;
}
export const materialValue: Record<Kind, number> = {
  P: 100,
  N: 320,
  B: 335,
  R: 500,
  Q: 930,
  K: 0,
};
export function material(state: State, color: Color): number {
  return state.board.reduce(
    (n, u) =>
      n +
      (u?.color === color
        ? u.components.reduce((sum, c) => sum + materialValue[c.kind], 0)
        : 0),
    0,
  );
}
export function validateState(value: unknown): value is State {
  if (!value || typeof value !== "object") return false;
  const s = value as State;
  if (
    s.version !== "chimera@1" ||
    !["white", "black"].includes(s.turn) ||
    !Array.isArray(s.board) ||
    s.board.length !== 64 ||
    !Number.isSafeInteger(s.ply) ||
    s.ply < 0 ||
    !Number.isSafeInteger(s.quietPly) ||
    s.quietPly < 0 ||
    !Array.isArray(s.history) ||
    !s.repetitions ||
    typeof s.repetitions !== "object" ||
    Object.values(s.repetitions).some((n) => !Number.isSafeInteger(n) || n < 1)
  )
    return false;
  if (
    ![null, "white", "black"].includes(s.drawOffer) ||
    s.history.some(
      (e) =>
        !e ||
        !Number.isSafeInteger(e.ply) ||
        e.ply < 1 ||
        typeof e.notation !== "string" ||
        !Array.isArray(e.captured) ||
        e.captured.some((k) => !TYPES.includes(k)) ||
        !e.action ||
        typeof e.action !== "object" ||
        ![
          "move",
          "fuse",
          "split",
          "resign",
          "claim-draw",
          "offer-draw",
          "accept-draw",
        ].includes(e.action.kind),
    )
  )
    return false;
  const ids = new Set<string>(),
    kings = { white: 0, black: 0 };
  for (let at = 0; at < 64; at++) {
    const unit = s.board[at];
    if (unit === null) continue;
    if (
      !unit ||
      !["white", "black"].includes(unit.color) ||
      !Array.isArray(unit.components) ||
      ![1, 2].includes(unit.components.length)
    )
      return false;
    for (const c of unit.components) {
      if (
        !c ||
        typeof c.id !== "string" ||
        !c.id ||
        ids.has(c.id) ||
        !TYPES.includes(c.kind) ||
        typeof c.moved !== "boolean" ||
        !Number.isInteger(c.origin) ||
        c.origin < 0 ||
        c.origin > 63 ||
        (unit.components.length === 2 && !MERGE.has(c.kind)) ||
        (c.kind === "P" && (rank(at) === 0 || rank(at) === 7))
      )
        return false;
      if (c.kind === "K") kings[unit.color]++;
      ids.add(c.id);
    }
  }
  if (
    kings.white !== 1 ||
    kings.black !== 1 ||
    ids.size > 32 ||
    inCheck(s, opposite(s.turn))
  )
    return false;
  if (
    s.result !== null &&
    (!s.result ||
      ![null, "white", "black"].includes(s.result.winner) ||
      ![
        "checkmate",
        "stalemate",
        "kings",
        "repetition",
        "quiet",
        "resignation",
        "agreement",
      ].includes(s.result.reason))
  )
    return false;
  if (s.enPassant !== null) {
    const ep = s.enPassant;
    if (
      !ep ||
      !Number.isInteger(ep.target) ||
      !Number.isInteger(ep.victim) ||
      ep.target < 0 ||
      ep.target > 63 ||
      ep.victim < 0 ||
      ep.victim > 63 ||
      s.board[ep.target] ||
      ep.target !== ep.victim + (s.turn === "white" ? 8 : -8) ||
      rank(ep.target) !== (s.turn === "white" ? 5 : 2)
    )
      return false;
    const victim = s.board[ep.victim];
    if (
      victim?.color !== opposite(s.turn) ||
      victim.components.length !== 1 ||
      victim.components[0].id !== ep.id ||
      victim.components[0].kind !== "P"
    )
      return false;
  }
  return true;
}
