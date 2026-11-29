import { describe, it, expect } from "vitest";
import {
  applyAction,
  resign,
  offerDraw,
  acceptDraw,
  createInitialState,
  inCheck,
  isLegalAction,
  legalActions,
  parseSquare,
  positionKey,
  previewAction,
  representativeActions,
  settleResult,
  validateState,
} from "../../src/core";
import type { Action, PieceType, Side, State } from "../../src/core";
function fixture(
  entries: [Side, PieceType, string][],
  turn: Side = "white",
): State {
  const s = createInitialState();
  s.turn = turn;
  s.pieces = entries.map(([side, type, sq], i) => ({
    id: `p${i}`,
    side,
    type,
    square: parseSquare(sq),
    origin: parseSquare(sq),
    moved: true,
  }));
  s.epOffers = [];
  s.repetition = {};
  s.repetition[positionKey(s)] = 1;
  return s;
}
const p = (s: State, sq: string) =>
  s.pieces.find((p) => p.square === parseSquare(sq));
const order = (piece: "R" | "N" | "B" | "Q", dx: number, dy: number) => ({
  kind: "order" as const,
  piece,
  dx,
  dy,
});
describe("CHORUS simultaneous authoritative rules", () => {
  it("starts with four complete orders and moves eight pawns once", () => {
    const s = createInitialState();
    expect(validateState(s)).toBe(true);
    expect(legalActions(s)).toHaveLength(4);
    const n = applyAction(s, { kind: "order", piece: "P", order: "QUIET_2" });
    expect(n.ply).toBe(1);
    expect(n.turn).toBe("black");
    expect(n.epOffers).toHaveLength(8);
    expect(n.history[0].moves).toHaveLength(8);
    expect(
      s.pieces
        .filter((p) => p.type === "P" && p.side === "white")
        .every((p) => p.square < 16),
    ).toBe(true);
  });
  it("uses the initial snapshot and never cascades through a moving ally", () => {
    const s = fixture([
      ["white", "K", "h1"],
      ["black", "K", "h8"],
      ["white", "R", "a1"],
      ["white", "R", "a3"],
    ]);
    const n = applyAction(s, order("R", 0, 3));
    expect(p(n, "a1")?.type).toBe("R");
    expect(p(n, "a6")?.type).toBe("R");
    expect(n.history[0].moves).toHaveLength(1);
  });
  it("rejects empty/invalid orders without consuming an EP offer or mutating", () => {
    const s = applyAction(createInitialState(), {
      kind: "order",
      piece: "P",
      order: "QUIET_2",
    });
    const before = JSON.stringify(s);
    expect(() => applyAction(s, order("B", 1, -1))).toThrow();
    expect(() => applyAction(s, order("N", 1, 1))).toThrow();
    expect(JSON.stringify(s)).toBe(before);
  });
  it("captures several pieces in one atomic order", () => {
    const s = fixture([
      ["white", "K", "h1"],
      ["black", "K", "h8"],
      ["white", "N", "b1"],
      ["white", "N", "f1"],
      ["black", "R", "c3"],
      ["black", "B", "g3"],
    ]);
    const n = applyAction(s, order("N", 1, 2));
    expect(n.history[0].captures).toHaveLength(2);
    expect(n.quietPly).toBe(0);
    expect(n.ply).toBe(1);
  });
  it("does not allow opting a pinned group member out", () => {
    const s = fixture([
      ["white", "K", "a1"],
      ["black", "K", "h8"],
      ["white", "R", "a2"],
      ["white", "R", "f2"],
      ["black", "R", "a8"],
    ]);
    expect(isLegalAction(s, order("R", 1, 0))).toBe(false);
  });
  it("accepts an entire group when another member closes the pin", () => {
    const s = fixture([
      ["white", "K", "c1"],
      ["black", "K", "h8"],
      ["white", "R", "c2"],
      ["white", "R", "b2"],
      ["black", "R", "c8"],
    ]);
    expect(isLegalAction(s, order("R", 1, 0))).toBe(false); // b2 is blocked by c2 in the original snapshot
    const t = fixture([
      ["white", "K", "c1"],
      ["black", "K", "h8"],
      ["white", "N", "c3"],
      ["white", "N", "b4"],
      ["black", "R", "c8"],
    ]);
    expect(isLegalAction(t, order("N", 1, -2))).toBe(true);
    expect(inCheck(applyAction(t, order("N", 1, -2)), "white")).toBe(false);
  });
  it("creates and consumes multiple en passant offers", () => {
    let s = fixture([
      ["white", "K", "a1"],
      ["black", "K", "h8"],
      ["white", "P", "d2"],
      ["white", "P", "f2"],
      ["black", "P", "e4"],
      ["black", "P", "g4"],
    ]);
    s.pieces = s.pieces.map((p) =>
      p.side === "white" && p.type === "P" ? { ...p, moved: false } : p,
    );
    s = applyAction(s, { kind: "order", piece: "P", order: "QUIET_2" });
    expect(s.epOffers).toHaveLength(2);
    const n = applyAction(s, {
      kind: "order",
      piece: "P",
      order: "CAPTURE_LEFT",
    });
    expect(p(n, "d3")?.side).toBe("black");
    expect(p(n, "f3")?.side).toBe("black");
    expect(
      n.pieces.filter((p) => p.side === "white" && p.type === "P"),
    ).toHaveLength(0);
    expect(n.epOffers).toHaveLength(0);
    expect(n.history[1].captures).toHaveLength(2);
  });
  it("expires all EP opportunities after one accepted response", () => {
    let s = createInitialState();
    s = applyAction(s, { kind: "order", piece: "P", order: "QUIET_2" });
    s = applyAction(s, order("N", 1, -2));
    expect(s.epOffers).toHaveLength(0);
  });
  it("requires separate complete promotion choices and enumerates all combinations", () => {
    const s = fixture([
      ["white", "K", "h1"],
      ["black", "K", "h6"],
      ["white", "P", "a7"],
      ["white", "P", "c7"],
    ]);
    expect(
      isLegalAction(s, { kind: "order", piece: "P", order: "QUIET_1" }),
    ).toBe(false);
    const choices = legalActions(s).filter(
      (a) => a.kind === "order" && a.piece === "P" && a.order === "QUIET_1",
    );
    expect(choices).toHaveLength(16);
    const n = applyAction(s, {
      kind: "order",
      piece: "P",
      order: "QUIET_1",
      promotions: { p2: "N", p3: "Q" },
    });
    expect(p(n, "a8")?.type).toBe("N");
    expect(p(n, "c8")?.type).toBe("Q");
    expect(n.history[0].moves).toHaveLength(2);
    expect(
      isLegalAction(s, {
        kind: "order",
        piece: "P",
        order: "QUIET_1",
        promotions: { p2: "N", p3: "Q", p0: "Q" },
      }),
    ).toBe(false);
  });
  it("forbids capturing a king, including a second group member", () => {
    const s = fixture([
      ["white", "K", "h1"],
      ["black", "K", "f8"],
      ["white", "R", "a1"],
      ["white", "R", "f1"],
    ]);
    expect(previewAction(s, order("R", 0, 7))).toBe(null);
  });
  it("castles one original rook only and checks transit squares", () => {
    const s = fixture([
      ["white", "K", "e1"],
      ["black", "K", "e8"],
      ["white", "R", "a1"],
      ["white", "R", "h1"],
    ]);
    s.pieces = s.pieces.map((p) => ({ ...p, moved: false }));
    const n = applyAction(s, { kind: "castle", wing: "king" });
    expect(p(n, "g1")?.type).toBe("K");
    expect(p(n, "f1")?.type).toBe("R");
    expect(p(n, "a1")?.moved).toBe(false);
    expect(n.history[0].moves).toHaveLength(2);
    s.pieces.push({
      id: "enemy",
      side: "black",
      type: "R",
      square: parseSquare("f8"),
      origin: parseSquare("f8"),
      moved: true,
    });
    expect(isLegalAction(s, { kind: "castle", wing: "king" })).toBe(false);
  });
  it("keeps blocked rook rights and removes moved rook rights", () => {
    const s = createInitialState();
    const n = applyAction(s, { kind: "order", piece: "P", order: "QUIET_2" });
    expect(n.pieces.filter((p) => p.type === "R").every((p) => !p.moved)).toBe(
      true,
    );
  });
  it("uses semantic keys independently of interchangeable IDs and ineffective EP", () => {
    const s = createInitialState();
    const t = { ...s, pieces: s.pieces.map((p) => ({ ...p, id: "x" + p.id })) };
    expect(positionKey(t)).toBe(positionKey(s));
    const n = applyAction(s, { kind: "order", piece: "P", order: "QUIET_2" });
    expect(positionKey(n)).toBe(positionKey({ ...n, epOffers: [] }));
  });
  it("distinguishes effective EP in position equivalence", () => {
    let s = fixture([
      ["white", "K", "a1"],
      ["black", "K", "h8"],
      ["white", "P", "d2"],
      ["black", "P", "e4"],
    ]);
    s.pieces = s.pieces.map((p) =>
      p.id === "p2" ? { ...p, moved: false } : p,
    );
    s = applyAction(s, { kind: "order", piece: "P", order: "QUIET_2" });
    expect(positionKey(s)).not.toBe(positionKey({ ...s, epOffers: [] }));
  });
  it("recognises mate before the quiet automatic draw", () => {
    const s = fixture([
      ["white", "K", "f6"],
      ["white", "Q", "g6"],
      ["black", "K", "h8"],
    ]);
    s.quietPly = 149;
    const n = applyAction(s, order("Q", 0, 1));
    expect(n.result).toEqual({ winner: "white", reason: "checkmate" });
  });
  it("recognises stalemate and bare kings; does not use orthodox minor-piece draws", () => {
    const s = fixture(
      [
        ["white", "K", "f7"],
        ["white", "Q", "g6"],
        ["black", "K", "h8"],
      ],
      "black",
    );
    expect(settleResult(s).result?.reason).toBe("stalemate");
    expect(
      settleResult(
        fixture([
          ["white", "K", "a1"],
          ["black", "K", "h8"],
        ]),
      ).result?.reason,
    ).toBe("bare-kings");
    expect(
      settleResult(
        fixture([
          ["white", "K", "a1"],
          ["black", "K", "h8"],
          ["white", "N", "c3"],
        ]),
      ).result,
    ).toBe(null);
  });
  it("validates malformed states and offers agreement without passing turn", () => {
    const s = createInitialState();
    expect(validateState({ ...s, pieces: [...s.pieces, s.pieces[0]] })).toBe(
      false,
    );
    const offered = applyAction(s, { kind: "offer-draw" });
    expect(offered.ply).toBe(0);
    expect(offered.turn).toBe("white");
    const moved = applyAction(offered, {
      kind: "order",
      piece: "P",
      order: "QUIET_1",
    });
    expect(legalActions(moved)).toContainEqual({ kind: "accept-draw" });
    expect(applyAction(moved, { kind: "accept-draw" }).result?.reason).toBe(
      "agreement",
    );
  });
  it("bounds transport promotion choices while accepting every independent map", () => {
    const s = fixture([
      ["white", "K", "a1"],
      ["black", "K", "h5"],
      ...Array.from(
        { length: 8 },
        (_, i) =>
          ["white", "P", String.fromCharCode(97 + i) + "7"] as [
            Side,
            PieceType,
            string,
          ],
      ),
    ]);
    const actions = representativeActions(s).filter(
      (a) => a.kind === "order" && a.piece === "P",
    );
    expect(actions.length).toBeLessThanOrEqual(28);
    const promotions = Object.fromEntries(
      s.pieces
        .filter((p) => p.type === "P")
        .map((p, i) => [p.id, (["Q", "R", "B", "N"] as const)[i % 4]]),
    );
    expect(
      isLegalAction(s, {
        kind: "order",
        piece: "P",
        order: "QUIET_1",
        promotions,
      }),
    ).toBe(true);
    expect(
      applyAction(s, {
        kind: "order",
        piece: "P",
        order: "QUIET_1",
        promotions,
      }).pieces.filter((p) => p.type === "P"),
    ).toHaveLength(0);
  });
  it("rejects nested nulls, bad histories and oversized EP without throwing", () => {
    const s = createInitialState();
    for (const value of [
      { ...s, epOffers: [null] },
      { ...s, history: [null] },
      {
        ...s,
        history: [
          {
            ply: 1,
            side: "white",
            action: { kind: "king", to: 0 },
            check: false,
            moves: [null],
            captures: [],
          },
        ],
      },
      { ...s, epOffers: Array(9).fill({}) },
    ])
      expect(validateState(value)).toBe(false);
  });
  it("ignores unavailable castling history in the semantic repetition key", () => {
    const s = fixture([
      ["white", "K", "e1"],
      ["black", "K", "e8"],
    ]);
    s.pieces = s.pieces.map((p) => ({ ...p, moved: false }));
    expect(positionKey(s)).toBe(
      positionKey({
        ...s,
        pieces: s.pieces.map((p) => ({ ...p, moved: true })),
      }),
    );
  });
  it("resigns the named player even on the opponent turn", () => {
    const s = createInitialState();
    expect(resign(s, "black").result).toEqual({
      winner: "white",
      reason: "resignation",
    });
    expect(s.result).toBeNull();
  });
  it("accepts and declines out-of-turn draw offers without changing the board", () => {
    const s = createInitialState();
    const offer = offerDraw(s, "black");
    expect(offer.turn).toBe("white");
    expect(offer.ply).toBe(0);
    expect(acceptDraw(offer, "white").result?.reason).toBe("agreement");
    expect(() => acceptDraw(offer, "black")).toThrow();
    expect(() => offerDraw(offer, "black")).toThrow();
    const declined = applyAction(offer, {
      kind: "order",
      piece: "P",
      order: "QUIET_1",
    });
    expect(declined.drawOffer).toBeNull();
  });
  it("rejects coerced JSON enums and unknown fields without mutation or throwing", () => {
    const s = createInitialState(),
      before = JSON.stringify(s);
    const bad = [
      { kind: ["resign"] },
      { kind: { toString: null } },
      { kind: "order", piece: "P", order: ["QUIET_2"] },
      { kind: "order", piece: ["P"], order: "QUIET_2" },
      { kind: "order", piece: ["N"], dx: 1, dy: 2 },
      { kind: "order", piece: "P", order: { toString: null } },
      { kind: "order", piece: "P", order: "QUIET_2", extra: true },
      {
        kind: "order",
        piece: "P",
        order: "QUIET_2",
        promotions: { wP0: ["Q"] },
      },
      { kind: "resign", side: "black" },
    ];
    for (const value of bad) {
      expect(() => isLegalAction(s, value as Action)).not.toThrow();
      expect(isLegalAction(s, value as Action)).toBe(false);
      expect(() => applyAction(s, value as Action)).toThrow();
      expect(JSON.stringify(s)).toBe(before);
    }
  });
});
