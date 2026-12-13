import { describe, expect, it } from 'vitest'
import { Bishop, King, Knight, Pawn, Queen, Rook, checked, notation, square as sq } from '@chess-2/engine-sdk/geometry'
import { HIRED, MOVED, PERMIT, accepts, apply, create, diagram, moves, positionKey, valid } from '../src/core/rules'
import type { State } from '../src/core/rules'

const board = { a1: King, h8: -King, e5: Pawn, f1: Rook }
const permit = { [sq('e5')]: PERMIT }
const scene = (pieces = {}, files = permit) => create(diagram({ ...board, ...pieces }), { files })
function play(state: State, text: string) {
  for (const token of text.split(' ')) {
    const move = moves(state).find(m => notation(m) === token)
    if (!move) throw Error('Illegal ' + token)
    const next = apply(state, { kind: 'move', move }, state.position.turn)
    expect(next).not.toBe(state)
    state = next
  }
  return state
}
const legal = (s: State) => moves(s).map(notation)
describe('FMS', () => {
  it('keeps standard orientation, en passant, rook rights, promotion and mate', () => {
    const start = create()
    expect(legal(start)).toHaveLength(20)
    expect([start.position.board[3], start.position.board[59]]).toEqual([Queen, -Queen])
    expect(play(start, 'e2e4 a7a6 e4e5 d7d5 e5d6').position.board[sq('d5')]).toBe(0)
    expect(play(start, 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 e1g1').position.board[sq('f1')]).toBe(Rook)
    expect(legal(scene({ c7: Pawn })).filter(m => m.startsWith('c7c8'))).toHaveLength(4)
    expect(play(start, 'f2f3 e7e5 g2g4 d8h4').end).toEqual({ reason: 'mate', winner: 'black' })
  })
  it('issues on arrival only, keeps a used permit and files on a later rook move', () => {
    const start = scene({ h8: 0, h7: -King, c3: Bishop, e4: Pawn, e5: 0, f1: 0, g1: Rook }, {})
    const s = play(start, 'e4e5 h7h6 e5f5 h6h7')
    expect(s.files[sq('f5')]).toBe(PERMIT | MOVED)
    expect(legal(s)).not.toContain('f5e5')
    expect(s.pending).toEqual([])
    expect(play(s, 'g1f1').pending).toEqual([sq('f5')])
    expect(play(scene({ b2: Bishop }, {}), 'b2c3').files).toEqual({})
  })
  it('exchanges with a friendly minor only and moves both pieces at once', () => {
    for (const p of [Bishop, Knight, Queen, Rook, Pawn, -Knight]) {
      const s = scene({ f5: p })
      expect(legal(s).includes('e5f5')).toBe(p === Bishop || p === Knight)
      if (p === Bishop || p === Knight) {
        const after = play(s, 'e5f5')
        expect(after.position.board[sq('e5')]).toBe(p)
        expect(after.history[0].captured).toBe(0)
        expect(after.pending).toEqual([sq('f5')])
      }
    }
  })
  it('forbids opening check, permits the swap which preserves the shield', () => {
    const pin = { a1: 0, e1: King, e8: -Rook }
    expect(legal(scene(pin))).not.toContain('e5f5')
    expect(legal(scene({ ...pin, f5: Knight }))).toContain('e5f5')
  })
  it('holds for one reply, blocks or scores permanently even if the pawn is lost', () => {
    const s = play(scene({ h5: -Rook }), 'e5f5')
    expect(s.filled).toEqual([])
    expect(play(s, 'h5f5').queue).toBe(sq('f5'))
    const signed = play(s, 'h8h7')
    expect(signed.files[sq('f5')] & HIRED).toBe(HIRED)
    expect(play(signed, 'a1b1 h5f5').filled).toEqual([sq('f5')])
    expect(play(scene({ h5: -Knight }), 'e5f5 h5f4').filled).toEqual([])
  })
  it('holds a queue for one turn, requires a permit before the recapture and a rook after', () => {
    const q = play(scene({ e4: Pawn, h5: -Rook }, { ...permit, [sq('e4')]: 3 }), 'e5f5 h5f5')
    expect(play(q, 'a1a2').queue).toBeNull()
    expect(play(q, 'e4f5').filled).toEqual([sq('f5')])
    expect(play(scene({ e4: Pawn, h5: -Rook, g4: Bishop }), 'e5f5 h5f5 e4f5').pending).toEqual([sq('f5')])
    const other = play(scene({ e4: Pawn, h5: -Rook, g1: Rook }, { ...permit, [sq('e4')]: 1 }), 'e5f5 h5f5')
    expect(play(other, 'f1f5').filled).toEqual([])
  })
  it('allows a single rook to file two contracts and a pawn only once', () => {
    const s = create(diagram({ a1: King, h8: -King, c5: Pawn, f5: Pawn, d1: Rook }),
      { files: { [sq('c5')]: 1, [sq('f5')]: 1 } })
    expect(play(s, 'd1d5 h8h7').end).toEqual({ winner: 'white', reason: 'plan' })
    expect(play(scene({}, { [sq('e5')]: 5 }), 'e5f5').pending).toEqual([])
  })
  it('resolves a check on the applicant and the blocked office line together', () => {
    const s = play(scene({ a5: Rook, f1: 0, c3: Bishop, h8: 0, g7: -King, g6: -Knight }), 'e5f5')
    expect(checked(s.position)).toBe(true)
    expect(play(s, 'g6e5').history.at(-1)?.blocked).toEqual([sq('f5')])
  })
  it('restores a resignation by either player and a negotiated draw after reconnect', () => {
    for (const profile of ['standard','sponsor'] as const) {
      const match = play(create(undefined,{profile}), 'e2e4 e7e5 d2d4 e5d4')
      for (const side of ['white','black'] as const) {
        const ended = apply(match, {kind:'resign'}, side)
        expect(valid(JSON.parse(JSON.stringify(ended)))).toBe(true)
        expect(valid({...ended, end:{...ended.end, reason:'mate'}})).toBe(false)
      }
      const offer = apply(match, {kind:'offer-draw'}, 'black')
      expect(valid(apply(offer, {kind:'accept-draw'}, 'white'))).toBe(true)
    }
  })
  it('checks replay, untrusted moves, turn and repetition identity', () => {
    const s = play(create(), 'd2d3 d7d6 c1f4 c8f5 e2e4')
    expect(valid(JSON.parse(JSON.stringify(s)))).toBe(true)
    expect(valid({ ...s, filled: [sq('c5')] })).toBe(false)
    expect(accepts(s, { kind: 'move', move: { from: 52, to: 36, permit: true } }, 'black')).toBe(false)
    expect(accepts(s, { kind: 'move', move: { from: 52, to: 36 } }, 'white')).toBe(false)
    expect(positionKey(scene())).not.toBe(positionKey(scene({}, {})))
    expect(play(create(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').end?.reason).toBe('repetition')
  })
})
