import { mkdirSync, writeFileSync } from 'node:fs'
import {
  applyMove,
  canClaimDraw,
  claimDraw,
  createGame,
  inCheck,
  legalMoves,
  network,
  validateState,
} from '../src/core'
import { search } from '../src/engine/search'
let randomState = 1
function random() {
  randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0
  return randomState / 4294967296
}
const rows: unknown[] = [],
  summary = {
    games: 0,
    whiteWins: 0,
    blackWins: 0,
    draws: 0,
    censored: 0,
    plies: 0,
    reconnections: 0,
    isolations: 0,
    illegal: 0,
    reasons: {} as Record<string, number>,
    strongWins: 0,
    weakWins: 0,
  }
for (const group of ['equal', 'strength'] as const)
  for (let pair = 0; pair < 8; pair++)
    for (let swap = 0; swap < 2; swap++) {
      const levels = group === 'equal' ? [2, 2] : swap ? [5, 1] : [1, 5]
      let s = createGame(),
        minWhite = 16,
        minBlack = 16,
        nodes = 0
      const streams = [(20261129 + pair * 2791) >>> 0, (20261129 + pair * 2791 + 100003) >>> 0]
      if (swap) streams.reverse()
      const commands = []
      while (!s.result && s.ply < 360) {
        const color = s.turn,
          before = network(s, color).connected.length,
          side = color === 'white' ? 0 : 1
        randomState = streams[side]
        const result = search(s, levels[side], {
          nodeLimit: group === 'equal' ? 36 : levels[side] === 1 ? 24 : 90,
          timeLimitMs: 100000,
          now: () => 0,
          random,
        })
        streams[side] = randomState
        nodes += result.diagnostics.nodes
        if (!result.action) throw Error('Missing action')
        if ('kind' in result.action) {
          if (!canClaimDraw(s)) throw Error('Invalid draw')
          s = claimDraw(s)
        } else {
          commands.push(result.action)
          s = applyMove(s, result.action)
        }
        if (!validateState(s) || inCheck(s, color)) throw Error('Invalid committed state')
        const after = network(s, color).connected.length
        if (after > before) summary.reconnections++
        if (after < before) summary.isolations++
        minWhite = Math.min(minWhite, network(s, 'white').connected.length)
        minBlack = Math.min(minBlack, network(s, 'black').connected.length)
        if (!s.result && !legalMoves(s).length) throw Error('Unreported terminal')
      }
      summary.games++
      summary.plies += s.ply
      if (s.result?.winner === 'white') summary.whiteWins++
      else if (s.result?.winner === 'black') summary.blackWins++
      else if (s.result) summary.draws++
      else summary.censored++
      const reason = s.result?.reason ?? '360-ply-censored'
      summary.reasons[reason] = (summary.reasons[reason] ?? 0) + 1
      if (group === 'strength' && s.result?.winner) {
        const winner = levels[s.result.winner === 'white' ? 0 : 1]
        if (winner === 5) summary.strongWins++
        else summary.weakWins++
      }
      rows.push({
        group,
        pair,
        swap,
        levels,
        plies: s.ply,
        result: s.result,
        minWhite,
        minBlack,
        nodes,
        commands,
      })
      process.stdout.write(
        JSON.stringify({ group, pair, swap, plies: s.ply, result: s.result }) + '\n',
      )
    }
mkdirSync('.qa/signal', { recursive: true })
writeFileSync(
  '.qa/signal/balance.json',
  JSON.stringify({ rulesVersion: 'signal@1', seed: 20261129, summary, rows }, null, 2),
)
process.stdout.write('SUMMARY ' + JSON.stringify(summary) + '\n')
