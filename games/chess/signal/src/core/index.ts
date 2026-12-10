/** SIGNAL 1: every attack begins at a king-connected piece. Pure authoritative rules. */
export const RULES_VERSION = 'signal@1'
export type Side = 'white' | 'black'
export type Kind = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'
export type Promotion = 'queen' | 'rook' | 'bishop' | 'knight'
export interface Piece {
  id: string
  color: Side
  kind: Kind
  square: number
  virgin: boolean
}
export interface Move {
  from: number
  to: number
  promotion?: Promotion
  castle?: 'king' | 'queen'
}
export interface Result {
  winner: Side | null
  reason: 'checkmate' | 'stalemate' | 'bare-kings' | 'repetition' | 'quiet' | 'resign' | 'agreement'
}
export interface GameState {
  gameId: 'signal'
  rulesVersion: typeof RULES_VERSION
  pieces: Piece[]
  turn: Side
  ply: number
  quietPly: number
  enPassant: { pawnId: string; square: number; target: number } | null
  repetition: Record<string, number>
  result: Result | null
  drawOffer: Side | null
  history: {
    move: Move
    piece: Kind
    color: Side
    captured?: Kind
    connectedBefore: number
    connectedAfter: number
  }[]
}
export const opposite = (side: Side): Side => (side === 'white' ? 'black' : 'white')
export const squareName = (n: number) => String.fromCharCode(97 + (n % 8)) + (Math.floor(n / 8) + 1)
export const square = (s: string) => s.charCodeAt(0) - 97 + (Number(s[1]) - 1) * 8
const xy = (n: number): [number, number] => [n % 8, Math.floor(n / 8)]
export const pieceAt = (s: GameState, n: number) => s.pieces.find((p) => p.square === n)
export function createGame(): GameState {
  const pieces: Piece[] = []
  const order: Kind[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook']
  for (const color of ['white', 'black'] as const)
    for (let x = 0; x < 8; x++) {
      const r = color === 'white' ? 0 : 7,
        pawnRank = color === 'white' ? 1 : 6
      pieces.push({
        id: `${color}-${order[x]}-${x}`,
        color,
        kind: order[x],
        square: x + r * 8,
        virgin: true,
      })
      pieces.push({
        id: `${color}-pawn-${x}`,
        color,
        kind: 'pawn',
        square: x + pawnRank * 8,
        virgin: true,
      })
    }
  const s: GameState = {
    gameId: 'signal',
    rulesVersion: RULES_VERSION,
    pieces,
    turn: 'white',
    ply: 0,
    quietPly: 0,
    enPassant: null,
    repetition: {},
    result: null,
    drawOffer: null,
    history: [],
  }
  s.repetition[positionKey(s)] = 1
  return s
}
/** Raw defense includes a friendly endpoint and pinned pieces, never legality recursion. */
export function geometricallyAttacks(s: GameState, p: Piece, target: number): boolean {
  if (target === p.square || target < 0 || target > 63) return false
  const [x, y] = xy(p.square),
    [tx, ty] = xy(target),
    dx = tx - x,
    dy = ty - y,
    ax = Math.abs(dx),
    ay = Math.abs(dy)
  if (p.kind === 'pawn') return ay === 1 && dy === (p.color === 'white' ? 1 : -1) && ax === 1
  if (p.kind === 'knight') return ax * ay === 2
  if (p.kind === 'king') return Math.max(ax, ay) === 1
  if (
    !((p.kind === 'rook' || p.kind === 'queen') && (dx === 0 || dy === 0)) &&
    !((p.kind === 'bishop' || p.kind === 'queen') && ax === ay)
  )
    return false
  const sx = Math.sign(dx),
    sy = Math.sign(dy)
  for (let i = 1; i < Math.max(ax, ay); i++)
    if (pieceAt(s, x + sx * i + (y + sy * i) * 8)) return false
  return true
}
export interface Network {
  connected: string[]
  edges: [string, string][]
}
export function network(s: GameState, color: Side): Network {
  const pieces = s.pieces.filter((p) => p.color === color),
    edges: [string, string][] = []
  const adjacent = new Map<string, string[]>()
  for (const p of pieces) adjacent.set(p.id, [])
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++)
      if (
        geometricallyAttacks(s, pieces[i], pieces[j].square) ||
        geometricallyAttacks(s, pieces[j], pieces[i].square)
      ) {
        edges.push([pieces[i].id, pieces[j].id])
        adjacent.get(pieces[i].id)!.push(pieces[j].id)
        adjacent.get(pieces[j].id)!.push(pieces[i].id)
      }
  const king = pieces.find((p) => p.kind === 'king'),
    connected = king ? [king.id] : []
  for (let i = 0; i < connected.length; i++)
    for (const id of adjacent.get(connected[i]) ?? [])
      if (!connected.includes(id)) connected.push(id)
  return { connected, edges }
}
export function isAttacked(s: GameState, target: number, by: Side): boolean {
  const connected = new Set(network(s, by).connected)
  return s.pieces.some(
    (p) => p.color === by && connected.has(p.id) && geometricallyAttacks(s, p, target),
  )
}
export function inCheck(s: GameState, color: Side = s.turn): boolean {
  const king = s.pieces.find((p) => p.color === color && p.kind === 'king')
  return !king || isAttacked(s, king.square, opposite(color))
}
/** Performs board effects only; caller must validate geometry and S0 capture permission. */
function boardAfter(s: GameState, m: Move): GameState {
  const p = pieceAt(s, m.from)!
  const captured =
    pieceAt(s, m.to) ??
    (p.kind === 'pawn' && s.enPassant?.target === m.to && m.from % 8 !== m.to % 8
      ? s.pieces.find((q) => q.id === s.enPassant?.pawnId)
      : undefined)
  const pieces = s.pieces
    .filter((q) => q.id !== captured?.id)
    .map((q) =>
      q.id === p.id ? { ...q, square: m.to, kind: m.promotion ?? q.kind, virgin: false } : { ...q },
    )
  if (m.castle) {
    const r = p.color === 'white' ? 0 : 7,
      rook = pieces.find((q) => q.square === r * 8 + (m.castle === 'king' ? 7 : 0))!
    if (rook) {
      rook.square = r * 8 + (m.castle === 'king' ? 5 : 3)
      rook.virgin = false
    }
  }
  return {
    ...s,
    pieces,
    enPassant:
      p.kind === 'pawn' && Math.abs(m.to - m.from) === 16
        ? { pawnId: p.id, square: m.to, target: (m.from + m.to) / 2 }
        : null,
  }
}
export function legalMoves(s: GameState): Move[] {
  if (s.result) return []
  const out: Move[] = [],
    connected = new Set(network(s, s.turn).connected)
  for (const p of s.pieces.filter((p) => p.color === s.turn)) {
    for (let to = 0; to < 64; to++) {
      const target = pieceAt(s, to)
      if (target?.color === p.color || target?.kind === 'king') continue
      let valid: boolean
      if (p.kind === 'pawn') {
        const direction = p.color === 'white' ? 8 : -8,
          start = p.color === 'white' ? 1 : 6
        const ep =
          s.enPassant?.target === to &&
          pieceAt(s, s.enPassant.square)?.id === s.enPassant.pawnId &&
          pieceAt(s, s.enPassant.square)?.color !== p.color
        if (target || ep) valid = connected.has(p.id) && geometricallyAttacks(s, p, to)
        else
          valid =
            to === p.square + direction ||
            (p.virgin &&
              p.id === `${p.color}-pawn-${p.square % 8}` &&
              Math.floor(p.square / 8) === start &&
              to === p.square + 2 * direction &&
              !pieceAt(s, p.square + direction))
      } else valid = geometricallyAttacks(s, p, to) && (!target || connected.has(p.id))
      if (!valid) continue
      const promotions: (Promotion | undefined)[] =
        p.kind === 'pawn' && (to < 8 || to >= 56)
          ? ['queen', 'rook', 'bishop', 'knight']
          : [undefined]
      for (const promotion of promotions) {
        const move: Move = { from: p.square, to, ...(promotion ? { promotion } : {}) }
        if (!inCheck(boardAfter(s, move), p.color)) out.push(move)
      }
    }
    if (
      p.kind === 'king' &&
      p.id === `${p.color}-king-4` &&
      p.virgin &&
      p.square === (p.color === 'white' ? 4 : 60) &&
      !inCheck(s, p.color)
    ) {
      const r = p.color === 'white' ? 0 : 7
      for (const castle of ['king', 'queen'] as const) {
        const rook = pieceAt(s, r * 8 + (castle === 'king' ? 7 : 0)),
          walk = castle === 'king' ? [5, 6] : [1, 2, 3]
        if (
          !rook ||
          rook.color !== p.color ||
          rook.kind !== 'rook' ||
          !rook.virgin ||
          rook.id !== `${p.color}-rook-${castle === 'king' ? 7 : 0}` ||
          walk.some((x) => pieceAt(s, r * 8 + x))
        )
          continue
        const transit = boardAfter(s, { from: p.square, to: r * 8 + (castle === 'king' ? 5 : 3) })
        const move: Move = { from: p.square, to: r * 8 + (castle === 'king' ? 6 : 2), castle }
        if (!inCheck(transit, p.color) && !inCheck(boardAfter(s, move), p.color)) out.push(move)
      }
    }
  }
  return out
}
export const moveKey = (m: Move) => `${m.from}:${m.to}:${m.promotion ?? ''}:${m.castle ?? ''}`
export function positionKey(s: GameState): string {
  let ep = '-'
  if (
    s.enPassant &&
    legalMoves({ ...s, result: null }).some(
      (m) =>
        m.to === s.enPassant?.target &&
        pieceAt(s, m.from)?.kind === 'pawn' &&
        m.from % 8 !== m.to % 8,
    )
  )
    ep = String(s.enPassant.target)
  const rights = (['white', 'black'] as const)
    .map((color) => {
      const r = color === 'white' ? 0 : 7,
        king = pieceAt(s, r * 8 + 4)
      if (!king?.virgin || king.id !== `${color}-king-4`) return '--'
      return [7, 0]
        .map((x) => {
          const rook = pieceAt(s, r * 8 + x)
          return rook?.virgin && rook.id === `${color}-rook-${x}` ? 'v' : '-'
        })
        .join('')
    })
    .join('')
  return `${RULES_VERSION}|${s.turn}|${s.pieces
    .map(
      (p) =>
        `${p.color[0]}${p.kind}:${p.square}:${p.kind === 'pawn' && p.virgin && p.id === `${p.color}-pawn-${p.square % 8}` && Math.floor(p.square / 8) === (p.color === 'white' ? 1 : 6) ? 'v' : ''}`,
    )
    .sort()
    .join(',')}|${rights}|${ep}`
}
export function transition(s: GameState, m: Move, trackHistory = true): GameState {
  const p = pieceAt(s, m.from)!,
    captured =
      pieceAt(s, m.to) ??
      (p.kind === 'pawn' && s.enPassant?.target === m.to && m.from % 8 !== m.to % 8
        ? pieceAt(s, s.enPassant.square)
        : undefined)
  const after = boardAfter(s, m)
  after.turn = opposite(s.turn)
  after.drawOffer = s.drawOffer === s.turn ? s.drawOffer : null
  after.ply = s.ply + 1
  after.quietPly = p.kind === 'pawn' || captured ? 0 : s.quietPly + 1
  const key = positionKey(after)
  after.repetition = { ...s.repetition, [key]: (s.repetition[key] ?? 0) + 1 }
  if (trackHistory)
    after.history = [
      ...s.history,
      {
        move: m,
        piece: p.kind,
        color: p.color,
        ...(captured ? { captured: captured.kind } : {}),
        connectedBefore: network(s, p.color).connected.length,
        connectedAfter: network(after, p.color).connected.length,
      },
    ]
  after.result = resultFor(after)
  return after
}
export function resultFor(s: GameState): Result | null {
  if (!legalMoves({ ...s, result: null }).length)
    return inCheck(s)
      ? { winner: opposite(s.turn), reason: 'checkmate' }
      : { winner: null, reason: 'stalemate' }
  if (s.pieces.every((p) => p.kind === 'king')) return { winner: null, reason: 'bare-kings' }
  if (Object.values(s.repetition).some((n) => n >= 5)) return { winner: null, reason: 'repetition' }
  if (s.quietPly >= 150) return { winner: null, reason: 'quiet' }
  return null
}
export function applyMove(s: GameState, m: Move): GameState {
  const legal = legalMoves(s).find((a) => moveKey(a) === moveKey(m))
  if (!legal) throw new Error('Illegal SIGNAL move')
  return transition(s, legal)
}
export const canClaimDraw = (s: GameState) =>
  !s.result && (s.quietPly >= 100 || (s.repetition[positionKey(s)] ?? 0) >= 3)
export function claimDraw(s: GameState): GameState {
  if (!canClaimDraw(s)) throw new Error('Draw is unavailable')
  return { ...s, result: { winner: null, reason: s.quietPly >= 100 ? 'quiet' : 'repetition' } }
}
export function resign(s: GameState, side: Side = s.turn): GameState {
  if (s.result) return s
  return { ...s, result: { winner: opposite(side), reason: 'resign' } }
}
export function offerDraw(s: GameState, side: Side): GameState {
  if (s.result || s.drawOffer) throw new Error('Draw offer unavailable')
  return { ...s, drawOffer: side }
}
export function acceptDraw(s: GameState, side: Side): GameState {
  if (s.result || !s.drawOffer || s.drawOffer === side)
    throw new Error('Draw acceptance unavailable')
  return { ...s, drawOffer: null, result: { winner: null, reason: 'agreement' } }
}
export function validateState(value: unknown): value is GameState {
  const object = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v)
  const integer = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max
  const side = (v: unknown) => v === 'white' || v === 'black'
  const kinds = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
  if (!object(value)) return false
  const s = value
  if (
    s.gameId !== 'signal' ||
    s.rulesVersion !== RULES_VERSION ||
    !Array.isArray(s.pieces) ||
    s.pieces.length > 32 ||
    !side(s.turn) ||
    !integer(s.ply, 0, 100000) ||
    !integer(s.quietPly, 0, 150) ||
    !object(s.repetition) ||
    Object.keys(s.repetition).length > 5000 ||
    !Array.isArray(s.history) ||
    s.history.length > 5000
  )
    return false
  if (
    Object.entries(s.repetition).some(
      ([key, n]) => key.length > 4096 || !key.startsWith(RULES_VERSION + '|') || !integer(n, 1, 5),
    )
  )
    return false
  const ids = new Set<string>(),
    cells = new Set<number>()
  for (const p of s.pieces) {
    if (
      !object(p) ||
      typeof p.id !== 'string' ||
      p.id.length > 100 ||
      ids.has(p.id) ||
      !integer(p.square, 0, 63) ||
      cells.has(p.square as number) ||
      !side(p.color) ||
      typeof p.kind !== 'string' ||
      !kinds.includes(p.kind) ||
      typeof p.virgin !== 'boolean' ||
      (p.kind === 'pawn' && ((p.square as number) < 8 || (p.square as number) >= 56))
    )
      return false
    ids.add(p.id)
    cells.add(p.square as number)
  }
  if (
    !['white', 'black'].every(
      (color) =>
        (s.pieces as Piece[]).filter((p) => p.color === color && p.kind === 'king').length === 1,
    )
  )
    return false
  if (s.enPassant !== null) {
    const ep = s.enPassant
    if (
      !object(ep) ||
      typeof ep.pawnId !== 'string' ||
      !integer(ep.square, 0, 63) ||
      !integer(ep.target, 0, 63)
    )
      return false
    const p = (s.pieces as Piece[]).find((p) => p.id === ep.pawnId)
    if (
      !p ||
      p.kind !== 'pawn' ||
      p.color === s.turn ||
      p.square !== ep.square ||
      p.virgin ||
      Math.floor(p.square / 8) !== (p.color === 'white' ? 3 : 4) ||
      ep.target !== p.square + (p.color === 'white' ? -8 : 8) ||
      (s.pieces as Piece[]).some((p) => p.square === ep.target)
    )
      return false
  }
  if (s.drawOffer !== null && !side(s.drawOffer)) return false
  if (
    s.result !== null &&
    (!object(s.result) ||
      (s.result.winner !== null && !side(s.result.winner)) ||
      ![
        'checkmate',
        'stalemate',
        'bare-kings',
        'repetition',
        'quiet',
        'resign',
        'agreement',
      ].includes(String(s.result.reason)))
  )
    return false
  if (
    object(s.result) &&
    (['checkmate', 'resign'].includes(String(s.result.reason))
      ? s.result.winner === null
      : s.result.winner !== null)
  )
    return false
  for (const h of s.history) {
    if (
      !object(h) ||
      !object(h.move) ||
      !integer(h.move.from, 0, 63) ||
      !integer(h.move.to, 0, 63) ||
      (h.move.promotion !== undefined &&
        !['queen', 'rook', 'bishop', 'knight'].includes(String(h.move.promotion))) ||
      (h.move.castle !== undefined && !['king', 'queen'].includes(String(h.move.castle))) ||
      !kinds.includes(String(h.piece)) ||
      !side(h.color) ||
      (h.captured !== undefined && !kinds.includes(String(h.captured))) ||
      !integer(h.connectedBefore, 1, 16) ||
      !integer(h.connectedAfter, 1, 16)
    )
      return false
  }
  return true
}
