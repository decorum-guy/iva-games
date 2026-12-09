/** Coordinates run from a1 = 0 to h8 = 63. Positive pieces are White. */
export type Side = 'white' | 'black'
export const Pawn = 1,
  Knight = 2,
  Bishop = 3,
  Rook = 4,
  Queen = 5,
  King = 6
export const promotions = [Queen, Rook, Bishop, Knight] as const
export interface Position {
  board: number[]
  turn: Side
  castle: number
  ep: number
  quiet: number
}
export interface Move {
  from: number
  to: number
  promotion?: number
}
export const opposite = (side: Side): Side => (side === 'white' ? 'black' : 'white')
export const sign = (side: Side) => (side === 'white' ? 1 : -1)
export const file = (s: number) => s % 8
export const rank = (s: number) => Math.floor(s / 8)
export const name = (s: number) => String.fromCharCode(97 + file(s)) + (rank(s) + 1)
export const square = (s: string) => s.charCodeAt(0) - 97 + (Number(s[1]) - 1) * 8
export const notation = (m: Move) => name(m.from) + name(m.to) + (m.promotion ? ' pnbrqk'[m.promotion] : '')
export function initialPosition(): Position {
  const back = [Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook]
  return {
    board: [
      ...back,
      ...Array(8).fill(Pawn),
      ...Array(32).fill(0),
      ...Array(8).fill(-Pawn),
      ...back.map((p) => -p),
    ],
    turn: 'white',
    castle: 15,
    ep: -1,
    quiet: 0,
  }
}
const cross = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const diagonal = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]
const kingSteps = [...cross, ...diagonal]
const knightSteps = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1],
]
function step(s: number, x: number, y: number) {
  const f = file(s) + x,
    r = rank(s) + y
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1
}
export function reach(board: number[], origin: number): number[] {
  const piece = board[origin],
    kind = Math.abs(piece),
    result: number[] = []
  if (!piece) return result
  const dirs =
    kind === Pawn
      ? [
          [-1, Math.sign(piece)],
          [1, Math.sign(piece)],
        ]
      : kind === Knight
        ? knightSteps
        : kind === Bishop
          ? diagonal
          : kind === Rook
            ? cross
            : kingSteps
  const slides = kind === Bishop || kind === Rook || kind === Queen
  for (const [dx, dy] of dirs) {
    for (let to = step(origin, dx, dy); to >= 0; to = step(to, dx, dy)) {
      result.push(to)
      if (!slides || board[to]) break
    }
  }
  return result
}
export function attacked(board: number[], target: number, by: Side): boolean {
  const color = sign(by)
  for (const [dx, dy] of knightSteps) {
    const s = step(target, dx, dy)
    if (s >= 0 && board[s] === color * Knight) return true
  }
  for (const [dx, dy] of kingSteps) {
    let n = 1
    for (let s = step(target, dx, dy); s >= 0; s = step(s, dx, dy), n++) {
      const p = board[s]
      if (!p) continue
      if (p * color > 0) {
        const k = Math.abs(p),
          slant = dx !== 0 && dy !== 0
        if (
          k === Queen ||
          k === (slant ? Bishop : Rook) ||
          (n === 1 && (k === King || (k === Pawn && slant && dy === -color)))
        )
          return true
      }
      break
    }
  }
  return false
}
export function checked(pos: Position, side = pos.turn) {
  const king = pos.board.indexOf(sign(side) * King)
  return king < 0 || attacked(pos.board, king, opposite(side))
}
const rookRights: Record<number, number> = { 0: 2, 7: 1, 56: 8, 63: 4 }
export function play(pos: Position, move: Move): Position {
  const { from, to, promotion } = move,
    board = pos.board.slice(),
    piece = board[from],
    kind = Math.abs(piece),
    taken = board[to],
    dir = Math.sign(piece)
  board[from] = 0
  board[to] = promotion ? promotion * dir : piece
  if (kind === Pawn && to === pos.ep && !taken && file(from) !== file(to)) board[to - 8 * dir] = 0
  let castle = pos.castle
  if (kind === King) {
    castle &= dir > 0 ? ~3 : ~12
    if (Math.abs(to - from) === 2) {
      const corner = to > from ? from + 3 : from - 4
      board[(from + to) / 2] = board[corner]
      board[corner] = 0
    }
  }
  if (kind === Rook) castle &= ~(rookRights[from] ?? 0)
  if (Math.abs(taken) === Rook) castle &= ~(rookRights[to] ?? 0)
  return {
    board,
    turn: opposite(pos.turn),
    castle,
    ep: kind === Pawn && Math.abs(to - from) === 16 ? (from + to) / 2 : -1,
    quiet: kind === Pawn || taken ? 0 : pos.quiet + 1,
  }
}
export function pseudo(pos: Position, royal = true): Move[] {
  const side = pos.turn,
    color = sign(side),
    board = pos.board,
    moves: Move[] = []
  function append(from: number, to: number) {
    if (Math.abs(board[from]) === Pawn && (rank(to) === 0 || rank(to) === 7)) {
      for (const promotion of promotions) moves.push({ from, to, promotion })
    } else moves.push({ from, to })
  }
  for (let from = 0; from < 64; from++) {
    const p = board[from]
    if (p * color <= 0) continue
    const kind = Math.abs(p)
    if (kind === Pawn) {
      const one = from + 8 * color
      if (one >= 0 && one < 64 && !board[one]) {
        append(from, one)
        if (rank(from) === (color > 0 ? 1 : 6) && !board[one + 8 * color]) append(from, one + 8 * color)
      }
    }
    for (const to of reach(board, from)) {
      const target = board[to]
      if (target * color > 0 || (royal && Math.abs(target) === King)) continue
      if (kind === Pawn && !target && (to !== pos.ep || board[to - 8 * color] !== -color * Pawn)) continue
      append(from, to)
    }
    const home = color > 0 ? 4 : 60
    if (kind !== King || from !== home || (royal && checked(pos))) continue
    for (const d of [1, -1]) {
      const right = (color > 0 ? 1 : 4) * (d > 0 ? 1 : 2),
        corner = home + (d > 0 ? 3 : -4)
      if (
        !(pos.castle & right) ||
        board[corner] !== color * Rook ||
        board[home + d] ||
        board[home + 2 * d] ||
        (d < 0 && board[home - 3])
      )
        continue
      if (royal && checked(play(pos, { from, to: home + d }), side)) continue
      append(from, home + 2 * d)
    }
  }
  return moves
}
export const legalMoves = (pos: Position) => pseudo(pos).filter((move) => !checked(play(pos, move), pos.turn))
export function boardKey(pos: Position): string {
  const ep =
    pos.ep >= 0 &&
    legalMoves(pos).some(
      (m) => m.to === pos.ep && Math.abs(pos.board[m.from]) === Pawn && file(m.from) !== file(m.to),
    )
      ? pos.ep
      : -1
  return pos.board.map((p) => 'kqrbnp.PNBRQK'[p + 6]).join('') + '/' + pos.turn[0] + pos.castle + '/' + ep
}
export function sameMove(a: Move, b: Move) {
  return a.from === b.from && a.to === b.to && a.promotion === b.promotion
}
