import assert from 'node:assert/strict'
import { file, rank } from '@chess-2/engine-sdk/geometry'
import { actions, actor, advance, apply, capture, initial, key, view } from '../src/rules'
import { choose } from '../src/engine'
import type { Action, Game } from '../src/types'

const [game, firstArg, pairsArg, budgetArg, limitArg] = process.argv.slice(2)
const first = Number(firstArg), pairs = Number(pairsArg), budget = Number(budgetArg), limit = Number(limitArg)
function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
}
const counts: Record<string, number> = {}
const add = (name: string, value = 1) => { counts[name] = (counts[name] ?? 0) + value }
for (let seed = first; seed < first + pairs; seed++) for (const swap of [0, 1]) {
  const opening = generator(seed * 523)
  const policy = [generator(seed * 7919), generator(seed * 7919 + 104729)]
  let state = initial(game as Game)
  const commands: Action[] = []
  let firstQueen: string | null = null
  let earlyQueen = false
  let claims = 0
  const recruits: Partial<Record<'white' | 'black', 'knight' | 'bishop'>> = {}
  while (!state.result && state.history.length < limit) {
    const side = actor(state), identity = (side === 'white' ? 0 : 1) ^ swap
    const legal = actions(state), ply = state.history.length
    let cmd: Action
    if (legal[0]?.kind !== 'recruit' && seed % 2 === 0 && ply < 4) {
      cmd = legal[Math.floor(opening() * legal.length)]
    } else {
      const result = choose(view(state, side), identity === 0 ? 3 : 4, {
        random: policy[identity], now: () => 0, nodeLimit: budget, timeLimitMs: 60000,
      })
      assert(result.command)
      cmd = result.command
      if (cmd.kind !== 'recruit') {
        add('searches'); add('depth' + result.diagnostics.depth); add('nodes', result.diagnostics.nodes)
      }
    }
    assert(legal.some(a => key(a) === key(cmd)))
    const before = state
    state = advance(state, cmd)
    commands.push(cmd)
    if (cmd.kind === 'recruit') {
      add('picks.' + cmd.origin)
      recruits[side] = Math.abs(before.position.board[cmd.origin]) === 2 ? 'knight' : 'bishop'
      continue
    }
    const event = state.history.at(-1)!
    const victim = capture(before.position, cmd)
    if (victim) add('taken.' + Math.abs(victim))
    if (Math.abs(victim) === 5 && !firstQueen) {
      firstQueen = side; earlyQueen = ply < 24
    }
    if (state.special.game === 'market' && before.special.game === 'market') {
      if (state.special.lead) { add('claims'); claims++ }
      if (before.special.lead && !state.result && !state.special.lead) add('cancelled')
      if (event.price !== undefined && Math.abs(victim) === 1 && event.price >= 5) add('expensivePawns')
    }
    if (state.special.game === 'seam') {
      if (event.row !== event.previousRow) add('rowChanges')
      const path = [cmd.from, ...(event.path ?? [])]
      if (path.some((at, i) => i > 0 && Math.abs(file(at) - file(path[i-1])) === 7)) {
        add('wraps'); add('wraps.' + Math.abs(event.piece))
      }
      if (event.check && rank(state.position.board.indexOf(side === 'white' ? -6 : 6)) === state.special.row) add('checksOnRow')
    }
    if (cmd.kind === 'reveal') { add('reveals.' + Math.abs(event.piece)); add('revealPly', ply + 1); if (event.check) add('revealChecks') }
  }
  let replay = initial(game as Game)
  for (const command of commands) replay = apply(replay, command, actor(replay))
  assert.deepEqual(replay, state)
  add('games'); add('plies', state.history.length)
  add(state.result?.winner ?? (state.result ? 'draw' : 'cutoff'))
  add('end.' + (state.result?.reason ?? 'cutoff'))
  if (state.result?.winner && firstQueen && earlyQueen) {
    add('earlyQueenDecisive'); if (state.result.winner === firstQueen) add('earlyQueenWinner')
  }
  if (recruits.white && recruits.black && recruits.white !== recruits.black) {
    add('mixed.' + (state.result?.winner ? recruits[state.result.winner] : state.result ? 'draw' : 'cutoff'))
  }
  if (claims > 1) add('multipleClaimGames')
}
process.stdout.write(JSON.stringify(counts))
