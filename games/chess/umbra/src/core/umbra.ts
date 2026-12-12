import {
  King,
  Pawn,
  Rook,
  attacked,
  file,
  initialPosition,
  name,
  opposite,
  play,
  pseudo,
  sameMove,
  sign,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'
export const VERSION = 'umbra-v1'
export type Layer = 0 | 1
export const other = (layer: Layer): Layer => (layer === 0 ? 1 : 0)
export const slot = (layer: Layer, at: number) => layer * 64 + at
export type Order = { kind: 'shift'; layer: Layer; from: number } | (Move & { kind: 'move'; layer: Layer })
export type Command = Order | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type Layout = { position: Position; shadow: number[]; anchors: number[]; epLayer: Layer }
type End = {
  winner: Side | null
  reason: 'mate' | 'stalemate' | 'kings' | 'repeat' | 'quiet' | 'resign' | 'agreement'
}
export type Entry = { order: Order; piece: number; captured: number; sealed: boolean; freed: boolean }
export type State = Layout & {
  version: typeof VERSION
  history: Entry[]
  end: End | null
  counts: Record<string, number>
  drawOffer: Side | null
}
export const board = (s: Layout, layer: Layer) => (layer === 0 ? s.position.board : s.shadow)
/** Capture from a legal order on its own layer, including en passant. */
export function capturedBy(s: Layout, order: Order): number {
  if (order.kind === 'shift') return 0
  const field = board(s, order.layer)
  const piece = field[order.from]
  return field[order.to] ||
    (Math.abs(piece) === Pawn && file(order.from) !== file(order.to) ? -Math.sign(piece) * Pawn : 0)
}
const inLayer = (s: Layout, layer: Layer): Position => ({
  ...s.position,
  board: board(s, layer),
  castle: layer === 0 ? s.position.castle : 0,
  ep: layer === s.epLayer ? s.position.ep : -1,
})
export function inCheck(s: Layout, side = s.position.turn) {
  for (const layer of [0, 1] as const) {
    const field = board(s, layer),
      king = field.indexOf(sign(side) * King)
    if (king >= 0) return attacked(field, king, opposite(side))
  }
  return true
}
const corners: Record<number, number> = { 0: 2, 7: 1, 56: 8, 63: 4 }
export function resolve(s: Layout, o: Order): Layout {
  const pos = s.position,
    from = board(s, o.layer),
    piece = from[o.from]
  const source = slot(o.layer, o.from)
  if (o.kind === 'shift') {
    const top = pos.board.slice(),
      shadow = s.shadow.slice()
    const departure = o.layer === 0 ? top : shadow,
      arrival = o.layer === 0 ? shadow : top
    departure[o.from] = 0
    arrival[o.from] = piece
    let castle = pos.castle
    if (Math.abs(piece) === King) castle &= piece > 0 ? ~3 : ~12
    if (o.layer === 0 && Math.abs(piece) === Rook) castle &= ~(corners[o.from] ?? 0)
    return {
      position: { ...pos, board: top, castle, ep: -1, quiet: pos.quiet + 1, turn: opposite(pos.turn) },
      shadow,
      anchors: [...s.anchors, slot(other(o.layer), o.from)],
      epLayer: 0,
    }
  }
  const moved = play(inLayer(s, o.layer), o)
  const removed = new Set([source, slot(o.layer, o.to)])
  if (
    Math.abs(piece) === Pawn &&
    o.to === pos.ep &&
    o.layer === s.epLayer &&
    !from[o.to] &&
    file(o.from) !== file(o.to)
  )
    removed.add(slot(o.layer, o.to - 8 * Math.sign(piece)))
  if (Math.abs(piece) === King && Math.abs(o.to - o.from) === 2)
    removed.add(slot(o.layer, o.from + (o.to > o.from ? 3 : -4)))
  return {
    position: {
      ...moved,
      board: o.layer === 0 ? moved.board : pos.board,
      castle: o.layer === 0 ? moved.castle : pos.castle,
    },
    shadow: o.layer === 1 ? moved.board : s.shadow,
    anchors: s.anchors.filter((a) => !removed.has(a)),
    epLayer: moved.ep >= 0 ? o.layer : 0,
  }
}
export function orders(s: Layout): Order[] {
  const side = s.position.turn,
    result: Order[] = []
  for (const layer of [0, 1] as const) {
    const p = inLayer(s, layer)
    for (const move of pseudo(p)) result.push({ kind: 'move', layer, ...move })
    for (let at = 0; at < 64; at++)
      if (p.board[at] * sign(side) > 0 && !board(s, other(layer))[at] && !s.anchors.includes(slot(layer, at)))
        result.push({ kind: 'shift', layer, from: at })
  }
  return result.filter((o) => !inCheck(resolve(s, o), side))
}
export function key(s: Layout) {
  const pos = s.position
  const ep =
    pos.ep >= 0 &&
    orders(s).some(
      (o) =>
        o.kind === 'move' &&
        o.layer === s.epLayer &&
        o.to === pos.ep &&
        Math.abs(board(s, o.layer)[o.from]) === Pawn &&
        file(o.from) !== file(o.to),
    )
      ? slot(s.epLayer, pos.ep)
      : -1
  // Pawns cannot return to their starting rank by a board move. A pawn there
  // necessarily retains its double step, regardless of earlier layer changes.
  return (
    [pos.board, s.shadow].map((b) => b.map((n) => 'kqrbnp.PNBRQK'[n + 6]).join('')).join('/') +
    '/' +
    pos.turn +
    '/' +
    pos.castle +
    '/' +
    ep +
    '/' +
    [...s.anchors].sort((a, b) => a - b).join(',')
  )
}
export function ending(s: Layout, count: number): End | null {
  if (!orders(s).length)
    return inCheck(s)
      ? { winner: opposite(s.position.turn), reason: 'mate' }
      : { winner: null, reason: 'stalemate' }
  if (s.position.board.filter(Boolean).length + s.shadow.filter(Boolean).length === 2)
    return { winner: null, reason: 'kings' }
  if (count >= 3) return { winner: null, reason: 'repeat' }
  if (s.position.quiet >= 100) return { winner: null, reason: 'quiet' }
  return null
}
export function create(
  position = initialPosition(),
  shadow = Array<number>(64).fill(0),
  anchors: number[] = [],
): State {
  const layout: Layout = { position, shadow, anchors, epLayer: 0 }
  return {
    ...layout,
    version: VERSION,
    history: [],
    counts: { [key(layout)]: 1 },
    end: ending(layout, 1),
    drawOffer: null,
  }
}
const same = (a: Order, b: Order) =>
  a.layer === b.layer &&
  a.from === b.from &&
  (a.kind === 'shift' ? b.kind === 'shift' : b.kind === 'move' && sameMove(a, b))
export function apply(s: State, cmd: Command, side = s.position.turn): State {
  if (s.end) throw Error('finished')
  if (cmd.kind === 'resign') return { ...s, end: { winner: opposite(side), reason: 'resign' } }
  if (cmd.kind === 'offer-draw' && !s.drawOffer) return { ...s, drawOffer: side }
  if (cmd.kind === 'accept-draw' && s.drawOffer === opposite(side))
    return { ...s, end: { winner: null, reason: 'agreement' } }
  if (
    (cmd.kind !== 'shift' && cmd.kind !== 'move') ||
    side !== s.position.turn ||
    !orders(s).some((o) => same(o, cmd))
  )
    throw Error('illegalAction')
  const layout = resolve(s, cmd),
    id = key(layout),
    count = (s.counts[id] ?? 0) + 1
  const field = board(s, cmd.layer),
    piece = field[cmd.from],
    peer = board(s, other(cmd.layer))
  const captured = capturedBy(s, cmd)
  const entry: Entry = {
    order: cmd,
    piece,
    captured,
    sealed:
      cmd.kind === 'move' && peer[cmd.to] * piece < 0 && !s.anchors.includes(slot(other(cmd.layer), cmd.to)),
    freed: cmd.kind === 'move' && s.anchors.includes(slot(cmd.layer, cmd.from)),
  }
  return {
    ...s,
    ...layout,
    history: [...s.history, entry],
    counts: { ...s.counts, [id]: count },
    end: ending(layout, count),
    drawOffer: s.drawOffer === opposite(side) ? null : s.drawOffer,
  }
}
export function valid(x: unknown): x is State {
  if (!x || typeof x !== 'object') return false
  const s = x as State,
    p = s.position
  if (s.version !== VERSION || !p || !['white', 'black'].includes(p.turn) || ![0, 1].includes(s.epLayer))
    return false
  if (
    ![p.board, s.shadow].every(
      (b) =>
        Array.isArray(b) && b.length === 64 && b.every((n) => Number.isInteger(n) && Math.abs(n) <= King),
    )
  )
    return false
  const both = [...p.board, ...s.shadow]
  return (
    [King, -King].every((k) => both.filter((n) => n === k).length === 1) &&
    Array.isArray(s.anchors) &&
    s.anchors.every((n) => Number.isInteger(n) && n >= 0 && n < 128 && !!both[n]) &&
    new Set(s.anchors).size === s.anchors.length &&
    typeof s.counts === 'object' &&
    !!s.counts &&
    Array.isArray(s.history) &&
    Number.isInteger(p.quiet) &&
    p.quiet >= 0 &&
    Number.isInteger(p.castle) &&
    p.castle >= 0 &&
    p.castle <= 15 &&
    Number.isInteger(p.ep) &&
    p.ep >= -1 &&
    p.ep < 64
  )
}
export const orderText = (o: Order) =>
  name(o.from) +
  (o.kind === 'shift'
    ? o.layer === 0
      ? ' ↓'
      : ' ↑'
    : '–' + name(o.to) + (o.promotion ? ' ' + ['', '', 'N', 'B', 'R', 'Q'][o.promotion] : ''))
