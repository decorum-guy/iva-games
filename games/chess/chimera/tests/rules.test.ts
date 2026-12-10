import { describe, expect, it } from "vitest";
import {
  actionKey,
  applyAction,
  canClaimDraw,
  createGame,
  finalizeFixture,
  inCheck,
  legalMoves,
  material,
  positionKey,
  square,
  validateState,
} from "../src/core";
import type { Color, Kind, Move, State } from "../src/core";
function fixture(
  pieces: [string, Color, Kind[]][],
  turn: Color = "white",
): State {
  const s = createGame();
  s.board = Array(64).fill(null);
  s.turn = turn;
  for (const [at, color, kinds] of pieces)
    s.board[square(at)] = {
      color,
      components: kinds.map((kind, i) => ({
        id: at + i,
        kind,
        moved: true,
        origin: square(at),
      })),
    };
  return finalizeFixture(s);
}
const kings: [string, Color, Kind[]][] = [
  ["a1", "white", ["K"]],
  ["h8", "black", ["K"]],
];
function move(
  s: State,
  from: string,
  to: string,
  kind: Move["kind"] = "move",
  componentId?: string,
) {
  return applyAction(s, {
    kind,
    from: square(from),
    to: square(to),
    ...(componentId ? { componentId } : {}),
  });
}
describe("Chimera rules", () => {
  it("starts with 20 ordinary moves and two rook-knight fusions, without mutation", () => {
    const s = createGame(),
      before = JSON.stringify(s);
    expect(legalMoves(s).filter((m) => m.kind === "move")).toHaveLength(20);
    expect(legalMoves(s).filter((m) => m.kind === "fuse")).toHaveLength(2);
    const n = move(s, "e2", "e4");
    expect(n.enPassant?.target).toBe(square("e3"));
    expect(validateState(n)).toBe(true);
    expect(JSON.stringify(s)).toBe(before);
  });
  it("fuses and transports both components through a knight jump, then splits with a capture", () => {
    let s = fixture([
      ...kings,
      ["d1", "white", ["R"]],
      ["d3", "white", ["N"]],
      ["f7", "black", ["B"]],
    ]);
    const before = material(s, "white");
    s = move(s, "d1", "d3", "fuse");
    expect(s.board[square("d3")]?.components).toHaveLength(2);
    expect(material(s, "white")).toBe(before);
    s = move(s, "h8", "h7");
    s = move(s, "d3", "f4");
    s = move(s, "h7", "h8");
    const rook = s.board[square("f4")]!.components.find((c) => c.kind === "R")!;
    s = move(s, "f4", "f7", "split", rook.id);
    expect(s.board[square("f4")]?.components[0].kind).toBe("N");
    expect(s.board[square("f7")]?.components[0].kind).toBe("R");
    expect(s.history.at(-1)?.captured).toEqual(["B"]);
  });
  it("takes both components of a captured hybrid and rejects a third component", () => {
    let s = fixture(
      [
        ...kings,
        ["d4", "white", ["R", "N"]],
        ["d7", "black", ["R"]],
        ["c2", "white", ["N"]],
      ],
      "black",
    );
    s = move(s, "d7", "d4");
    expect(s.history.at(-1)?.captured).toEqual(["R", "N"]);
    const t = fixture([
      ...kings,
      ["d4", "white", ["R", "N"]],
      ["c2", "white", ["N"]],
    ]);
    expect(
      legalMoves(t).some((a) => a.kind === "fuse" && a.to === square("d4")),
    ).toBe(false);
  });
  it("allows every same-kind pair but never doubles its movement", () => {
    for (const kind of ["R", "B", "N"] as const) {
      const s = fixture([...kings, ["d4", "white", [kind, kind]]]);
      const ordinary = fixture([...kings, ["d4", "white", [kind]]]);
      expect(
        legalMoves(s)
          .filter((m) => m.kind === "move")
          .map((m) => m.to),
      ).toEqual(
        legalMoves(ordinary)
          .filter((m) => m.kind === "move")
          .map((m) => m.to),
      );
      expect(
        legalMoves(s)
          .filter((m) => m.kind === "split")
          .every((m) => !!m.componentId),
      ).toBe(true);
    }
  });
  it("split can preserve a shield while moving the departing component", () => {
    const s = fixture([
      ["e1", "white", ["K"]],
      ["a8", "black", ["K"]],
      ["e8", "black", ["R"]],
      ["e2", "white", ["R", "N"]],
    ]);
    expect(
      legalMoves(s).some(
        (a) =>
          a.kind === "move" && a.from === square("e2") && a.to === square("f4"),
      ),
    ).toBe(false);
    const id = s.board[square("e2")]!.components.find(
      (c) => c.kind === "N",
    )!.id;
    const n = move(s, "e2", "f4", "split", id);
    expect(inCheck(n, "white")).toBe(false);
  });
  it("loses rook castling rights even when the rook was the stationary fusion target", () => {
    let s = fixture([
      ["e1", "white", ["K"]],
      ["h1", "white", ["R"]],
      ["f2", "white", ["N"]],
      ["a8", "black", ["K"]],
    ]);
    s.board[square("e1")]!.components[0].moved = false;
    s.board[square("h1")]!.components[0].moved = false;
    s = finalizeFixture(s);
    expect(legalMoves(s).some((m) => m.from === 4 && m.to === 6)).toBe(true);
    s = move(s, "f2", "h1", "fuse");
    s = move(s, "a8", "a7");
    const n = s.board[7]!.components.find((c) => c.kind === "N")!;
    s = move(s, "h1", "f2", "split", n.id);
    s = move(s, "a7", "a8");
    expect(legalMoves(s).some((m) => m.from === 4 && m.to === 6)).toBe(false);
  });
  it("forbids castling through attack and en-passant discovered self-check", () => {
    let s = fixture([
      ["e1", "white", ["K"]],
      ["h1", "white", ["R"]],
      ["a8", "black", ["K"]],
      ["f8", "black", ["R"]],
    ]);
    s.board[4]!.components[0].moved = false;
    s.board[7]!.components[0].moved = false;
    expect(legalMoves(s).some((m) => m.from === 4 && m.to === 6)).toBe(false);
    s = fixture([
      ["e1", "white", ["K"]],
      ["h8", "black", ["K"]],
      ["e8", "black", ["R"]],
      ["e5", "white", ["P"]],
      ["d5", "black", ["P"]],
    ]);
    s.enPassant = { target: square("d6"), victim: square("d5"), id: "d50" };
    expect(
      legalMoves(s).some(
        (m) => m.from === square("e5") && m.to === square("d6"),
      ),
    ).toBe(false);
  });
  it("provides all promotion choices and a promoted rook has no original rights", () => {
    const s = fixture([...kings, ["b7", "white", ["P"]]]),
      options = legalMoves(s).filter(
        (m) => m.from === square("b7") && m.to === square("b8"),
      );
    expect(options.map((m) => m.promotion)).toEqual(["Q", "R", "B", "N"]);
    const n = applyAction(s, options.find((m) => m.promotion === "R")!);
    expect(n.board[square("b8")]!.components[0]).toMatchObject({
      kind: "R",
      moved: true,
      origin: square("b7"),
    });
  });
  it("recognizes mate before a quiet-move draw", () => {
    const s = fixture([
      ["f6", "white", ["K"]],
      ["g6", "white", ["Q"]],
      ["h8", "black", ["K"]],
    ]);
    s.quietPly = 149;
    const n = move(s, "g6", "g7");
    expect(n.result).toEqual({ winner: "white", reason: "checkmate" });
  });
  it("keys are semantic: swapping identical spent IDs does not hide repetition", () => {
    const a = fixture([
        ...kings,
        ["c3", "white", ["N"]],
        ["f3", "white", ["N"]],
      ]),
      b = structuredClone(a);
    [
      b.board[square("c3")]!.components[0].id,
      b.board[square("f3")]!.components[0].id,
    ] = [
      b.board[square("f3")]!.components[0].id,
      b.board[square("c3")]!.components[0].id,
    ];
    expect(positionKey(a)).toBe(positionKey(b));
    a.repetitions[positionKey(a)] = 3;
    expect(canClaimDraw(a)).toBe(true);
    expect(applyAction(a, { kind: "claim-draw" }).result?.reason).toBe(
      "repetition",
    );
  });
  it("rejects malformed saves and self-check atomically", () => {
    const s = createGame();
    expect(validateState({ ...s, board: [] })).toBe(false);
    const duplicate = structuredClone(s);
    duplicate.board[1]!.components[0].id = duplicate.board[0]!.components[0].id;
    expect(validateState(duplicate)).toBe(false);
    expect(() => move(s, "e2", "e5")).toThrow("Illegal");
  });
  it("never generates duplicate full commands", () => {
    const s = fixture([...kings, ["d4", "white", ["N", "N"]]]);
    const keys = legalMoves(s).map(actionKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
