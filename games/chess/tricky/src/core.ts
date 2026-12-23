import { Chess, DEFAULT_POSITION, type Move } from 'chess.js'
export type Side = 'white' | 'black'
export type End = {
  winner: Side | null
  reason:
    | 'mate'
    | 'stalemate'
    | 'material'
    | 'five'
    | 'seventy'
    | 'three'
    | 'fifty'
    | 'agreed'
    | 'resign'
    | 'record'
}
export type State = {
  start: string
  position: { fen: string; turn: Side }
  moves: string[]
  seen: string[]
  offer: Side | null
  end: End | null
}
export type Command =
  | { kind: 'move'; uci: string }
  | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
  | { kind: 'claim'; uci?: string }
export const opposite = (who: Side): Side => (who === 'white' ? 'black' : 'white')
export const side = (c: string): Side => (c === 'w' ? 'white' : 'black')
export const code = (m: Move) => m.from + m.to + (m.promotion || '')
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
export function play(board: Chess, uci: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw Error('move')
  const m = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  if (code(m) !== uci) {
    board.undo()
    throw Error('promotion')
  }
  return m
}
function ending(board: Chess, seen: string[]): End | null {
  if (board.isCheckmate()) return { winner: opposite(side(board.turn())), reason: 'mate' }
  if (board.isStalemate()) return { winner: null, reason: 'stalemate' }
  if (board.isInsufficientMaterial()) return { winner: null, reason: 'material' }
  if (board.moveNumber() && Number(board.fen().split(' ')[4]) >= 150)
    return { winner: null, reason: 'seventy' }
  if (seen.filter((x) => x === seen.at(-1)).length >= 5) return { winner: null, reason: 'five' }
  return null
}
export function create(start = DEFAULT_POSITION): State {
  const board = new Chess(start),
    fen = board.fen(),
    seen = [key(fen)]
  return {
    start: fen,
    position: { fen, turn: side(board.turn()) },
    seen,
    moves: [],
    offer: null,
    end: ending(board, seen),
  }
}
export function valid(arg: unknown): arg is State {
  const s = arg as State
  if (
    !s ||
    typeof s.start !== 'string' ||
    typeof s.position?.fen !== 'string' ||
    !Array.isArray(s.moves) ||
    !Array.isArray(s.seen) ||
    s.seen.at(-1) !== key(s.position.fen)
  )
    return false
  try {
    const b = new Chess(s.position.fen)
    return (
      s.position.turn === side(b.turn()) &&
      s.moves.every((m) => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) &&
      s.seen.length <= 151 &&
      s.seen.length <= s.moves.length + 1 &&
      s.seen.every((f) => typeof f === 'string') &&
      [null, 'white', 'black'].includes(s.offer) &&
      (s.end === null ||
        ([
          'mate',
          'stalemate',
          'material',
          'five',
          'seventy',
          'three',
          'fifty',
          'agreed',
          'resign',
          'record',
        ].includes(s.end.reason) &&
          [null, 'white', 'black'].includes(s.end.winner)))
    )
  } catch {
    return false
  }
}
export function actions(s: State): Command[] {
  if (s.end) return []
  return new Chess(s.position.fen).moves({ verbose: true }).map((m) => ({ kind: 'move', uci: code(m) }))
}
export function claim(s: State, uci?: string): End | null {
  if (s.end) return null
  const b = new Chess(s.position.fen)
  if (uci) play(b, uci)
  const fen = b.fen()
  if (s.seen.filter((x) => x === key(fen)).length + (uci ? 1 : 0) >= 3)
    return { winner: null, reason: 'three' }
  if (+fen.split(' ')[4] >= 100) return { winner: null, reason: 'fifty' }
  return null
}
export function claimOptions(s: State) {
  if (s.end || claim(s) || (+s.position.fen.split(' ')[4] < 99 && s.seen.length === new Set(s.seen).size))
    return []
  return new Chess(s.position.fen)
    .moves({ verbose: true })
    .filter((m) => +m.after.split(' ')[4] >= 100 || s.seen.filter((x) => x === key(m.after)).length >= 2)
}
export function accepts(s: State, v: unknown, actor: Side): v is Command {
  if (s.end || !v || typeof v !== 'object' || Array.isArray(v)) return false
  const c = v as Command,
    count = Object.keys(c).length
  if (count === 1) {
    if (c.kind === 'resign') return true
    if (c.kind === 'offer-draw') return !s.offer && actor === s.position.turn
    if (c.kind === 'accept-draw') return s.offer === opposite(actor)
    if (c.kind === 'claim') return actor === s.position.turn && !!claim(s)
  }
  if (
    count !== 2 ||
    actor !== s.position.turn ||
    (c.kind !== 'move' && c.kind !== 'claim') ||
    typeof c.uci !== 'string'
  )
    return false
  try {
    if (c.kind === 'claim') return !!c.uci && !!claim(s, c.uci)
    play(new Chess(s.position.fen), c.uci)
    return true
  } catch {
    return false
  }
}
export function apply(s: State, c: Command, actor = s.position.turn): State {
  if (!accepts(s, c, actor)) throw Error('illegal')
  if (c.kind === 'resign') return { ...s, end: { winner: opposite(actor), reason: 'resign' } }
  if (c.kind === 'offer-draw') return { ...s, offer: actor }
  if (c.kind === 'accept-draw') return { ...s, end: { winner: null, reason: 'agreed' } }
  if (c.kind === 'claim') return { ...s, end: claim(s, c.uci) }
  if (c.kind !== 'move') throw Error('illegal')
  const board = new Chess(s.position.fen)
  play(board, c.uci)
  const fen = board.fen(),
    seen = (+fen.split(' ')[4] ? s.seen : []).concat(key(fen))
  return {
    ...s,
    position: { fen, turn: opposite(actor) },
    seen,
    moves: [...s.moves, c.uci],
    offer: s.offer === actor ? s.offer : null,
    end: ending(board, seen),
  }
}
export function timeline(s: State) {
  const board = new Chess(s.start)
  return s.moves.map((m) => play(board, m))
}
export const result = (s: State) =>
  !s.end ? '*' : !s.end.winner ? '1/2-1/2' : s.end.winner === 'white' ? '1-0' : '0-1'
export function exportGame(s: State) {
  if (!s.end) throw Error('unfinished')
  const b = new Chess(s.start)
  b.setHeader('Event', 'Tricky Chess')
  b.setHeader('Result', result(s))
  for (const m of s.moves) play(b, m)
  return b.pgn({ maxWidth: 80 })
}
export function importGame(text: string) {
  if (
    !text.trim() ||
    text.length > 1048576 ||
    (/^\s*\[Event /gm.test(text) && text.match(/^\s*\[Event /gm)!.length > 1)
  )
    throw Error('one game')
  const b = new Chess()
  b.loadPgn(text.trim())
  const header = b.getHeaders(),
    r = header.Result
  if (
    !['1-0', '0-1', '1/2-1/2'].includes(r) ||
    !b.history().length ||
    (header.Variant && !/^(standard|chess|normal)$/i.test(header.Variant))
  )
    throw Error('unfinished')
  const line = b.history({ verbose: true })
  let s = create(line[0].before)
  for (const m of line) s = apply(s, { kind: 'move', uci: code(m) })
  if (s.end && result(s) !== r) throw Error('result')
  s.end ??= { winner: r === '1-0' ? 'white' : r === '0-1' ? 'black' : null, reason: 'record' }
  return s
}
