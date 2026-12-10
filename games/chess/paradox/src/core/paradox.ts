import {
  King,
  Pawn,
  attacked,
  file,
  initialPosition,
  opposite,
  play,
  pseudo,
  rank,
  sign,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export const VERSION = 'paradox-v1'
export type Pair = [number, number]
export type Order = ({ kind: 'move' } & Move) | { kind: 'split'; from: number; to: number; twin: number }
export type Command = Order | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type End = {
  winner: Side | null
  reason: 'mate' | 'stalemate' | 'kings' | 'repeat' | 'quiet' | 'agreement' | 'resign'
}
export type Coin = { role: 'attacker' | 'defender'; kept: number; gone: number }
export type Entry = { order: Order; piece: number; captured: number; coins: Coin[] }
export type Layout = { position: Position; pairs: Pair[] }
export type State = Layout & {
  version: typeof VERSION
  history: Entry[]
  counts: Record<string, number>
  end: End | null
  drawOffer: Side | null
}
type Outcome = Layout & { entry: Entry }
const onBoard = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) < 64
const findPair = (pairs: Pair[], at: number) => pairs.find((pair) => pair.includes(at))

export function inCheck(layout: Layout, side = layout.position.turn) {
  const pos = layout.position
  const king = pos.board.indexOf(sign(side) * King)
  if (king < 0) return true
  const board = pos.board.slice()
  // The sentinel occupies the ray while contributing no attack of its own.
  for (const [a, b] of layout.pairs) board[a] = board[b] = 7
  return attacked(board, king, opposite(side))
}

function resolve(layout: Layout, order: Order, nextCoin: () => boolean): Outcome {
  const { position: pos } = layout
  const board = pos.board.slice(),
    piece = board[order.from]
  const actor = pos.turn,
    target = board[order.to]
  let pairs = layout.pairs.map(([a, b]): Pair => [a, b])
  const entry: Entry = { order, piece, captured: 0, coins: [] }
  const moving = findPair(pairs, order.from),
    defending = findPair(pairs, order.to)
  function collapse(pair: Pair, here: number, role: Coin['role']) {
    const other = pair[0] === here ? pair[1] : pair[0]
    const active = nextCoin(),
      kept = active ? here : other,
      gone = active ? other : here
    pairs = pairs.filter((candidate) => candidate !== pair)
    board[gone] = 0
    entry.coins.push({ role, kept, gone })
    return active
  }
  if (order.kind === 'split') {
    const next = play(pos, order)
    next.board[order.twin] = piece
    next.ep = -1
    pairs.push([order.to, order.twin])
    return { position: next, pairs, entry }
  }
  if (moving && (target || order.promotion)) {
    if (!collapse(moving, order.from, 'attacker'))
      return {
        position: {
          ...pos,
          board,
          ep: -1,
          turn: opposite(actor),
          quiet: Math.abs(piece) === Pawn ? 0 : pos.quiet + 1,
        },
        pairs,
        entry,
      }
  } else if (moving) {
    moving[moving[0] === order.from ? 0 : 1] = order.to
  }
  if (defending) collapse(defending, order.to, 'defender')
  const epCapture =
    !target && Math.abs(piece) === Pawn && pos.ep === order.to && file(order.from) !== file(order.to)
  entry.captured = epCapture ? board[order.to - sign(actor) * 8] : board[order.to]
  const next = play({ ...pos, board }, order)
  if (moving) next.ep = -1
  return { position: next, pairs, entry }
}

/** Weights of the at most three leaves are 1, 1/2 or 1/4. No randomness is consumed here. */
export function outcomes(layout: Layout, order: Order): Outcome[] {
  const yes = resolve(layout, order, () => true)
  if (!yes.entry.coins.length) return [yes]
  const no = resolve(layout, order, () => false)
  if (yes.entry.coins.length === 1) return [yes, no]
  let first = true
  const escapes = resolve(layout, order, () => {
    const result = first
    first = false
    return result
  })
  return [yes, escapes, no]
}
const safe = (layout: Layout, order: Order) =>
  outcomes(layout, order).every((result) => !inCheck(result, layout.position.turn))
export function orders(layout: Layout): Order[] {
  const pos = layout.position,
    actor = pos.turn,
    color = sign(actor)
  const splitRoom = layout.pairs.filter(([at]) => pos.board[at] * color > 0).length < 2
  const options: Order[] = [],
    quiet = new Map<number, number[]>()
  for (const move of pseudo(pos, false)) {
    const { from, to } = move,
      piece = Math.abs(pos.board[from]),
      victim = pos.board[to]
    if (Math.abs(victim) === King) continue
    const moving = findPair(layout.pairs, from)
    if (
      piece === Pawn &&
      moving &&
      ((to === pos.ep && !victim && file(from) !== file(to)) || Math.abs(to - from) === 16)
    )
      continue
    if (piece === King && Math.abs(to - from) === 2) {
      const halfway = (from + to) / 2,
        corner = from + (to > from ? 3 : -4)
      if (
        findPair(layout.pairs, corner) ||
        inCheck(layout, actor) ||
        inCheck({ ...layout, position: play(pos, { from, to: halfway }) }, actor)
      )
        continue
    }
    const order: Order = { kind: 'move', ...move }
    if (safe(layout, order)) options.push(order)
    if (
      !splitRoom ||
      moving ||
      piece === King ||
      victim ||
      move.promotion ||
      (piece === Pawn && file(from) !== file(to))
    )
      continue
    const cells = quiet.get(from) ?? []
    cells.push(to)
    quiet.set(from, cells)
  }
  for (const [from, cells] of quiet)
    for (let i = 0; i < cells.length; i++)
      for (const second of cells.slice(i + 1)) {
        const order: Order = {
          kind: 'split',
          from,
          to: Math.min(cells[i], second),
          twin: Math.max(cells[i], second),
        }
        if (safe(layout, order)) options.push(order)
      }
  return options
}
export function key(layout: Layout) {
  const p = layout.position
  let ep = -1
  if (p.ep >= 0) {
    for (const from of [p.ep - sign(p.turn) * 8 - 1, p.ep - sign(p.turn) * 8 + 1]) {
      if (
        onBoard(from) &&
        Math.abs(file(from) - file(p.ep)) === 1 &&
        p.board[from] === sign(p.turn) * Pawn &&
        !findPair(layout.pairs, from) &&
        safe(layout, { kind: 'move', from, to: p.ep })
      ) {
        ep = p.ep
        break
      }
    }
  }
  const pairs = layout.pairs.map(([a, b]) => [Math.min(a, b), Math.max(a, b)].join('.')).sort()
  return (
    p.board.map((n) => 'kqrbnp.PNBRQK'[n + 6]).join('') +
    '/' +
    p.turn +
    '/' +
    p.castle +
    '/' +
    ep +
    '/' +
    pairs.join(',')
  )
}
export function create(position = initialPosition(), pairs: Pair[] = []): State {
  return {
    version: VERSION,
    position,
    pairs,
    history: [],
    counts: { [key({ position, pairs })]: 1 },
    end: null,
    drawOffer: null,
  }
}
export const sameOrder = (a: Order, b: Order) =>
  a.kind === b.kind &&
  a.from === b.from &&
  a.to === b.to &&
  (a.kind === 'split' && b.kind === 'split'
    ? a.twin === b.twin
    : a.kind === 'move' && b.kind === 'move' && a.promotion === b.promotion)
export function apply(
  state: State,
  action: Command,
  coin: () => boolean,
  actor = state.position.turn,
): State {
  if (state.end) throw Error('finished')
  if (action.kind === 'resign') return { ...state, end: { winner: opposite(actor), reason: 'resign' } }
  if (action.kind === 'offer-draw' && !state.drawOffer) return { ...state, drawOffer: actor }
  if (action.kind === 'accept-draw' && state.drawOffer === opposite(actor))
    return { ...state, end: { winner: null, reason: 'agreement' } }
  if (
    (action.kind !== 'move' && action.kind !== 'split') ||
    actor !== state.position.turn ||
    !orders(state).some((o) => sameOrder(o, action))
  )
    throw Error('illegalAction')
  const { position, pairs, entry } = resolve(state, action, coin),
    layout = { position, pairs }
  const id = key(layout),
    count = (state.counts[id] ?? 0) + 1
  let end: End | null = null
  if (!orders(layout).length)
    end = inCheck(layout) ? { winner: actor, reason: 'mate' } : { winner: null, reason: 'stalemate' }
  else if (position.board.filter(Boolean).length === 2) end = { winner: null, reason: 'kings' }
  else if (count >= 3) end = { winner: null, reason: 'repeat' }
  else if (position.quiet >= 100) end = { winner: null, reason: 'quiet' }
  return {
    ...state,
    position,
    pairs,
    counts: { ...state.counts, [id]: count },
    history: [...state.history, entry],
    end,
    drawOffer: state.drawOffer === opposite(actor) ? null : state.drawOffer,
  }
}
export function replay(
  history: Entry[],
  through: number,
  start: Layout = { position: initialPosition(), pairs: [] },
): Layout {
  let layout = start
  for (const entry of history.slice(0, through)) {
    let n = 0
    layout = resolve(layout, entry.order, () => {
      const coin = entry.coins[n++]
      if (!coin) throw Error('missing committed coin')
      return coin.kept === (coin.role === 'attacker' ? entry.order.from : entry.order.to)
    })
  }
  return layout
}
export function valid(value: unknown): value is State {
  if (!value || typeof value !== 'object') return false
  const s = value as State,
    p = s.position
  return (
    s.version === VERSION &&
    !!p &&
    ['white', 'black'].includes(p.turn) &&
    Array.isArray(p.board) &&
    p.board.length === 64 &&
    p.board.every((n) => Number.isInteger(n) && Math.abs(n) <= King) &&
    p.board.includes(King) &&
    p.board.includes(-King) &&
    Array.isArray(s.pairs) &&
    s.pairs.length <= 4 &&
    s.pairs.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every(onBoard) &&
        p.board[pair[0]] !== 0 &&
        Math.abs(p.board[pair[0]]) !== King &&
        p.board[pair[0]] === p.board[pair[1]],
    ) &&
    new Set(s.pairs.flat()).size === 2 * s.pairs.length &&
    Number.isInteger(p.quiet) &&
    Number.isInteger(p.castle) &&
    Array.isArray(s.history) &&
    !!s.counts &&
    typeof s.counts === 'object'
  )
}
export function textOrder(order: Order) {
  const coord = (at: number) => String.fromCharCode(97 + file(at)) + (rank(at) + 1)
  return (
    coord(order.from) + ' → ' + coord(order.to) + (order.kind === 'split' ? ' / ' + coord(order.twin) : '')
  )
}
