import { test } from 'vitest'
import assert from 'node:assert/strict'
import { initialPosition, legalMoves, notation, play, square } from '@chess-2/echo/position'
import type { Position } from '@chess-2/echo/position'
import { apply, options, start, tokens, valid } from '@chess-2/echo/core'
import type { State } from '@chess-2/echo/core'
const step = (s: State, uci: string, kind: 'move' | 'echo' = 'move') =>
  apply(s, options(s, kind).find((m) => notation(m) === uci)!)
function perft(s: Position, n: number): number {
  return !n ? 1 : legalMoves(s).reduce((sum, m) => sum + perft(play(s, m), n - 1), 0)
}
test('orthodox opening generation and castling, pinned en passant', () => {
  assert.equal(perft(initialPosition(), 3), 8902)
  const p = initialPosition()
  p.board.fill(0)
  p.board[4] = 6
  p.board[0] = 4
  p.board[7] = 4
  p.board[60] = -6
  assert.equal(legalMoves(p).filter((m) => m.from === 4 && Math.abs(m.to - m.from) === 2).length, 2)
  p.board[square('e8')] = -4
  p.board[square('a8')] = -6
  p.board[square('e5')] = 1
  p.board[square('d5')] = -1
  p.ep = square('d6')
  assert.ok(!legalMoves(p).some((m) => notation(m) === 'e5d6'))
})
test('rewriting removes both plies, consumes a token and cannot undo a replacement', () => {
  let s = step(step(start(), 'e2e4'), 'e7e5')
  assert.ok(!options(s, 'echo').some((m) => notation(m) === 'e2e4'))
  s = step(s, 'd2d4', 'echo')
  assert.equal(s.pos.board[square('e7')], -1)
  assert.equal(s.pos.board[square('e2')], 1)
  assert.equal(tokens(s, 'white'), 1)
  assert.deepEqual(s.journal.at(-1)?.erased, ['e2e4', 'e7e5'])
  assert.equal(options(s, 'echo').length, 0)
  assert.ok(valid(s))
})
test('a saved token can answer an otherwise finished Scholar’s Mate', () => {
  let s = start()
  for (const uci of 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'.split(' ')) s = step(s, uci)
  assert.equal(options(s, 'move').length, 0)
  assert.equal(s.result, null)
  s = step(s, 'g7g6', 'echo')
  assert.equal(s.pos.board[square('f7')], -1)
  assert.ok(options(s, 'move').length)
})
test('awards are based on committed ordinary decisions and replacements mint none', () => {
  const s = start()
  s.ordinary.white = 7
  const a = step(s, 'e2e4')
  assert.equal(tokens(a, 'white'), 3)
  const b = step(step(a, 'e7e5'), 'd2d4', 'echo')
  assert.equal(tokens(b, 'white'), 2)
  assert.equal(b.ordinary.white, 8)
  b.ordinary.white = 16
  assert.equal(tokens(b, 'white'), 3)
  b.ordinary.white = 90
  assert.equal(tokens(b, 'white'), 3)
})
