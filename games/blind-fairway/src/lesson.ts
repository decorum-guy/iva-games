import { choose, create, unit, type Action, type State } from './rules'

// Small public puzzles. Never clone the live match, inspect an opponent's hand
// or submit a lesson command to a room. The match engine resolves every move.
const zero = () => 0
export function puzzle(stage: number) {
  const state = create(['A', 'B'], zero)
  const [ours, theirs] = state.players
  state.turn = 5
  state.phase = stage === 0 ? 'choice' : 'play'
  ours.salt = stage === 1 ? 2 : 0
  ours.hand = stage === 1 ? [0, 2] : [2]
  ours.deck = [1, 0]
  theirs.hp = stage === 2 ? 4 : 2
  // Only one lane is open. It changes between challenges.
  const gap = [1, 3, 0][stage]
  theirs.row = theirs.row.map((_, i) => (i === gap ? null : { ...unit(i === 2 ? 1 : 0), fresh: false }))
  if (stage === 2) ours.row[2] = { ...unit(5), fresh: false }
  state.log = []
  return state
}

export function attempt(state: State, move: Action) {
  const next = structuredClone(state)
  return choose(next, 0, move, zero) ? next : state
}
