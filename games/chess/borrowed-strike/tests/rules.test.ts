import { describe, expect, it } from 'vitest'
import { Bishop, King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import {
  VERSION, accepts, actions, apply, attacked, attackersTo, borrowed, canCapture, capturePath, checked,
  create, legalMoves, moves, play, positionFrom, positionKey, pseudoMoves, searchKey, valid,
} from '../src/core/rules'
import type { Move, State } from '../src/core/rules'

const move = (from: string, to: string, promotion?: number): Move =>
  promotion === undefined ? { from: square(from), to: square(to) } : { from: square(from), to: square(to), promotion }
const command = (from: string, to: string, promotion?: number) => ({ kind: 'move' as const, move: move(from,to,promotion) })
const next = (state: State, from: string, to: string, promotion?: number) => apply(state,command(from,to,promotion))

describe('book 1.0 studies', () => {
  it('Rd4×f6+ borrows bishop diagonal, then gives a rook check; replacement by knight or rook forbids it', () => {
    const pieces = {g1:King,d4:Rook,f8:-King,f6:-Bishop}
    const pos = positionFrom(pieces)
    expect(checked(pos,'black')).toBe(false)
    expect(capturePath(pos,move('d4','f6'))).toEqual(['d4','e5','f6'].map(square))
    const result = next(create(pos),'d4','f6')
    expect(result.log[0]).toMatchObject({piece:Rook,captured:-Bishop,borrowed:true,check:true})
    expect(result.position.board[square('f6')]).toBe(Rook)
    expect(attackersTo(result.position.board,square('f8'),King,'white')).toContain(square('f6'))
    for (const victim of [Knight,Rook,Pawn]) {
      const wrong = create(positionFrom({...pieces,f6:-victim}))
      expect(accepts(wrong,command('d4','f6'))).toBe(false)
    }
    const blocked = create(positionFrom({...pieces,e5:Pawn}))
    expect(accepts(blocked,command('d4','f6'))).toBe(false)
    const sameFile = create(positionFrom({ g1:King,d4:Rook,f8:-King,d6:-Bishop }))
    expect(accepts(sameFile,command('d4','d6'))).toBe(false)
  })

  it('Nb5×d7 wins queen along its ray, Rf8×d7 recaptures knight by jumping', () => {
    const setup = { h1:King,b5:Knight,h8:-King,d7:-Queen,f8:-Rook }
    const s = create(positionFrom(setup))
    const winner = next(s,'b5','d7')
    expect(winner.position.board[square('d7')]).toBe(Knight)
    expect(winner.log[0]).toMatchObject({captured:-Queen,borrowed:true})
    const reply = move('f8','d7')
    expect(capturePath(winner.position,reply)).toEqual([square('f8'),square('d7')])
    const paid = next(winner,'f8','d7')
    expect(paid.log[1]).toMatchObject({piece:-Rook,captured:Knight,borrowed:true})
    expect(paid.position.board[square('d7')]).toBe(-Rook)
    expect(accepts(create(positionFrom({...setup,c6:-Pawn})),command('b5','d7'))).toBe(false)
    const jump = create(positionFrom({h1:King,h8:-King,d7:Knight,f8:-Rook,e8:-Pawn,e7:Pawn},'black'))
    expect(accepts(jump,command('f8','d7'))).toBe(true)
  })

  it('Na8×e8 saves the checked king on e1 and loses the captured rook geometry immediately', () => {
    const pieces = {e1:King,a8:Knight,h7:-King,e8:-Rook}
    const s = create(positionFrom(pieces))
    expect(checked(s.position)).toBe(true)
    const rescued = next(s,'a8','e8')
    expect(checked(rescued.position,'white')).toBe(false)
    expect(rescued.position.board[square('e8')]).toBe(Knight)
    expect(attacked(rescued.position.board,square('g7'),'white')).toBe(true)
    expect(attacked(rescued.position.board,square('e6'),'white')).toBe(false)
    expect(accepts(create(positionFrom({...pieces,c8:Pawn})),command('a8','e8'))).toBe(false)
    const only = create(positionFrom({...pieces,d1:Pawn,f1:Pawn,d2:Pawn,f2:Pawn}))
    expect(moves(only)).toEqual([move('a8','e8')])
    expect(only.end).toBeNull()
  })

  it('Nd7×d4 hits a rook along its file, cannot hit the royal square d4', () => {
    const original = positionFrom({a1:King,d4:Rook,h8:-King,d7:-Knight},'black')
    expect(accepts(create(original),command('d7','d4'))).toBe(true)
    expect(canCapture(original,square('d7'),square('d4'))).toBe(true)
    const royal = positionFrom({d4:King,h8:-King,d7:-Knight},'black')
    expect(checked(royal,'white')).toBe(false)
    expect(canCapture(royal,square('d7'),square('d4'))).toBe(false)
    expect(attackersTo(royal.board,square('d4'),King,'black')).not.toContain(square('d7'))
    expect(attackersTo(royal.board,square('d4'),Rook,'black')).toContain(square('d7'))
  })

  it('castles through f1 on ordinary king safety even though the rook can then be captured there', () => {
    const p = positionFrom({ e1:King,h1:Rook,a8:-King,f4:-Knight },'white',1)
    expect(attacked(p.board,square('f1'),'black')).toBe(false)
    const castle = next(create(p),'e1','g1')
    expect(castle.position.castle).toBe(0)
    expect(castle.position.board[square('f1')]).toBe(Rook)
    const captured = next(castle,'f4','f1')
    expect(captured.position.board[square('f1')]).toBe(-Knight)
    expect(captured.log[1].check).toBe(false)
    expect(next(captured,'g1','f1').end?.reason).toBe('bare-kings')
    const unsafe = create(positionFrom({e1:King,h1:Rook,a8:-King,e3:-Knight},'white',1))
    expect(accepts(unsafe,command('e1','g1'))).toBe(false)
  })

  it('g7×h8=R+ uses pawn geometry; the promoted rook now participates as an officer', () => {
    const s = create(positionFrom({ g1:King,g7:Pawn,a8:-King,h8:-Rook }))
    expect(accepts(s,command('g7','h8'))).toBe(false)
    expect(accepts(s,command('g7','h8',King))).toBe(false)
    const promoted = next(s,'g7','h8',Rook)
    expect(promoted.log[0]).toMatchObject({piece:Pawn,borrowed:false,check:true})
    const knight = next(s,'g7','h8',Knight)
    expect(knight.log[0].check).toBe(false)
    const threatened = positionFrom({h8:Rook,g1:King,a8:-King,h6:-Bishop},'black')
    expect(next(create(threatened),'h6','h8').log[0].borrowed).toBe(true)
  })
})

describe('all officer pairs and ordinary exceptions', () => {
  const officers = [Knight,Bishop,Rook,Queen]
  it.each(officers)('all four victim geometries apply to attacker type %d', attacker => {
    for (const target of officers) {
      for (const [at,works] of [
        ['f5',target===Knight], ['d6',target===Rook || target===Queen], ['f6',target===Bishop || target===Queen],
      ] as const) {
        const pos = positionFrom({a1:King,d4:attacker,h8:-King,[at]:-target})
        const actual = move('d4',at)
        expect(borrowed(pos,actual)).toBe(true)
        expect(canCapture(pos,actual.from,actual.to)).toBe(works)
        expect(attackersTo(pos.board,actual.to,target,'white').includes(actual.from)).toBe(works)
        expect(pseudoMoves(pos).filter(m => m.from===actual.from && m.to===actual.to)).toHaveLength(works ? 1 : 0)
      }
    }
  })

  it('pawn as shield and target uses ordinary attacks and is never a source of borrowed motion', () => {
    const shield = positionFrom({a1:King,d4:Rook,e5:-Pawn,f6:-Bishop,h8:-King})
    expect(canCapture(shield,square('d4'),square('f6'))).toBe(false)
    expect(canCapture(shield,square('d4'),square('e5'))).toBe(false)
    const file = create(positionFrom({a1:King,d4:Rook,d6:-Pawn,h8:-King}))
    expect(next(file,'d4','d6').log[0]).toMatchObject({captured:-Pawn,borrowed:false})
    const s = create(positionFrom({a1:King,d4:Pawn,d5:-Rook,e5:-Knight,h8:-King}))
    expect(accepts(s,command('d4','d5'))).toBe(false)
    expect(accepts(s,command('d4','e5'))).toBe(true)
    const quiet = create(positionFrom({a1:King,d4:Rook,h8:-King}))
    expect(accepts(quiet,command('d4','f6'))).toBe(false)
    expect(accepts(quiet,command('d4','d6'))).toBe(true)
  })

  it('preserves both double steps and single-use en passant, and excludes unavailable ep from the key', () => {
    const s = create(positionFrom({a1:King,e5:Pawn,h8:-King,d7:-Pawn},'black'))
    const passed = next(s,'d7','d5')
    expect(passed.position.ep).toBe(square('d6'))
    expect(canCapture(passed.position,square('e5'),square('d6'))).toBe(true)
    const paid = next(passed,'e5','d6')
    expect(paid.log[1]).toMatchObject({borrowed:false,captured:-Pawn})
    expect(paid.position.board[square('d5')]).toBe(0)
    expect(paid.position.quiet).toBe(0)
    expect(positionKey(passed.position)).not.toBe(positionKey({...passed.position,ep:-1}))
    const line = positionFrom({e1:King,e5:Pawn,a8:-King,e8:-Rook,d5:-Pawn},'white',0,square('d6'))
    expect(positionKey(line)).toBe(positionKey({...line,ep:-1}))
    expect(accepts(create(line),command('e5','d6'))).toBe(false)
  })

  it('king safety filters borrowed captures by pinned officers, but a pinned officer geometrically attacks the king', () => {
    const p = positionFrom({e1:King,e3:Knight,a8:-King,e8:-Rook,c5:-Bishop})
    expect(pseudoMoves(p)).toContainEqual(move('e3','c5'))
    expect(legalMoves(p)).not.toContainEqual(move('e3','c5'))
    expect(attacked(p.board,square('f5'),'white')).toBe(true)
    expect(attackersTo(p.board,square('f5'),King,'white')).toContain(square('e3'))
  })

  it('a borrowed capture on the original corner consumes its castling right', () => {
    const s = create(positionFrom({e1:King,h1:Rook,a8:-King,h4:-Bishop},'black',1))
    const paid = next(s,'h4','h1')
    expect(paid.log[0].borrowed).toBe(true)
    expect(paid.position.castle).toBe(0)
  })

  it('replays a natural mate, a repetition, a stalemate and the two-kings ending on the same core', () => {
    const s = create()
    const line = [command('g1','f3'),command('g8','f6'),command('f3','g1'),command('f6','g8')]
    const end = [...line,...line].reduce((state,c) => apply(state,c),s)
    expect(end.end?.reason).toBe('repetition')
    expect(end.log.reduce((state,e) => apply(state,{kind:'move',move:e.move}),s)).toEqual(end)
    expect(valid(JSON.parse(JSON.stringify(end)))).toBe(true)
    const mate = create(positionFrom({a8:-King,c6:King,b6:Queen}))
    expect(next(mate,'b6','b7').end?.reason).toBe('checkmate')
    expect(create(positionFrom({a8:-King,c6:King,c7:Queen},'black')).end?.reason).toBe('stalemate')
    expect(create(positionFrom({a8:-King,h1:King})).end?.reason).toBe('bare-kings')
  })

  it('checks semantic and historical identity, with separate terminal and draw commands', () => {
    const s = create()
    expect(positionKey(s.position)).toContain(VERSION)
    expect(searchKey(s)).not.toBe(searchKey({...s,repetition:{[positionKey(s.position)]:2}}))
    expect(searchKey(s)).not.toBe(searchKey({...s,position:{...s.position,quiet:7}}))
    expect(create({...s.position,quiet:100}).end?.reason).toBe('quiet')
    const offer = apply(s,{kind:'offer-draw'})
    expect(accepts(offer,{kind:'accept-draw'},'white')).toBe(false)
    expect(apply(offer,{kind:'accept-draw'},'black').end?.reason).toBe('agreement')
    expect(actions(apply(s,{kind:'resign'},'black'))).toEqual([])
    expect(valid({...s,version:'borrowed-strike@2'})).toBe(false)
    expect(accepts(s,{kind:'move',move:{from:8,to:16,x:1}})).toBe(false)
    expect(play(s.position,move('b1','c3')).board[square('c3')]).toBe(Knight)
  })
})
