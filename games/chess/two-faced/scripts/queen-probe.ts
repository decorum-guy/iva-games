import { King, Queen, notation } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { advance, apply, create, moves } from '../src/core/rules.ts'
import type { State } from '../src/core/rules.ts'
import { searchTwoFaced } from '../src/core/engine.ts'

type Game = { series: string, pair: number, leg: number, outcome: string, reason: string, tape: { move: Move }[] }
const line = (m: Move, rotate: boolean) => notation(rotate ? { ...m, from: m.from ^ 63, to: m.to ^ 63 } : m)

function immediateMates(state: State) {
  return moves(state).filter(move => advance(state, move).end?.reason === 'checkmate')
}

function strongSearch(state: State, policy: 'balanced' | 'activity') {
  return searchTwoFaced(state, 10, { maxDepth: 5, policy, seed: 126210,
    nodeLimit: 8192, timeLimitMs: Infinity, now: () => 0 })
}
const policies = ['balanced', 'activity'] as const
function continuePosition(initial: State, horizon: number) {
  return policies.map(policy => {
    let state = initial
    const decisions = []
    for (let i = 0; i < horizon && !state.end; i++) {
      const { action, diagnostics } = strongSearch(state, policy)
      if (!action) throw Error('Missing continuation')
      decisions.push({ move: notation(action), depth: diagnostics.depth })
      state = advance(state, action)
    }
    return { policy, decisions, winner: state.end?.winner, reason: state.end?.reason ?? 'horizon' }
  })
}

// Post-hoc diagnostic. Restrict the family to actual queen d6-c7 endings (or
// the colour rotation). Search available replies without altering the rules.
export function probeQueenFinishes(games: Game[]) {
  const cases = []
  for (const game of games) {
    if (game.reason !== 'checkmate' || game.tape.length < 4) continue
    const rotated = game.outcome === 'black'
    const mate = game.tape.at(-1)!.move
    if (line(mate, rotated) !== 'd6c7') continue
    let pos = create()
    const history = [pos]
    for (const { move } of game.tape) {
      pos = apply(pos, { kind: 'move', move })
      history.push(pos)
    }
    const beforeMate = history.at(-2)!
    if (Math.abs(beforeMate.position.board[mate.from]) !== Queen) continue
    const defender = history.at(-3)!
    const responses = moves(defender)
    const escapes = new Set(responses.filter(reply => !immediateMates(advance(defender, reply)).length).map(notation))
    const searches = []
    for (const policy of policies) {
      const result = strongSearch(defender, policy)
      if (!result.action) throw Error('Missing defensive action')
      searches.push({ policy, reply: notation(result.action), avoidsMateInOne: escapes.has(notation(result.action)),
        depth: result.diagnostics.depth, nodes: result.diagnostics.nodes })
    }
    const earlierSearches = continuePosition(history.at(-5)!, 6)
    // If both policies still lose, test the preceding two full moves as well.
    const distantSearches = earlierSearches.every(result => result.reason === 'checkmate') && history.length >= 9
      ? continuePosition(history.at(-9)!, 10) : []
    cases.push({ series: game.series, pair: game.pair, leg: game.leg, ply: game.tape.length,
      originalLine: game.tape.map(t => notation(t.move)), originalDefense: notation(game.tape.at(-2)!.move),
      kingSquare: defender.position.board.indexOf(defender.position.turn === 'white' ? King : -King),
      legalResponses: responses.length, escapes: [...escapes], searches, earlierSearches, distantSearches })
  }
  return cases
}
