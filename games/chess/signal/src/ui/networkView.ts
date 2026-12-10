import type { GameState, Network, Piece } from '../core'
/** Show the selected unit's neighbors and one route to its king, not the whole graph. */
export function visibleEdges(s: GameState, p: Piece, net: Network): [string, string][] {
  const king = s.pieces.find((q) => q.color === p.color && q.kind === 'king')
  if (!king) return []
  const queue = [p.id],
    previous = new Map<string, string | null>([[p.id, null]])
  for (let i = 0; i < queue.length && !previous.has(king.id); i++)
    for (const [a, b] of net.edges) {
      const next = a === queue[i] ? b : b === queue[i] ? a : null
      if (next && !previous.has(next)) {
        previous.set(next, queue[i])
        queue.push(next)
      }
    }
  const path = new Set<string>()
  if (previous.has(king.id))
    for (let at: string | null = king.id; at; at = previous.get(at) ?? null) path.add(at)
  return net.edges.filter(([a, b]) => a === p.id || b === p.id || (path.has(a) && path.has(b)))
}
