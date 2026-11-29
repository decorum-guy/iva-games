import { afterEach, expect, it, vi } from "vitest";
import { createInitialState } from "../../src/core";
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
