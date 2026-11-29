import type { Action, GameState } from '../core'

export type BoardTargetKind = 'move' | 'capture' | 'ability'

/** Classify the supplied legal command, not merely the destination's occupant:
 * Sweep/Ram displace, Rotation/Cover exchange; Raid captures off its landing. */
export function boardTargetKinds(state: GameState, actions: readonly Action[]): Readonly<Record<string, BoardTargetKind>> {
  const targets: Record<string, BoardTargetKind> = {}
  const rank = { move: 0, ability: 1, capture: 2 }
  for (const action of actions) {
    const actor = state.pieces.find(piece => piece.id === action.pieceId)
    const destination = action.to ?? state.pieces.find(piece => piece.id === action.targetId)?.square
    if (!actor || !destination) continue
    const captures = action.type === 'ability' ? actor.type === 'knight' || actor.type === 'bishop'
      : state.pieces.some(piece => piece.square === destination && piece.side !== actor.side)
        || (actor.type === 'pawn' && state.enPassant?.target === destination && state.enPassant.availableTo === actor.side)
    const kind = captures ? 'capture' : action.type === 'ability' ? 'ability' : 'move'
    // Activation can offer an ordinary capture and a displacement on the same
    // square; the choice dialog still decides the action, but do not hide a capture.
    if (!(destination in targets) || rank[kind] > rank[targets[destination]]) targets[destination] = kind
  }
  return targets
}
