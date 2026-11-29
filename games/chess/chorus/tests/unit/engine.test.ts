import { describe, it, expect } from "vitest";
import {
  createSearchHandler,
  matchesSearchIdentity,
} from "@chess-2/engine-sdk";
import {
  createInitialState,
  isLegalAction,
  RULES_VERSION,
  validateState,
} from "../../src/core";
import {
  ENGINE_VERSION,
  PRESETS,
  PRESET_VERSION,
  search,
} from "../../src/engine/search";
describe("CHORUS variant-aware engine", () => {
  it("has ten genuinely different increasing search budgets", () => {
    expect(PRESETS).toHaveLength(10);
    for (let i = 1; i < 10; i++) {
      expect(PRESETS[i].maxNodes).toBeGreaterThan(PRESETS[i - 1].maxNodes);
      expect(PRESETS[i].maxTimeMs).toBeGreaterThan(PRESETS[i - 1].maxTimeMs);
      expect(PRESETS[i].temperature).toBeLessThan(PRESETS[i - 1].temperature);
    }
  });
  for (const preset of PRESETS)
    it(`profile ${preset.id} chooses a complete legal group order`, () => {
      const state = createInitialState();
      const before = JSON.stringify(state);
      const result = search(state, preset, { random: () => 0.4 });
      expect(result.command).not.toBeNull();
      expect(isLegalAction(state, result.command!)).toBe(true);
      expect(JSON.stringify(state)).toBe(before);
      expect(result.diagnostics.nodes).toBeGreaterThanOrEqual(0);
    }, 10000);
  it("rejects corrupt worker state and keeps identity boundaries", () => {
    const handle = createSearchHandler({
      rulesVersion: RULES_VERSION,
      engineVersion: ENGINE_VERSION,
      presetVersion: PRESET_VERSION,
      getPreset: (id: number) => PRESETS.find((p) => p.id === id),
      search,
      decodeState: (v: unknown) => {
        if (!validateState(v)) throw new Error();
        return v;
      },
    });
    const id = {
      gameId: "chorus",
      gameRevision: 0,
      sessionGeneration: 1,
      requestId: "test",
      rulesVersion: RULES_VERSION,
      engineVersion: ENGINE_VERSION,
      presetId: 1,
      presetVersion: PRESET_VERSION,
    };
    expect(
      handle({
        ...id,
        type: "search",
        publicState: { ...createInitialState(), history: [null] },
      })?.type,
    ).toBe("error");
    expect(matchesSearchIdentity(id, { ...id, gameRevision: 1 })).toBe(false);
    expect(matchesSearchIdentity(id, { ...id, sessionGeneration: 2 })).toBe(
      false,
    );
  });
});
