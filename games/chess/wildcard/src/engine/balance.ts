import {
  applyCommand,
  createInitialState,
  projectState,
  validateState,
} from "../core";
import { chooseAction } from "./search";
const count = Number(process.env.WILDCARD_BALANCE_GAMES ?? 12),
  limit = Number(process.env.WILDCARD_BALANCE_PLIES ?? 240),
  lowerLevel = Number(process.env.WILDCARD_BALANCE_LOWER_LEVEL ?? 2),
  higherLevel = Number(process.env.WILDCARD_BALANCE_HIGHER_LEVEL ?? 3),
  nodeLimit = Number(process.env.WILDCARD_BALANCE_NODES ?? 80);
const rows: Record<string, unknown>[] = [],
  cards: Record<string, number> = {};
let totalNodes = 0;
for (let i = 0; i < count; i++) {
  let state = createInitialState(74000 + Math.floor(i / 2));
  const seed = i % 2 ? 91 : 37,
    firstLevel = i % 2 ? higherLevel : lowerLevel,
    secondLevel = i % 2 ? lowerLevel : higherLevel;
  let moves = 0;
  // Paired seeds swap the two bot strengths; actual hidden cards never enter either search.
  while (!state.outcome && moves < limit) {
    const view = projectState(state, state.side),
      level = state.side === "white" ? firstLevel : secondLevel,
      result = chooseAction(view, level, seed + moves * 321, {
        timeLimitMs: Infinity,
        nodeLimit,
      });
    if (!result.action) throw new Error("Missing legal action");
    const before = JSON.stringify(state);
    const { state: next, events } = applyCommand(state, result.action);
    if (JSON.stringify(state) !== before || !validateState(next))
      throw new Error("Invalid or mutable transition");
    for (const event of events)
      if (event.type === "card")
        cards[event.cardType!] = (cards[event.cardType!] ?? 0) + 1;
    state = next;
    totalNodes += result.nodes;
    moves++;
  }
  rows.push({
    game: i + 1,
    seed: 74000 + Math.floor(i / 2),
    whiteLevel: firstLevel,
    blackLevel: secondLevel,
    plies: state.turnSerial,
    winner: state.outcome?.winner ?? null,
    reason: state.outcome?.reason ?? "censored-ply-limit",
    remaining: state.pieces.length,
  });
  console.log(JSON.stringify(rows.at(-1)));
}
console.log(
  JSON.stringify(
    {
      summary: {
        games: count,
        finished: rows.filter((r) => r.reason !== "censored-ply-limit").length,
        censored: rows.filter((r) => r.reason === "censored-ply-limit").length,
        white: rows.filter((r) => r.winner === "white").length,
        black: rows.filter((r) => r.winner === "black").length,
        draws: rows.filter(
          (r) => r.winner === null && r.reason !== "censored-ply-limit",
        ).length,
        totalNodes,
        cards,
      },
      games: rows,
    },
    null,
    2,
  ),
);
