import { checked, file, King, opposite, Pawn, play, Queen, rank, Rook, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export function seamRoutes(board: number[], from: number) {
  return [1, -1].map(direction => {
    const path: number[] = []
    for (let distance = 1; distance <= 7; distance++) {
      const to = rank(from) * 8 + ((file(from) + direction * distance + 8) % 8)
      path.push(to)
      if (board[to]) break
    }
    return path
  })
}

export function seamPath(board: number[], from: number, to: number) {
  let shortest: number[] | undefined
  for (const route of seamRoutes(board, from)) {
    const index = route.indexOf(to)
    if (index >= 0 && (!shortest || index + 1 < shortest.length)) shortest = route.slice(0, index + 1)
  }
  return shortest
}

export function rowAfter(pos: Position, move: Move, row: number | null) {
  return Math.abs(pos.board[move.from]) === Pawn && file(move.from) === file(move.to) ? rank(move.to) : row
}

export function seamCheck(pos: Position, row: number | null, side: Side) {
  if (checked(pos, side)) return true
  const king = pos.board.indexOf(sign(side) * King)
  if (row === null || rank(king) !== row) return false
  const enemy = sign(opposite(side))
  return seamRoutes(pos.board, king).some(path => {
    const blocker = pos.board[path[path.length - 1]]
    return blocker === enemy * Rook || blocker === enemy * Queen
  })
}

export function seamCandidates(pos: Position, row: number | null): Move[] {
  if (row === null) return []
  const moves: Move[] = []
  const side = sign(pos.turn)
  for (let from = row * 8; from < row * 8 + 8; from++) {
    if (![Queen, Rook].includes(pos.board[from] * side)) continue
    for (const to of new Set(seamRoutes(pos.board, from).flat())) {
      if (pos.board[to] * side <= 0 && Math.abs(pos.board[to]) !== King) moves.push({ from, to })
    }
  }
  return moves
}

export function safeSeamMove(pos: Position, move: Move, row: number | null) {
  if (Math.abs(pos.board[move.from]) === King && Math.abs(move.from - move.to) === 2) {
    const midway = play(pos, { from: move.from, to: (move.from + move.to) / 2 })
    if (seamCheck(pos, row, pos.turn) || seamCheck(midway, row, pos.turn)) return false
  }
  return !seamCheck(play(pos, move), rowAfter(pos, move, row), pos.turn)
}
