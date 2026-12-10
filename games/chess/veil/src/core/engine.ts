import { King, Pawn, attacked, file, play, rank, reach, sign, opposite } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { areas, mapPosition, moves } from './veil.ts'
import type { Command, View } from './veil.ts'

const value = [0, 1, 3.1, 3.3, 5, 9, 100]
export function seeded(seed: number) {
  let n = seed >>> 0
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0
    return n / 4294967296
  }
}
export function chooseMove(view: View, level: number, seed: number): Move | undefined {
  const pos = mapPosition(view), color = sign(view.viewer)
  const policy = seeded(seed)
  const remembered = view.memory.findIndex(cell => cell?.piece === -color * King)
  const orientation = (square: number) => color > 0 ? square : square ^ 56
  const index = (move: Move) => orientation(move.from) * 1024 + orientation(move.to) * 8 + (move.promotion ?? 0)
  let score = -Infinity, choice: Move | undefined
  for (const move of moves(view).sort((a, b) => index(a) - index(b))) {
    const type = Math.abs(pos.board[move.from]), target = Math.abs(pos.board[move.to])
    const next = play(pos, move)
    const king = next.board.indexOf(color * King)
    const pressure = reach(next.board, move.to)
    const clear = pressure.reduce((count, sq) => count + Number(view.board[sq] === null), 0)
    const advancement = color * (rank(move.to) - rank(move.from))
    const center = 7 - Math.abs(3.5 - file(move.to)) - Math.abs(3.5 - rank(move.to))
    const nearKing = remembered < 0 ? 0 : 7 - Math.max(Math.abs(file(move.to) - file(remembered)), Math.abs(rank(move.to) - rank(remembered)))
    const threatened = attacked(next.board, move.to, opposite(view.viewer))
    const kingThreat = king >= 0 && attacked(next.board, king, opposite(view.viewer))
    const stopRisk = type === Pawn && file(move.from) === file(move.to) && view.memory[move.to]?.piece
    const assessment = target === King ? 10000 : value[target] * (3 + level)
      + (move.promotion ? value[move.promotion] * 2 : 0)
      + advancement * 1.1 + center * 0.6 + nearKing * 0.55 + clear * 0.32
      - (threatened ? value[type] * level / 9 : 0) - (kingThreat ? 3 * level : 0)
      - (type === King ? 3 : 0) - (stopRisk ? 0.3 : 0)
      + policy() * (16 - level * 1.3)
    if (assessment > score) { score = assessment; choice = move }
  }
  return choice
}

export function choose(view: View, level: number, seed: number): Command | undefined {
  if (view.end || view.viewer !== view.turn) return undefined
  const move = chooseMove(view, level, seed)
  if (move && Math.abs(view.board[move.to] ?? 0) === King) return { kind: 'move', move }
  if (view.charges > 0 && view.scout === null && (!move || view.ply >= 4)) {
    const random = seeded(seed ^ 0x96536a)
    const threshold = 15 - level * 0.62 - (view.charges === 2 ? 2 : 0)
    let best = move ? threshold + 3 * random() : -Infinity
    let center = -1
    for (let i = 0; i < 64; i++) {
      const s = view.viewer === 'white' ? i : i ^ 56
      const score = areas[s].reduce((sum, cell) => {
        if (view.board[cell] !== null) return sum
        const seen = view.memory[cell]
        return sum + 1 + (seen ? (seen.piece && Math.abs(seen.piece) === King ? 3 : 1)
          * Math.max(0.35, 1 - (view.ply - seen.ply) / 20) : 0)
      }, 0) + random() * 0.8
      if (score > best) { best = score; center = s }
    }
    if (center !== -1) return { kind: 'scout', center }
  }
  return move && { kind: 'move', move }
}
