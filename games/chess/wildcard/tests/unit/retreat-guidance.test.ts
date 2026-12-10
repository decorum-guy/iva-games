import { describe, expect, it } from "vitest";
import { createPosition, projectState } from "../../src/core";
import type { Effect, PieceInput } from "../../src/core";
import { reversePawnHint } from "../../src/ui/text";

function deniedRetreat(square: string, extra: PieceInput[] = [], effects: Effect[] = []) {
  const state = createPosition([
    { id: "wk", type: "king", side: "white", square: "c1" },
    { id: "bk", type: "king", side: "black", square: "h8" },
    { id: "pawn", type: "pawn", side: "white", square },
    ...extra,
  ], { effects });
  const all = [...state.hands.white, ...state.decks.white];
  const reverse = all.find(card => card.type === "reverse")!;
  state.hands.white = [reverse];
  state.decks.white = all.filter(card => card !== reverse);
  const view = projectState(state, "white");
  expect(view.legalActions.some(a => a.type === "play" && a.targetId === "pawn")).toBe(false);
  return reversePawnHint(view, view.pieces.find(p => p.id === "pawn")!, "en");
}

describe("explaining an unavailable Reverse target", () => {
  it("explains the back rank even if the pawn has moved before", () => {
    expect(deniedRetreat("e2")).toMatch(/back rank/);
  });
  it("distinguishes blocked movement, a frozen pawn, quarantine and a pinned pawn", () => {
    expect(deniedRetreat("e4", [{ type: "knight", side: "white", square: "e3" }])).toMatch(/occupied/);
    expect(deniedRetreat("e4", [], [{ id: "freeze", kind: "freeze", pieceIds: ["pawn"], expires: 2 }])).toMatch(/frozen/);
    expect(deniedRetreat("e4", [], [{ id: "ban", kind: "quarantine", pieceIds: [], square: "e3", affected: "white", expires: 2 }])).toMatch(/Quarantine/);
    expect(deniedRetreat("e3", [{ type: "bishop", side: "black", square: "g5" }])).toMatch(/king in check/);
  });
});
