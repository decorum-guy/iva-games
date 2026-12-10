import { mkdir, writeFile } from "node:fs/promises";
import {
  applyAction,
  createInitialState,
  isLegalAction,
  representativeActions,
  validateState,
} from "../core";
import type { Side } from "../core";
import { PRESETS, search } from "./search";
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const rounds = Number(process.env.CHORUS_PAIRS ?? 16),
  games = [];
for (let pair = 0; pair < rounds; pair++)
  for (let leg = 0; leg < 2; leg++) {
    let state = createInitialState();
    const seed = 7193 + pair * 101;
    const streams = { white: rng(seed + 13), black: rng(seed + 47) };
    const groupOrders: Record<string, number> = {};
    let simultaneousCaptures = 0,
      moved = 0,
      minMobility = Infinity;
    for (let ply = 0; ply < 360 && !state.result; ply++) {
      const actions = representativeActions(state);
      if (!actions.length) throw new Error("Nonterminal without commands");
      minMobility = Math.min(minMobility, actions.length);

      // Match-paired policy seeds are assigned to identities, then sides are swapped.
      const identity: Side =
        leg === 0 ? state.turn : state.turn === "white" ? "black" : "white";
      const result = search(
        state,
        {
          ...PRESETS[3],
          maxNodes: 240,
          maxTimeMs: 10000,
          maxDepth: 2,
          temperature: identity === "white" ? 0.35 : 0.25,
        },
        { random: streams[identity], nodeLimit: 240, timeLimitMs: 10000 },
      );
      const action = result.command ?? actions[0];
      if (!isLegalAction(state, action))
        throw new Error("Illegal engine command");
      state = applyAction(state, action);
      if (!validateState(state)) throw new Error("Invalid resulting state");
      const last = state.history.at(-1);
      if (action.kind === "order")
        groupOrders[action.piece] = (groupOrders[action.piece] ?? 0) + 1;
      if ((last?.captures.length ?? 0) > 1) simultaneousCaptures++;
      moved += last?.moves.length ?? 0;
    }
    const result = {
      pair,
      leg,
      seed,
      ply: state.ply,
      result: state.result,
      capped: !state.result,
      minMobility,
      groupOrders,
      simultaneousCaptures,
      meanGroupSize: moved / Math.max(1, state.ply),
    };
    games.push(result);
    process.stdout.write(JSON.stringify(result) + "\n");
  }
const complete = games.filter((g) => g.result);
const summary = {
  rules: "chorus-v1",
  games: games.length,
  completed: complete.length,
  capped: games.length - complete.length,
  whiteWins: complete.filter((g) => g.result?.winner === "white").length,
  blackWins: complete.filter((g) => g.result?.winner === "black").length,
  draws: complete.filter((g) => g.result?.winner === null).length,
  meanPly: games.reduce((a, g) => a + g.ply, 0) / games.length,
  simultaneousCaptureOrders: games.reduce(
    (a, g) => a + g.simultaneousCaptures,
    0,
  ),
  bounds:
    "240 search nodes / depth2; paired policy identities swap colors; synthetic evidence only, no measured human Elo",
  gamesDetail: games,
};
await mkdir(".qa/chorus", { recursive: true });
await writeFile(".qa/chorus/balance.json", JSON.stringify(summary, null, 2));
process.stdout.write(
  "SUMMARY " + JSON.stringify({ ...summary, gamesDetail: undefined }) + "\n",
);
