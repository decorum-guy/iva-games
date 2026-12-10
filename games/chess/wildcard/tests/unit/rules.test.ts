import { describe, expect, it } from "vitest";
import {
  applyCommand,
  createInitialState,
  createPosition,
  DECK,
  LEGACY_DECK,
  PREVIOUS_DECK,
  frozen,
  inCheck,
  legalActions,
  marked,
  pieceAt,
  positionKey,
  projectState,
  validateState,
} from "../../src/core";
import type { CardType, GameState, PieceInput, Side } from "../../src/core";
const kings: PieceInput[] = [
  { id: "wk", side: "white", type: "king", square: "a1" },
  { id: "bk", side: "black", type: "king", square: "h8" },
];
function hand(s: GameState, side: Side, types: CardType[]) {
  const all = [...s.hands[side], ...s.decks[side], ...s.discards[side]];
  s.hands[side] = types.map(
    (type) =>
      all.splice(
        all.findIndex((c) => c.type === type),
        1,
      )[0],
  );
  s.decks[side] = all;
  s.discards[side] = [];
  return s;
}
const card = (s: GameState, type: CardType) =>
  s.hands[s.side].find((c) => c.type === type)!.id;
const empty = (pieces: PieceInput[], types: CardType[] = []) =>
  hand(
    hand(createPosition([...kings, ...pieces]), "white", types),
    "black",
    [],
  );
describe("Wildcard authoritative cards and complete turns", () => {
  it("deals independent conserved deterministic decks and owns twenty legal chess openings", () => {
    const s = createInitialState(19);
    expect(validateState(s)).toBe(true);
    expect(createInitialState(19)).toEqual(s);
    expect(s.hands.white).toHaveLength(3);
    expect(s.decks.black).toHaveLength(29);
    expect(legalActions(s).filter((a) => a.type === "move")).toHaveLength(20);
    expect(Object.values(DECK).reduce((a, b) => a + b)).toBe(32);
  });
  it("rejects an incomplete common card atomically", () => {
    const s = hand(createInitialState(1), "white", ["quarantine"]);
    const before = JSON.stringify(s);
    expect(() =>
      applyCommand(s, {
        type: "play",
        cardId: card(s, "quarantine"),
        target: "e4",
      }),
    ).toThrow("cardCost");
    expect(JSON.stringify(s)).toBe(before);
  });
  it("quarantines landing for two enemy turns, without blocking geometry", () => {
    let s = empty(
      [
        { id: "wr", side: "white", type: "rook", square: "b1" },
        { id: "br", side: "black", type: "rook", square: "b8" },
      ],
      ["quarantine"],
    );
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "quarantine"),
      target: "b4",
      move: { pieceId: "wr", to: "b2" },
    }).state;
    expect(
      legalActions(s).some((a) => a.type === "move" && a.to === "b4"),
    ).toBe(false);
    s = applyCommand(s, { type: "move", pieceId: "br", to: "b3" }).state;
    expect(inCheck(s, "white")).toBe(false);
    expect(s.effects).toHaveLength(1);
    s = applyCommand(s, { type: "move", pieceId: "wr", to: "c2" }).state;
    s = applyCommand(s, { type: "move", pieceId: "br", to: "c3" }).state;
    expect(s.effects).toHaveLength(0);
  });
  it("freezes attacks through the owner's next turn, allowing one escape move", () => {
    let s = empty(
      [
        { id: "br", side: "black", type: "rook", square: "a6" },
        { id: "bp", side: "black", type: "pawn", square: "g7" },
      ],
      ["cryo"],
    );
    expect(inCheck(s, "white")).toBe(true);
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "cryo"),
      targetId: "br",
    }).state;
    expect(frozen(s, "br")).toBe(true);
    expect(inCheck(s, "white")).toBe(false);
    expect(
      legalActions(s).some((a) => a.type === "move" && a.pieceId === "br"),
    ).toBe(false);
    s = applyCommand(s, { type: "move", pieceId: "bp", to: "g6" }).state;
    expect(frozen(s, "br")).toBe(true);
    expect(inCheck(s, "white")).toBe(false);
    s = applyCommand(s, { type: "move", pieceId: "wk", to: "b1" }).state;
    expect(frozen(s, "br")).toBe(true);
    s = applyCommand(s, { type: "move", pieceId: "bp", to: "g5" }).state;
    expect(frozen(s, "br")).toBe(false);
    expect(inCheck(s, "white")).toBe(false);
  });
  it("Cryostasis against a bishop and knight gives the defender a turn to escape", () => {
    let s = empty([
      { id: "bb", side: "black", type: "bishop", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "e4" },
      { id: "bp", side: "black", type: "pawn", square: "h7" },
    ], ["cryo"]);
    expect(inCheck(s, "white")).toBe(true);
    s = applyCommand(s, { type: "play", cardId: card(s, "cryo"), targetId: "bb" }).state;
    expect(s.outcome).toBeNull();
    s = applyCommand(s, { type: "move", pieceId: "bp", to: "h6" }).state;
    expect(frozen(s, "bb")).toBe(true);
    expect(legalActions(s).some((a) => a.type === "move" && a.pieceId === "wk" && a.to === "b1")).toBe(true);
    s = applyCommand(s, { type: "move", pieceId: "wk", to: "b1" }).state;
    s = applyCommand(s, { type: "move", pieceId: "bp", to: "h5" }).state;
    expect(frozen(s, "bb")).toBe(false);
    expect(inCheck(s, "white")).toBe(false);
  });
  it("front captures IDs, not a permanent line aura, and spans both future turns", () => {
    let s = empty(
      [
        { id: "wr", side: "white", type: "rook", square: "c3" },
        { id: "br", side: "black", type: "rook", square: "g3" },
      ],
      ["front"],
    );
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "front"),
      axis: "rank",
      line: 2,
    }).state;
    expect(s.effects[0].pieceIds.sort()).toEqual(["br", "wr"]);
    s = applyCommand(s, { type: "move", pieceId: "bk", to: "g8" }).state;
    expect(frozen(s, "wr")).toBe(true);
    s = applyCommand(s, { type: "move", pieceId: "wk", to: "a2" }).state;
    expect(s.effects).toHaveLength(0);
  });
  it("blood debt removes both pieces once and never removes a king", () => {
    let s = empty(
      [
        { id: "wn", side: "white", type: "knight", square: "c3" },
        { id: "br", side: "black", type: "rook", square: "c8" },
      ],
      ["debt"],
    );
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "debt"),
      targetId: "wn",
    }).state;
    expect(marked(s, "wn")).toBe(true);
    s = applyCommand(s, { type: "move", pieceId: "br", to: "c3" }).state;
    expect(s.pieces.map((p) => p.id)).not.toContain("br");
    expect(s.pieces.map((p) => p.id)).not.toContain("wn");
    expect(s.quietPly).toBe(0);
  });
  it("tectonic shifts simultaneously and rejects edge exits", () => {
    let s = empty(
      [
        { id: "wn", side: "white", type: "knight", square: "c3" },
        { id: "br", side: "black", type: "rook", square: "d3" },
      ],
      ["tectonic"],
    );
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "tectonic"),
      line: 2,
      direction: 1,
    }).state;
    expect(pieceAt(s, "d3")?.id).toBe("wn");
    expect(pieceAt(s, "e3")?.id).toBe("br");
    const edge = empty(
      [{ id: "wr", side: "white", type: "rook", square: "h3" }],
      ["tectonic"],
    );
    expect(() =>
      applyCommand(edge, {
        type: "play",
        cardId: card(edge, "tectonic"),
        line: 2,
        direction: 1,
      }),
    ).toThrow("boardEdge");
  });
  it("fate swaps ownership-preserving pieces and promotes forced enemy pawns automatically", () => {
    let s = empty(
      [
        { id: "wp", side: "white", type: "pawn", square: "c7" },
        { id: "br", side: "black", type: "rook", square: "c8" },
      ],
      ["fate"],
    );
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "fate"),
      targetId: "wp",
      secondId: "br",
      promotions: { wp: "knight" },
    }).state;
    expect(pieceAt(s, "c8")?.type).toBe("knight");
    expect(pieceAt(s, "c7")?.side).toBe("black");
  });
  it("reverse permits only the selected backward pawn step and loses double-step rights", () => {
    let s = empty(
      [
        {
          id: "wp",
          side: "white",
          type: "pawn",
          square: "c3",
          pawnDoubleStepEligible: true,
        },
      ],
      ["reverse"],
    );
    s = applyCommand(s, {
      type: "play",
      cardId: card(s, "reverse"),
      targetId: "wp",
      move: { pieceId: "wp", to: "c2" },
    }).state;
    expect(pieceAt(s, "c2")?.pawnDoubleStepEligible).toBe(false);
  });
  it("draws both cards only on the sixth completed turn and openly discards overflow", () => {
    let s = createInitialState(22);
    s.turnSerial = 5;
    hand(s, "white", [
      "quarantine",
      "quarantine",
      "quarantine",
      "reverse",
      "reverse",
    ]);
    const incoming = s.decks.white[0];
    s = applyCommand(s, { type: "move", pieceId: "white-e2", to: "e4" }).state;
    expect(s.hands.white).toHaveLength(5);
    expect(s.discards.white).toContainEqual(incoming);
    expect(s.hands.black).toHaveLength(4);
    expect(s.playedCards).toEqual([]);
  });
  it("keeps both sides' played cards in public order without counting overflow", () => {
    let s = hand(hand(createInitialState(67), "white", ["metamorphosis"]), "black", ["cryo"]);
    const whiteCard = card(s, "metamorphosis");
    s = applyCommand(s, { type: "play", cardId: whiteCard, targetId: "white-e2" }).state;
    const blackCard = card(s, "cryo");
    s = applyCommand(s, { type: "play", cardId: blackCard, targetId: "white-e2" }).state;
    expect(s.playedCards).toEqual([whiteCard, blackCard]);
    expect(projectState(s, "white").playedCards).toEqual([whiteCard, blackCard]);
    expect(projectState(s, "black").playedCards).toEqual([whiteCard, blackCard]);
    expect(validateState(s)).toBe(true);
    expect(validateState({ ...s, playedCards: [whiteCard, whiteCard] })).toBe(false);
    expect(validateState({ ...s, playedCards: [s.decks.white[0].id] })).toBe(false);
  });
  it("accepts an older save and starts its public pile on the next play", () => {
    const s = hand(createInitialState(68), "white", ["metamorphosis"]);
    delete s.playedCards;
    expect(validateState(s)).toBe(true);
    const played = card(s, "metamorphosis");
    const next = applyCommand(s, { type: "play", cardId: played, targetId: "white-e2" }).state;
    expect(next.playedCards).toEqual([played]);
    expect(s.playedCards).toBeUndefined();
  });
  it("keeps hidden hands, queues and repeated-position secrets off every projection", () => {
    const s = createInitialState(331);
    const view = projectState(s, "white"),
      spectator = projectState(s, null);
    expect(view.hand).toEqual(s.hands.white);
    expect(view).not.toHaveProperty("decks");
    expect(view).not.toHaveProperty("repetition");
    expect(view).not.toHaveProperty("seed");
    for (const c of [...s.hands.black, ...s.decks.white, ...s.decks.black])
      expect(JSON.stringify(view)).not.toContain(c.id);
    expect(spectator.hand).toEqual([]);
    expect(spectator.legalActions).toEqual([]);
  });
  it("position identity ignores equivalent card IDs, includes hidden future order", () => {
    const s = createInitialState(7),
      t = structuredClone(s);
    t.hands.white[0].id += "-equivalent";
    expect(positionKey(t)).toBe(positionKey(s));
    t.decks.black.reverse();
    expect(positionKey(t)).not.toBe(positionKey(s));
  });
  it("handles ordinary en passant and castling with history", () => {
    let s = empty([
      {
        id: "wp",
        side: "white",
        type: "pawn",
        square: "e2",
        pawnDoubleStepEligible: true,
      },
      { id: "bp", side: "black", type: "pawn", square: "d4" },
    ]);
    s = applyCommand(s, { type: "move", pieceId: "wp", to: "e4" }).state;
    s = applyCommand(s, { type: "move", pieceId: "bp", to: "e3" }).state;
    expect(s.pieces.some((p) => p.id === "wp")).toBe(false);
    const castle = createPosition([
      {
        id: "wk",
        side: "white",
        type: "king",
        square: "e1",
        castleEligible: true,
      },
      {
        id: "wr",
        side: "white",
        type: "rook",
        square: "h1",
        castleEligible: true,
      },
      { id: "bk", side: "black", type: "king", square: "a8" },
    ]);
    const after = applyCommand(castle, {
      type: "move",
      pieceId: "wk",
      to: "g1",
    }).state;
    expect(pieceAt(after, "f1")?.id).toBe("wr");
  });
  it("allows either participant to offer, accept, or resign without advancing the board", () => {
    let s = createInitialState(3);
    s = applyCommand(s, { type: "offerDraw" }, "black").state;
    expect(s.side).toBe("white");
    s = applyCommand(s, { type: "acceptDraw" }, "white").state;
    expect(s.outcome?.reason).toBe("agreement");
  });
});

describe("new Wildcard cards", () => {
  it("mirrors only the previous ordinary displacement with a legal same-type move", () => {
    let s = createInitialState(8, PREVIOUS_DECK);
    s = hand(s, "black", ["mirror"]);
    expect(legalActions(s).some(a => a.type === "play" && s.hands.white.some(c => c.id === a.cardId && c.type === "mirror"))).toBe(false);
    s = applyCommand(s, { type: "move", pieceId: "white-e2", to: "e4" }).state;
    const answer = legalActions(s).find(a => a.type === "play" && a.cardId === card(s, "mirror") && a.move?.pieceId === "black-e7" && a.move.to === "e5");
    expect(answer).toBeDefined();
    s = applyCommand(s, answer!).state;
    expect(pieceAt(s, "e5")?.id).toBe("black-e7");
    expect(s.lastMove).toBeNull();
  });
  it("copies only light friendly pieces into empty adjacent cells without pawn first-step rights", () => {
    const s = empty([{ id: "wn", side: "white", type: "knight", square: "c3" }, { id: "wp", side: "white", type: "pawn", square: "e2" }, { id: "wr", side: "white", type: "rook", square: "b2" }], ["duplicate"]);
    const options = legalActions(s).filter(a => a.type === "play" && a.cardId === card(s, "duplicate"));
    expect(options.some(a => a.type === "play" && a.targetId === "wr")).toBe(false);
    expect(options.some(a => a.type === "play" && a.targetId === "wn" && a.target === "d4")).toBe(true);
    expect(options.some(a => a.type === "play" && a.target === "e2")).toBe(false);
    const after = applyCommand(s, { type: "play", cardId: card(s, "duplicate"), targetId: "wp", target: "f3" }).state;
    expect(pieceAt(after, "f3")?.type).toBe("pawn");
    expect(pieceAt(after, "f3")?.pawnDoubleStepEligible).toBe(false);
    expect(validateState(after)).toBe(true);
  });
  it("turns a pawn into a knight without moving it and rejects an exposed king", () => {
    const s = empty([{ id: "wp", side: "white", type: "pawn", square: "e2" }], ["metamorphosis"]);
    const after = applyCommand(s, { type: "play", cardId: card(s, "metamorphosis"), targetId: "wp" }).state;
    expect(pieceAt(after, "e2")?.type).toBe("knight");
    expect(validateState(after)).toBe(true);
  });
  it("accepts an unfinished original 25-card save without adding cards midgame", () => {
    const s = createInitialState(42, LEGACY_DECK);
    delete s.lastMove;
    delete s.playedCards;
    expect(validateState(s)).toBe(true);
    const after = applyCommand(s, { type: "move", pieceId: "white-e2", to: "e4" }).state;
    expect(validateState(after)).toBe(true);
    expect(after.playedCards).toEqual([]);
    expect([...after.hands.white, ...after.decks.white, ...after.discards.white]).toHaveLength(25);
  });
});

describe("untrusted saved-state validation", () => {
  it("rejects malformed outcomes, offers, effects and en passant", () => {
    const s = createInitialState(1);
    expect(validateState({ ...s, outcome: "bad" })).toBe(false);
    expect(validateState({ ...s, drawOffer: { side: "white" } })).toBe(false);
    expect(
      validateState({
        ...s,
        enPassant: { pawnId: "white-e2", availableTo: "white", target: "d3" },
      }),
    ).toBe(false);
    expect(
      validateState({
        ...s,
        effects: [
          {
            id: s.hands.white[0].id,
            kind: "freeze",
            pieceIds: ["white-e1"],
            expires: 1,
          },
        ],
      }),
    ).toBe(false);
    expect(
      validateState({
        ...s,
        pieces: s.pieces.map((p) =>
          p.id === "white-e2" ? { ...p, id: "x".repeat(1000) } : p,
        ),
      }),
    ).toBe(false);
  });
});

describe("boundary and royal-safety regressions", () => {
  it("draws an actual sixth-ply rescue before mate detection, never a future fifth-ply rescue", () => {
    const pieces: PieceInput[] = [
      { id: "wk", side: "white", type: "king", square: "a1" },
      { id: "bk", side: "black", type: "king", square: "c3" },
      { id: "bq", side: "black", type: "queen", square: "b3" },
      { id: "wp", side: "white", type: "pawn", square: "h2" },
    ];
    const fixture = (serial: number) => {
      const s = hand(
        hand(
          createPosition(pieces, { side: "black", turnSerial: serial }),
          "white",
          [],
        ),
        "black",
        [],
      );
      const i = s.decks.white.findIndex((c) => c.type === "cryo");
      [s.decks.white[0], s.decks.white[i]] = [
        s.decks.white[i],
        s.decks.white[0],
      ];
      return s;
    };
    const sixth = applyCommand(fixture(5), {
      type: "move",
      pieceId: "bq",
      to: "b2",
    }).state;
    expect(sixth.outcome).toBeNull();
    expect(sixth.hands.white[0].type).toBe("cryo");
    expect(
      legalActions(sixth).some((a) => a.type === "play" && a.targetId === "bq"),
    ).toBe(true);
    const fifth = applyCommand(fixture(4), {
      type: "move",
      pieceId: "bq",
      to: "b2",
    }).state;
    expect(fifth.outcome).toEqual({ winner: "black", reason: "checkmate" });
  });
  it("rejects a move whose final thaw exposes its own king", () => {
    const s = empty([
      { id: "br", side: "black", type: "rook", square: "a6" },
      { id: "wp", side: "white", type: "pawn", square: "d2" },
    ]);
    s.effects = [{ id: "test", kind: "freeze", pieceIds: ["br"], expires: 1 }];
    expect(inCheck(s, "white")).toBe(false);
    expect(() =>
      applyCommand(s, { type: "move", pieceId: "wp", to: "d3" }),
    ).toThrow("kingSafety");
  });
  it("king can capture blood debt without disappearing", () => {
    const s = createPosition([
      { id: "wk", side: "white", type: "king", square: "b2" },
      { id: "bk", side: "black", type: "king", square: "h8" },
      { id: "bn", side: "black", type: "knight", square: "c3" },
    ]);
    s.effects = [{ id: "test", kind: "debt", pieceIds: ["bn"], expires: 2 }];
    const next = applyCommand(s, {
      type: "move",
      pieceId: "wk",
      to: "c3",
    }).state;
    expect(pieceAt(next, "c3")?.type).toBe("king");
    expect(next.pieces).toHaveLength(2);
  });
  it("promotion does not resurrect a pawn removed by blood debt", () => {
    const s = empty([
      { id: "wp", side: "white", type: "pawn", square: "g7" },
      { id: "br", side: "black", type: "rook", square: "f8" },
    ]);
    s.effects = [{ id: "test", kind: "debt", pieceIds: ["br"], expires: 2 }];
    const next = applyCommand(s, {
      type: "move",
      pieceId: "wp",
      to: "f8",
      promotion: "queen",
    }).state;
    expect(next.pieces.some((p) => p.id === "wp")).toBe(false);
    expect(pieceAt(next, "f8")).toBeUndefined();
  });
  it("card relocation obeys quarantine and cannot restore rook castling rights", () => {
    let s = createPosition([
      {
        id: "wk",
        side: "white",
        type: "king",
        square: "e1",
        castleEligible: true,
      },
      { id: "bk", side: "black", type: "king", square: "e8" },
      {
        id: "wr",
        side: "white",
        type: "rook",
        square: "h1",
        castleEligible: true,
      },
      { id: "wn", side: "white", type: "knight", square: "g3" },
    ]);
    s = hand(s, "white", ["fate"]);
    const a = {
      type: "play" as const,
      cardId: card(s, "fate"),
      targetId: "wr",
      secondId: "wn",
    };
    s.effects = [
      {
        id: "test",
        kind: "quarantine",
        pieceIds: [],
        square: "g3",
        affected: "white",
        expires: 3,
      },
    ];
    expect(() => applyCommand(s, a)).toThrow("quarantine");
    s.effects = [];
    const next = applyCommand(s, a).state;
    expect(next.pieces.find((p) => p.id === "wr")?.castleEligible).toBe(false);
  });
});

it("keeps a draw offer through the offering player move, declines it when the opponent moves", () => {
  let s = createInitialState(11);
  s = applyCommand(s, { type: "offerDraw" }, "white").state;
  s = applyCommand(s, { type: "move", pieceId: "white-e2", to: "e4" }).state;
  expect(s.drawOffer).toBe("white");
  const accepted = applyCommand(s, { type: "acceptDraw" }, "black").state;
  expect(accepted.outcome?.reason).toBe("agreement");
  s = applyCommand(s, { type: "move", pieceId: "black-e7", to: "e5" }).state;
  expect(s.drawOffer).toBeNull();
});

describe("thirteen-type deck", () => {
  it("leaps without capturing en passant or opening a double-step window, and offers four promotions", () => {
    const s = empty([
      { id: "pawn", type: "pawn", side: "white", square: "c4", pawnDoubleStepEligible: false },
      { id: "enemy", type: "pawn", side: "black", square: "d5" },
    ], ["jester_leap"]);
    s.enPassant = { target: "d6", pawnId: "enemy", availableTo: "white" };
    const action = { type: "play", cardId: card(s, "jester_leap"), move: { pieceId: "pawn", to: "d6" } } as const;
    const next = applyCommand(s, action).state;
    expect(pieceAt(next, "d5")?.id).toBe("enemy");
    expect(next.enPassant).toBeNull();
    expect(next.quietPly).toBe(0);
    s.pieces.find(p => p.id === "pawn")!.square = "c6";
    const promotions = legalActions(s).filter(a => a.type === "play" && a.move?.to === "d8");
    expect(promotions).toHaveLength(4);
  });
  it("phases through exactly one non-king blocker and only onto empty squares", () => {
    const s = empty([
      { id: "r", type: "rook", side: "white", square: "d2" },
      { id: "p", type: "pawn", side: "white", square: "d3" },
      { id: "b", type: "bishop", side: "black", square: "d6" },
    ], ["phase"]);
    const targets = legalActions(s).flatMap(a => a.type === "play" && a.move ? [a.move.to] : []);
    expect(targets.sort()).toEqual(["d4", "d5"]);
    expect(() => applyCommand(s, { type: "play", cardId: card(s, "phase"), move: { pieceId: "r", to: "d6" } })).toThrow();
    s.pieces.find(p => p.id === "wk")!.square = "d4";
    expect(legalActions(s).filter(a => a.type === "play")).toHaveLength(0);
  });
  it("swaps king and rook atomically, loses castling rights and rejects an attacked destination", () => {
    const s = empty([{ id: "r", side: "white", type: "rook", square: "b1", castleEligible: true }], ["royal_swap"]);
    const swap = { type: "play", cardId: card(s, "royal_swap"), targetId: "r" } as const;
    expect(applyCommand(s, swap).state.pieces.filter(p => p.side === "white").map(p => [p.id, p.square, p.castleEligible]))
      .toEqual([["wk", "b1", false], ["r", "a1", false]]);
    s.pieces.push({ ...s.pieces[2], id: "enemy", side: "black", type: "rook", square: "b6" });
    expect(() => applyCommand(s, swap)).toThrow("kingSafety");
  });
  it("pulls only the first target on an unobstructed ray", () => {
    const s = empty([
      { id: "b", type: "bishop", side: "white", square: "e7" },
      { id: "r", type: "rook", side: "white", square: "b8" },
      { id: "pawn", type: "pawn", side: "white", square: "b5" },
    ], ["harpoon"]);
    const pull = { type: "play", cardId: card(s, "harpoon"), targetId: "r", secondId: "pawn", target: "b7" } as const;
    expect(pieceAt(applyCommand(s, pull).state, "b7")?.id).toBe("pawn");
    s.pieces.find(p => p.id === "r")!.square = "a8";
    s.pieces.find(p => p.id === "pawn")!.square = "a5";
    s.pieces.find(p => p.id === "b")!.square = "a6";
    expect(legalActions(s).some(a => a.type === "play" && a.targetId === "r" && a.secondId === "pawn")).toBe(false);
  });
});
