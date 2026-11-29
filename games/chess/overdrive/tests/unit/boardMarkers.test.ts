import { describe, expect, it } from 'vitest'
import { createPosition, transition } from '../../src/core'
import { TEACHING_FIXTURES } from '../../src/core/teaching'
import { LEGACY_TEACHING_FIXTURES } from '../../src/core/legacyTeaching'
import { boardTargetKinds } from '../../src/ui/boardMarkers'

describe('marker meaning follows real actions', () => {
  for (const fixture of [...TEACHING_FIXTURES, ...LEGACY_TEACHING_FIXTURES]) it(fixture.state.rulesVersion + ': ' + fixture.id, () => {
    const action = fixture.expected, state = fixture.state
    const target = action.to ?? state.pieces.find(piece => piece.id === action.targetId)!.square
    const capture = transition(state, action).events.some(event => event.type === 'capture')
    expect(boardTargetKinds(state, [action])[target]).toBe(capture ? 'capture' : action.type === 'ability' ? 'ability' : 'move')
  })
  it('shows an empty en-passant landing as a capture', () => {
    const state = createPosition({ pieces: [
      { id: 'wk', side: 'white', type: 'king', square: 'a1' }, { id: 'bk', side: 'black', type: 'king', square: 'h8' },
      { id: 'wp', side: 'white', type: 'pawn', square: 'e5' }, { id: 'bp', side: 'black', type: 'pawn', square: 'd5' },
    ], enPassant: { pawnId: 'bp', target: 'd6', availableTo: 'white' } })
    const action = { type: 'move', mode: 'normal', pieceId: 'wp', to: 'd6' } as const
    expect(transition(state, action).events.some(event => event.type === 'capture')).toBe(true)
    expect(boardTargetKinds(state, [action]).d6).toBe('capture')
  })
  it('retains a capture option when activation also offers Ram on that square', () => {
    const state = createPosition({ energy: { white: 6 }, pieces: [
      { id: 'wk', side: 'white', type: 'king', square: 'a1' }, { id: 'bk', side: 'black', type: 'king', square: 'h8' },
      { id: 'wr', side: 'white', type: 'rook', square: 'c3' }, { id: 'bp', side: 'black', type: 'pawn', square: 'c5' },
    ] })
    const capture = { type: 'move', mode: 'activate', pieceId: 'wr', to: 'c5' } as const
    const ram = { type: 'ability', mode: 'activate', pieceId: 'wr', targetId: 'bp' } as const
    expect(transition(state, capture).events.some(event => event.type === 'capture')).toBe(true)
    expect(transition(state, ram).events.some(event => event.type === 'capture')).toBe(false)
    expect(boardTargetKinds(state, [capture, ram]).c5).toBe('capture')
    expect(boardTargetKinds(state, [ram, capture]).c5).toBe('capture')
    expect(boardTargetKinds(state, [ram]).c5).toBe('ability')
  })
})
