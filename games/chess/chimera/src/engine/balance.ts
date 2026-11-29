import {
  actionKey,
  applyAction,
  createGame,
  legalActions,
  material,
  validateState,
} from "../core";
import { chooseAction } from "./search";
let seed = 20261129;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const report = {
  games: 0,
  white: 0,
  black: 0,
  draws: 0,
  capped: 0,
  fusions: 0,
  splits: 0,
  hybridCaptures: 0,
  totalPlies: 0,
  illegal: 0,
  profiles: [1, 4],
  pairedSeeds: 12,
};
for (let pair = 0; pair < 12; pair++)
  for (let swap = 0; swap < 2; swap++) {
    seed = 1000 + pair;
    let s = createGame();
    let plies = 0;
    // Same seeded legal opening for paired profile assignments, including a fusion opportunity.
    for (let i = 0; i < 4; i++) {
      const actions = legalActions(s);
      s = applyAction(s, actions[Math.floor(random() * actions.length)]);
    }
    while (!s.result && plies < 200) {
      const level = (s.turn === "white") !== !!swap ? 1 : 4;
      const answer = chooseAction(s, level, {
        random,
        timeLimitMs: 25,
        nodeLimit: 120,
      });
      const action = answer.action;
      if (
        !action ||
        !legalActions(s).some((a) => actionKey(a) === actionKey(action))
      )
        throw new Error("Illegal bot decision");
      if (action.kind === "fuse") report.fusions++;
      if (action.kind === "split") report.splits++;
      if (
        "to" in action &&
        action.kind !== "fuse" &&
        s.board[action.to]?.components.length === 2
      )
        report.hybridCaptures++;
      const next = applyAction(s, action);
      if (!validateState(next)) throw new Error("State invariant failed");
      if (
        action.kind === "fuse" &&
        material(next, s.turn) !== material(s, s.turn)
      )
        throw new Error("Fusion created material");
      s = next;
      plies++;
    }
    report.games++;
    report.totalPlies += plies;
    if (!s.result) report.capped++;
    else if (s.result.winner) report[s.result.winner]++;
    else report.draws++;
    process.stdout.write(
      JSON.stringify({ game: report.games, result: s.result, plies }) + "\n",
    );
  }
process.stdout.write(
  JSON.stringify({
    summary: report,
    note: "Paired seeded synthetic search policies; capped games are unresolved, not draws. No human Elo calibration.",
  }) + "\n",
);
