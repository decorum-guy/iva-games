import { expect, it } from "vitest";
import {
  acceptDraw,
  applyAction,
  createGame,
  finalizeFixture,
  offerDraw,
  square,
} from "../src/core";
import { chooseAction, levels } from "../src/engine/search";
it("keeps a draw offer through the offering move and clears it when the opponent plays", () => {
  let s = offerDraw(createGame(), "white");
  s = applyAction(s, { kind: "move", from: square("e2"), to: square("e4") });
  expect(s.drawOffer).toBe("white");
  expect(acceptDraw(s, "black").result?.reason).toBe("agreement");
  expect(() => acceptDraw(s, "white")).toThrow();
  s = applyAction(s, { kind: "move", from: square("e7"), to: square("e5") });
  expect(s.drawOffer).toBe(null);
});
it("search recognizes a mating command with the actual variant rules", () => {
  const s = createGame();
  s.board = Array(64).fill(null);
  for (const [at, color, kind] of [
    ["f6", "white", "K"],
    ["g6", "white", "Q"],
    ["h8", "black", "K"],
  ] as const)
    s.board[square(at)] = {
      color,
      components: [{ id: at, kind, moved: true, origin: square(at) }],
    };
  const answer = chooseAction(finalizeFixture(s), 4, {
    random: () => 0.5,
    timeLimitMs: 1000,
  });
  expect(answer.action).not.toBe(null);
  expect(applyAction(s, answer.action!).result).toEqual({
    winner: "white",
    reason: "checkmate",
  });
  expect(answer.diagnostics.nodes).toBeGreaterThan(0);
  expect(levels).toHaveLength(10);
  expect(new Set(levels.map((l) => l.budget.maxNodes)).size).toBe(10);
});
