import { it, expect } from 'vitest'
import { Chess, type Move } from 'chess.js'
import { play } from '../../src/core'
import { material, displayed } from '../../src/material'
const game = (list: string, fen?: string) => {
  const b = new Chess(fen)
  const moves = list.split(' ').map((u) => play(b, u))
  return { fen: b.fen(), moves }
}
function at(ms: Move[]) {
  return material(ms.at(-1)?.after || new Chess().fen(), ms)
}
it('tracks both sets of captures and shows the lead only on the correct side', () => {
  const { moves } = game('e2e4 d7d5 e4d5 d8d5 b1c3 d5d4 g1f3 d4c3 b2c3')
  expect(at(displayed(moves, 3))).toEqual({ net: 1, taken: { white: ['p'], black: [] } })
  expect(at(displayed(moves, 4))).toEqual({ net: 0, taken: { white: ['p'], black: ['p'] } })
  expect(at(displayed(moves, 8))).toEqual({ net: -3, taken: { white: ['p'], black: ['p', 'n'] } })
  expect(at(moves)).toEqual({ net: 6, taken: { white: ['p', 'q'], black: ['p', 'n'] } })
})
it('counts en passant, excludes promoted pawns from captures and values the new piece', () => {
  const ep = game('e2e4 a7a6 e4e5 d7d5 e5d6')
  expect(at(ep.moves)).toEqual({ net: 1, taken: { white: ['p'], black: [] } })
  for (const [role, points] of [
    ['q', 9],
    ['r', 5],
    ['n', 3],
    ['b', 3],
  ] as const) {
    const { moves } = game('a7a8' + role + ' h8a8', '7r/P4k2/8/8/8/8/8/6K1 w - - 0 1')
    expect(at(moves.slice(0, 1))).toEqual({ net: points - 5, taken: { white: [], black: [] } })
    expect(at(moves)).toEqual({ net: -5, taken: { white: [], black: [role] } })
  }
})
it('rewinds to the exact start of the selected line, including an alternate capture during a drill', () => {
  const { moves } = game('e2e4 d7d5 e4d5 d8d5')
  const before = moves[2].before
  const line = game('b1c3 d5e4', before)
  expect(at(displayed(moves, 3, { fen: before, moves: line.moves, cursor: 2 })).net).toBe(-1)
  expect(at(displayed(moves, 3, { fen: moves[2].after, moves: [moves[3]], cursor: 0 })).net).toBe(1)
  expect(at(displayed(moves, 3, undefined, moves[3])).net).toBe(0)
  expect(at(displayed(moves, 0))).toEqual({ net: 0, taken: { white: [], black: [] } })
})
