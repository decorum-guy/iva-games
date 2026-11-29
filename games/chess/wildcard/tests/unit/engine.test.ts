import { expect, it } from "vitest";
import {
  createInitialState,
  projectState,
  actionKey,
  applyCommand,
  legalActions,
} from "../../src/core";
import { chooseAction, sampleBelief } from "../../src/engine/search";
it("bot receives only observable information and cannot distinguish hidden swaps", () => {
  const s = createInitialState(21),
    t = structuredClone(s);
  [t.hands.black[0], t.decks.black[0]] = [t.decks.black[0], t.hands.black[0]];
  t.decks.white.reverse();
  const a = projectState(s, "white"),
    b = projectState(t, "white");
  expect(a).toEqual(b);
  expect(sampleBelief(a, 91)).toEqual(sampleBelief(b, 91));
  const one = chooseAction(a, 3, 17, { timeLimitMs: Infinity, nodeLimit: 80 }),
    two = chooseAction(b, 3, 17, { timeLimitMs: Infinity, nodeLimit: 80 });
  expect(one).toEqual(two);
  expect(a.legalActions.map(actionKey)).toContain(actionKey(one.action!));
  expect(() => applyCommand(s, one.action!)).not.toThrow();
});
it("search works through moves and actual cards without mutating the observation", () => {
  let s = createInitialState(17);
  for (let i = 0; i < 8 && !s.outcome; i++) {
    const v = projectState(s, s.side),
      before = JSON.stringify(v),
      answer = chooseAction(v, 1, 13 + i, {
        timeLimitMs: Infinity,
        nodeLimit: 35,
      });
    expect(JSON.stringify(v)).toBe(before);
    expect(legalActions(s).map(actionKey)).toContain(actionKey(answer.action!));
    s = applyCommand(s, answer.action!).state;
  }
  expect(s.turnSerial).toBe(8);
});
