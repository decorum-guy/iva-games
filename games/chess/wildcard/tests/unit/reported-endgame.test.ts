import { expect, it } from "vitest";
import { applyCommand, createPosition, inCheck, legalActions, validateState } from "../../src/core";

it("reproduces a stalemate caused solely by a forced thawed check", () => {
  const state = createPosition([
    { id: "wk", side: "white", type: "king", square: "c6" },
    { id: "wq", side: "white", type: "queen", square: "b7" },
    { id: "wp", side: "white", type: "pawn", square: "h2" },
    { id: "bk", side: "black", type: "king", square: "a8" },
  ], { side: "white", turnSerial: 2 });
  state.decks.black.unshift(...state.hands.black);
  state.hands.black = [];
  const freezeCard = state.hands.white.shift()!;
  state.discards.white.push(freezeCard);
  state.effects = [{ id: freezeCard.id, kind: "freeze", pieceIds: ["wq"], expires: 4 }];
  const next = applyCommand(state, { type: "move", pieceId: "wp", to: "h3" }).state;
  expect(inCheck(next, "black")).toBe(false);
  expect(legalActions({ ...next, outcome: null })).toHaveLength(0);
  expect(next.outcome).toEqual({ winner: "white", reason: "thawMate" });
  expect(validateState(next)).toBe(true);
});
