import { describe, it, expect } from 'vitest'
import {
  acceptDraw,
  applyMove,
  createGame,
  offerDraw,
  inCheck,
  legalMoves,
  network,
  pieceAt,
  positionKey,
  square,
  transition,
  validateState,
} from '../../src/core'
import type { GameState, Kind, Side } from '../../src/core'
function fixture(list: [Side, Kind, string][], turn: Side = 'white'): GameState {
  const s = createGame()
  s.pieces = list.map(([color, kind, cell], i) => ({
    id: `p${i}`,
    color,
    kind,
    square: square(cell),
    virgin: false,
  }))
  s.turn = turn
  s.repetition = {}
  s.history = []
  return s
}
const go = (s: GameState, from: string, to: string) =>
  applyMove(s, { from: square(from), to: square(to) })
describe('SIGNAL authoritative rules', () => {
  it('starts with legal development and two complete connected armies', () => {
    const s = createGame()
    expect(legalMoves(s)).toHaveLength(20)
    expect(network(s, 'white').connected).toHaveLength(16)
    expect(network(s, 'black').connected).toHaveLength(16)
    expect(validateState(s)).toBe(true)
  })
  it('connects one-way geometric defense bidirectionally, without island self-support', () => {
    const s = fixture([
      ['white', 'king', 'a1'],
      ['white', 'knight', 'c3'],
      ['white', 'rook', 'd5'],
      ['black', 'king', 'h8'],
    ])
    expect(network(s, 'white').edges).toContainEqual(['p1', 'p2'])
    expect(network(s, 'white').connected).toEqual(['p0'])
  })
  it('permits capture while connected before, even if disconnected afterward', () => {
    const s = fixture([
      ['white', 'king', 'e1'],
      ['white', 'rook', 'c1'],
      ['white', 'knight', 'c3'],
      ['black', 'king', 'h8'],
      ['black', 'pawn', 'd5'],
    ])
    const next = go(s, 'c3', 'd5')
    expect(next.pieces).toHaveLength(4)
    expect(network(next, 'white').connected).not.toContain('p2')
    expect(pieceAt(s, square('d5'))?.color).toBe('black')
  })
  it('rejects capture that would only connect after landing, and permits quiet reconnection', () => {
    const s = fixture([
      ['white', 'king', 'a1'],
      ['white', 'rook', 'b1'],
      ['white', 'knight', 'f3'],
      ['black', 'king', 'h8'],
      ['black', 'pawn', 'd2'],
    ])
    expect(network(s, 'white').connected).not.toContain('p2')
    expect(() => go(s, 'f3', 'd2')).toThrow()
    const quiet = go(s, 'f3', 'd4')
    expect(pieceAt(quiet, square('d4'))?.kind).toBe('knight')
  })
  it('escapes check by capturing the relay and simultaneously gives a new check', () => {
    const s = fixture([
      ['white', 'king', 'a1'],
      ['white', 'rook', 'h1'],
      ['white', 'knight', 'h4'],
      ['black', 'king', 'h7'],
      ['black', 'rook', 'a5'],
      ['black', 'bishop', 'f5'],
    ])
    expect(inCheck(s, 'white')).toBe(true)
    const n = go(s, 'h4', 'f5')
    expect(inCheck(n, 'white')).toBe(false)
    expect(inCheck(n, 'black')).toBe(true)
    expect(network(n, 'black').connected).not.toContain('p4')
  })
  it('a disconnected slider gives no check, while adjacent kings always do', () => {
    const s = fixture([
      ['white', 'king', 'a1'],
      ['black', 'king', 'h8'],
      ['black', 'rook', 'a5'],
    ])
    expect(inCheck(s, 'white')).toBe(false)
    s.pieces[1].square = square('b2')
    expect(inCheck(s, 'white')).toBe(true)
  })
  it('requires connection for en passant and recomputes released lines', () => {
    let s = createGame()
    s = go(s, 'e2', 'e4')
    s = go(s, 'a7', 'a6')
    s = go(s, 'e4', 'e5')
    s = go(s, 'd7', 'd5')
    expect(s.enPassant?.target).toBe(square('d6'))
    const connected = network(s, 'white').connected.includes(pieceAt(s, square('e5'))!.id)
    expect(legalMoves(s).some((m) => m.from === square('e5') && m.to === square('d6'))).toBe(
      connected,
    )
    s = go(s, 'a2', 'a3')
    expect(s.enPassant).toBeNull()
  })
  it('castle uses original rook identity and keeps both pieces in final snapshot', () => {
    let s = createGame()
    s.pieces = s.pieces.filter((p) =>
      p.color === 'black' ? p.kind === 'king' : p.kind === 'king' || p.kind === 'rook',
    )
    const m = legalMoves(s).find((m) => m.castle === 'king')
    expect(m).toBeDefined()
    s = applyMove(s, m!)
    expect(pieceAt(s, square('g1'))?.kind).toBe('king')
    expect(pieceAt(s, square('f1'))?.kind).toBe('rook')
    expect(pieceAt(s, square('f1'))?.virgin).toBe(false)
  })
  it('offers all four promotion geometries and does not capture kings', () => {
    const s = fixture([
      ['white', 'king', 'a1'],
      ['white', 'pawn', 'e7'],
      ['black', 'king', 'h8'],
    ])
    const m = legalMoves(s).filter((m) => m.to === square('e8'))
    expect(m.map((m) => m.promotion).sort()).toEqual(['bishop', 'knight', 'queen', 'rook'])
    expect(legalMoves(s).every((m) => pieceAt(s, m.to)?.kind !== 'king')).toBe(true)
  })
  it('position keys ignore IDs for interchangeable pieces and irrelevant move clocks', () => {
    const s = createGame(),
      copy = structuredClone(s)
    copy.ply = 42
    copy.quietPly = 10
    copy.pieces.filter((p) => p.kind === 'knight').forEach((p) => (p.id += 'x'))
    expect(positionKey(s)).toBe(positionKey(copy))
  })
  it('terminal bare kings and fivefold draw are computed on committed transitions', () => {
    const s = fixture([
      ['white', 'king', 'a1'],
      ['black', 'king', 'h8'],
    ])
    expect(go(s, 'a1', 'b1').result?.reason).toBe('bare-kings')
    let n = createGame()
    for (let i = 0; i < 4; i++) {
      n = go(n, 'g1', 'f3')
      n = go(n, 'g8', 'f6')
      n = go(n, 'f3', 'g1')
      n = go(n, 'f6', 'g8')
    }
    expect(n.result?.reason).toBe('repetition')
  })
  it('does not mutate a supplied position in legal generation or transitions', () => {
    const s = createGame(),
      before = JSON.stringify(s)
    const m = legalMoves(s)[0]
    transition(s, m)
    expect(JSON.stringify(s)).toBe(before)
  })
})
describe('untrusted save validation', () => {
  it('round-trips legal histories including en passant rights', () => {
    let s = createGame()
    s = go(s, 'e2', 'e4')
    expect(validateState(JSON.parse(JSON.stringify(s)))).toBe(true)
  })
  it.each([
    { enPassant: {} },
    { enPassant: 3 },
    { result: {} },
    { result: { winner: 'purple', reason: 'resign' } },
    { repetition: { bad: 99 } },
    { history: [null] },
    { history: [{ move: null }] },
  ])('rejects malformed nested state %j', (bad) => {
    expect(validateState({ ...createGame(), ...bad })).toBe(false)
  })
  it('canonicalizes impossible castling rights after the king moved', () => {
    const s = createGame()
    s.pieces.find((p) => p.id === 'white-king-4')!.virgin = false
    const n = structuredClone(s)
    n.pieces.find((p) => p.id === 'white-rook-0')!.virgin = false
    expect(positionKey(s)).toBe(positionKey(n))
  })
})

describe('draw agreement', () => {
  it('requires a separate opponent acceptance and preserves an offer through the proposer move', () => {
    let s = offerDraw(createGame(), 'white')
    expect(() => acceptDraw(s, 'white')).toThrow()
    s = go(s, 'e2', 'e4')
    expect(s.drawOffer).toBe('white')
    expect(acceptDraw(s, 'black').result).toEqual({ winner: null, reason: 'agreement' })
    s = go(s, 'e7', 'e5')
    expect(s.drawOffer).toBeNull()
    expect(() => acceptDraw(s, 'white')).toThrow()
  })
})

it('a disconnected geometric Fool’s check becomes mate only when the relay reconnects', () => {
  let s = createGame()
  for (const [from, to] of [
    ['f2', 'f3'],
    ['e7', 'e5'],
    ['g2', 'g4'],
    ['d8', 'h4'],
  ])
    s = go(s, from, to)
  expect(inCheck(s)).toBe(false)
  expect(s.result).toBeNull()
  s = go(s, 'a2', 'a3')
  s = go(s, 'g8', 'f6')
  expect(s.result).toEqual({ winner: 'black', reason: 'checkmate' })
})
