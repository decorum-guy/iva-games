import { apply, moves, type State } from '../core/rules'

// Use the resolved contract, including check and mate precedence, for both players' previews.
export function instantReplies(state: State) {
  if (state.queue === null || state.end) return []
  return moves(state).filter(move => {
    if (move.to !== state.queue) return false
    const event = apply(state, {kind:'move', move}, state.position.turn).history.at(-1)
    return event?.instant && event.signed.includes(move.to)
  })
}
