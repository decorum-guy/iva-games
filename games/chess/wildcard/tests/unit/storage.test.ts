import { afterEach, expect, it, vi } from "vitest";
import { applyCommand, createInitialState, projectState, validateState } from "../../src/core";
import { readSave, writeSave } from "../../src/ui/storage";
afterEach(() => vi.unstubAllGlobals());
it("preserves the actual game if undo history exceeds the browser storage quota", () => {
  const state = createInitialState(91);
  let stored = "";
  vi.stubGlobal("localStorage", {
    setItem: (_key: string, value: string) => {
      if (JSON.parse(value).history.length)
        throw new Error("QuotaExceededError");
      stored = value;
    },
    getItem: () => stored,
  });
  expect(
    writeSave({ version: 1, state, mode: "bot", level: 4, history: [state] }),
  ).toBe(true);
  expect(readSave()?.state).toEqual(state);
  expect(readSave()?.history).toEqual([]);
});
it("reports a fully unavailable save store without throwing into the game", () => {
  vi.stubGlobal("localStorage", {
    setItem: () => {
      throw new Error("SecurityError");
    },
  });
  expect(
    writeSave({
      version: 1,
      state: createInitialState(1),
      mode: "bot",
      level: 2,
      history: [],
    }),
  ).toBe(false);
});

it("keeps the previous public board readable across a save without copying a private hand into it", () => {
  const previous = createInitialState(42);
  const state = applyCommand(previous, { type: "move", pieceId: "white-e2", to: "e4" }).state;
  const persisted = JSON.parse(JSON.stringify(state));
  expect(validateState(persisted)).toBe(true);
  for (const seat of ["white", "black", null] as const) {
    const turn = projectState(state, seat).lastTurn!;
    expect(Object.keys(turn).sort()).toEqual(["effects", "pieces", "squares"]);
    expect(turn.squares).toEqual(["e2", "e4"]);
    expect(turn.pieces.find(p => p.id === "white-e2")?.square).toBe("e2");
  }
  persisted.lastTurn.hands = previous.hands;
  expect(validateState(persisted)).toBe(false);
  delete persisted.lastTurn;
  expect(validateState(persisted)).toBe(true);
});
