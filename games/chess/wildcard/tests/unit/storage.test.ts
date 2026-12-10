import { afterEach, expect, it, vi } from "vitest";
import { DECK, PREVIOUS_DECK, applyCommand, createInitialState, createPosition, legalActions, projectState, validateState } from "../../src/core";
import type { CardType } from "../../src/core";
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

it.each(Object.keys(DECK) as CardType[])("keeps the %s turn public when both players draw", (type) => {
  const decks = createInitialState(17, type === "mirror" ? PREVIOUS_DECK : DECK);
  const all = [...decks.hands.black, ...decks.decks.black];
  const played = all.find(card => card.type === type)!;
  decks.hands.black = [played];
  decks.decks.black = all.filter(card => card !== played);
  const previous = createPosition([
    { side: "black", type: "king", square: "h8" },
    { side: "black", type: "rook", square: "a8" },
    { side: "black", type: "pawn", square: "a6" },
    { side: "black", type: "knight", square: "g6" },
    { side: "white", type: "king", square: "h1" },
    { side: "white", type: "bishop", square: "b3" },
    { side: "white", type: "pawn", square: "d3" },
  ], { side: "black", turnSerial: 5, hands: decks.hands, decks: decks.decks,
    lastMove: { side: "white", type: "pawn", from: "d2", to: "d3" } });

  const action = legalActions(previous).find(a => a.type === "play" && a.cardId === played.id);
  expect(action).toBeDefined();
  const next = applyCommand(previous, action!).state;
  expect(validateState(JSON.parse(JSON.stringify(next)))).toBe(true);
  for (const side of ["white", "black"] as const) {
    expect(next.hands[side]).toContainEqual(previous.decks[side][0]);
  }
  for (const seat of ["white", "black", null] as const) {
    const turn = projectState(next, seat).lastTurn!;
    expect(Object.keys(turn).sort()).toEqual(["cardType", "effects", "pieces", "squares"]);
    expect(turn).toMatchObject({ cardType: type, effects: previous.effects, pieces: previous.pieces });
    const serialized = JSON.stringify(turn);
    for (const side of ["white", "black"] as const) {
      for (const card of [...next.hands[side], ...next.decks[side]])
        expect(serialized).not.toContain(JSON.stringify(card.id));
    }
  }
});
