import { describe, expect, it } from 'vitest'
import { Bishop, King, Knight, Pawn, Queen, Rook, name, square } from '@chess-2/engine-sdk/geometry'
import {
  VERSION, accepts, actions, apply, attacked, checked, create, isLight, legalMoves, moves,
  play, positionFrom, positionKey, pseudoFrom, reach, searchKey, startPosition, valid,
} from '../src/core/rules'
import type { Move, Side, State } from '../src/core/rules'

const move = (from: string, to: string, promotion?: number): Move =>
  promotion === undefined ? { from: square(from), to: square(to) } : { from: square(from), to: square(to), promotion }
const command = (from: string, to: string, promotion?: number) => ({ kind: 'move' as const, move: move(from, to, promotion) })
const next = (state: State, from: string, to: string, promotion?: number) => apply(state, command(from, to, promotion))

describe('book 1.0 studies', () => {
  it('e3×e4 changes pawn attacks while both quiet diagonals retain the dark form', () => {
    const start = create(positionFrom({ g1: King, e3: Pawn, g8: -King, e4: -Pawn }))
    expect(reach(start.position.board, square('e3')).map(name)).toEqual(['e4'])
    for (const to of ['d4', 'f4']) {
      const after = next(start, 'e3', to)
      expect(isLight(square(to))).toBe(false)
      expect(reach(after.position.board, square(to)).map(name)).toEqual([to[0] + '5'])
    }
    const after = next(start, 'e3', 'e4')
    expect(isLight(square('e4'))).toBe(true)
    expect(reach(after.position.board, square('e4')).map(name).sort()).toEqual(['d5', 'f5'])
    expect(after.log[0]).toMatchObject({ piece: Pawn, captured: -Pawn })
    expect(accepts(start, command('e3', 'e5'))).toBe(false)
  })

  it('Nb1–c3+ attacks along c; Rd7–c7 blocks and changes into a short rook', () => {
    const initial = create(positionFrom({ e1: King, b1: Knight, c8: -King, d7: -Rook }))
    expect(checked(initial.position, 'black')).toBe(false)
    const attack = next(initial, 'b1', 'c3')
    expect(attack.log[0].check).toBe(true)
    expect(accepts(attack, command('d7', 'd6'))).toBe(false)
    const block = next(attack, 'd7', 'c7')
    expect(checked(block.position, 'black')).toBe(false)
    expect(reach(block.position.board, square('c7'))).not.toContain(square('c3'))
  })

  it('e4 bishop can step quietly to d4 but does not attack the king there', () => {
    const initial = create(positionFrom({ c4: King, h8: -King, e4: -Bishop }))
    expect(pseudoFrom(initial.position, square('e4'))).toContainEqual(move('e4', 'd4'))
    expect(attacked(initial.position.board, square('d4'), 'black')).toBe(false)
    const safe = next(initial, 'c4', 'd4')
    expect(checked(safe.position, 'white')).toBe(false)
    expect(pseudoFrom(safe.position, square('e4'))).not.toContainEqual(move('e4', 'd4'))
  })

  it('b7–b8 chooses one of four promotions; only the dark knight gives a distant rank check', () => {
    const start = create(positionFrom({ h1: King, b7: Pawn, h8: -King }))
    expect(accepts(start, command('b7', 'b8'))).toBe(false)
    expect(accepts(start, command('b7', 'b8', King))).toBe(false)
    for (const kind of [Knight, Bishop, Rook, Queen]) {
      const after = next(start, 'b7', 'b8', kind)
      expect(after.position.board[square('b8')]).toBe(kind)
      expect(after.log[0].check).toBe(kind === Knight)
      expect(after.position.castle).toBe(0)
    }
  })

  it('dark a7 pawn captures straight onto a8 and its light queen gives check', () => {
    const start = create(positionFrom({ e1: King, a7: Pawn, c8: -King, a8: -Rook }))
    const after = next(start, 'a7', 'a8', Queen)
    expect(after.log[0]).toMatchObject({ captured: -Rook, check: true })
    expect(after.position.board[square('a8')]).toBe(Queen)
    const noVictim = create(positionFrom({ e1: King, a7: Pawn, c8: -King }))
    expect(accepts(noVictim, command('a7', 'a8', Queen))).toBe(false)
  })

  it('f4 dark knight attacks the intermediate f1 only and rules out e1–g1', () => {
    const setup = { e1: King, h1: Rook, d8: -King }
    const withKnight = create(positionFrom({ ...setup, f4: -Knight }, 'white', 1))
    expect(['e1', 'f1', 'g1'].map(at => attacked(withKnight.position.board, square(at), 'black'))).toEqual([false, true, false])
    expect(accepts(withKnight, command('e1', 'g1'))).toBe(false)
    expect(accepts(create(positionFrom(setup, 'white', 1)), command('e1', 'g1'))).toBe(true)
  })
})

describe('shape and attack geometry', () => {
  const cases: [number, string, string[], string[], string[]][] = [
    // Origin, quiet destinations, attack destinations and unreachable examples.
    [Pawn, 'e4', ['e5'], ['d5','f5'], ['e6','d4','f4']],
    [Pawn, 'd4', ['c5','e5'], ['d5'], ['d6','d3','c3']],
    [-Pawn, 'e4', ['e3'], ['d3','f3'], ['e2','f5']],
    [-Pawn, 'd4', ['c3','e3'], ['d3'], ['d2','c5']],
    [Knight, 'e4', [], ['f6','g5','g3','f2','d2','c3','c5','d6'], ['e5','h4']],
    [Knight, 'd4', [], ['d1','d8','a4','h4'], ['f5','e5']],
    [Bishop, 'e4', ['d4','f4','e3','e5'], ['a8','h7','b1','h1'], ['g4','g5']],
    [Bishop, 'd4', [], ['c6','f5','e2'], ['h8','d3']],
    [Rook, 'e4', [], ['a4','h4','e1','e8'], ['c6','f5']],
    [Rook, 'd4', [], ['c4','e4','d3','d5','b2','f6','b6','f2'], ['d6','a1','f5']],
    [Queen, 'e4', [], ['a8','e8','h1','a4'], ['f6','g5']],
    [Queen, 'd4', [], ['d6','b2','f5','b3'], ['d7','a1','g4']],
    [King, 'e4', [], ['d3','f3','d4','e5'], ['e6','d6']],
    [King, 'd4', [], ['c3','e3','c4','d5'], ['d6','e6']],
  ]
  it.each(cases)('piece %d on %s distinguishes quiet moves and attacks', (piece, at, quiet, attacks, unreachable) => {
    const pos = positionFrom({ [at]: piece })
    const from = square(at)
    const controls = reach(pos.board, from).map(name)
    const emptyMoves = pseudoFrom(pos, from).map(action => name(action.to))
    for (const to of quiet) {
      expect(emptyMoves).toContain(to)
      expect(controls).not.toContain(to)
      const occupied = positionFrom({ [at]: piece, [to]: -Math.sign(piece) * Knight })
      expect(pseudoFrom(occupied, from)).not.toContainEqual(move(at, to))
    }
    for (const to of attacks) {
      expect(controls).toContain(to)
      expect(attacked(pos.board, square(to), piece > 0 ? 'white' : 'black')).toBe(true)
      const occupied = positionFrom({ [at]: piece, [to]: -Math.sign(piece) * Knight })
      expect(pseudoFrom(occupied, from)).toContainEqual(move(at, to))
    }
    for (const to of unreachable) {
      expect(emptyMoves).not.toContain(to)
      expect(controls).not.toContain(to)
    }
  })

  it('short rays stop at blockers, leaps cross them; own defenders cannot be taken', () => {
    const pos = positionFrom({ d4: Queen, e4: Pawn, e5: -Pawn, e6: -Knight })
    const steps = pseudoFrom(pos, square('d4'))
    expect(steps).toContainEqual(move('d4', 'e6'))
    expect(steps).toContainEqual(move('d4', 'e5'))
    for (const target of ['f6', 'e4', 'f4']) expect(steps).not.toContainEqual(move('d4', target))
    expect(reach(pos.board, square('d4'))).toContain(square('e4'))
  })

  it('a short queen can jump onto light e6 and immediately give a long-file check', () => {
    const s = create(positionFrom({ a1: King, d4: Queen, e8: -King }))
    const after = next(s, 'd4', 'e6')
    expect(isLight(square('e6'))).toBe(true)
    expect(after.log[0].check).toBe(true)
    expect(reach(after.position.board, square('e6'))).toContain(square('e1'))
    expect(pseudoFrom(after.position, square('e6'))).not.toContainEqual(move('e6','d4'))
  })

  it('a pinned bishop still attacks the king destination; adjacent kings can never capture', () => {
    const s = create(positionFrom({ g4: King, e1: Knight, e8: -King, e4: -Bishop }))
    expect(attacked(s.position.board, square('f5'), 'black')).toBe(true)
    expect(accepts(s, command('g4','f5'))).toBe(false)
    const kings = create(positionFrom({ a1: King, a3: -King, h7: Pawn }))
    expect(accepts(kings, command('a1','a2'))).toBe(false)
    expect(moves(s).every(action => Math.abs(s.position.board[action.to]) !== King)).toBe(true)
  })

  it('board and attacks rotate 180 degrees for both armies at start', () => {
    const start = startPosition()
    expect(start.board[square('d8')]).toBe(-King)
    expect(start.board[square('e8')]).toBe(-Queen)
    expect(isLight(square('e8')) && isLight(square('d1'))).toBe(true)
    expect(start.board).toEqual(start.board.slice().reverse().map(piece => -piece || 0))
    expect(start.castle).toBe(15)
    const white = legalMoves(start)
    const black = legalMoves({ ...start, turn:'black' })
    for (const action of white) expect(black).toContainEqual({ from:63-action.from, to:63-action.to })
    expect(black.length).toBe(white.length)
    expect(white.filter(action => start.board[action.from] === Pawn).every(action => (action.to >> 3) === 2)).toBe(true)
  })
})

describe('origin rights and safety in each castle snapshot', () => {
  const data: [Side, string, string, string, string, number][] = [
    ['white','e1','g1','h1','f1',1], ['white','e1','c1','a1','d1',2],
    ['black','d8','f8','h8','e8',4], ['black','d8','b8','a8','c8',8],
  ]
  it.each(data)('%s %s–%s relocates its original rook from %s to %s', (side, from, to, corner, through, right) => {
    const color = side === 'white' ? 1 : -1
    const base = { [from]: color*King, [corner]: color*Rook, [color === 1 ? 'h7':'a2']: -color*King }
    const s = create(positionFrom(base, side, right))
    const after = next(s, from, to)
    expect(after.position.board[square(corner)]).toBe(0)
    expect(after.position.board[square(through)]).toBe(color*Rook)
    expect(after.position.board[square(to)]).toBe(color*King)
    expect(after.position.castle).toBe(0)
    expect(accepts(create(positionFrom(base,side)),command(from,to))).toBe(false)
    const blocked = create(positionFrom({ ...base,[through]:color*Bishop },side,right))
    expect(accepts(blocked,command(from,to))).toBe(false)
  })
  it.each([['b8','c3','b4'],['f8','e3','f4']])('black d8–%s refuses attacks on origin, transit and destination', (to, intermediateThreat, landingThreat) => {
    for (const check of ['d4', intermediateThreat, landingThreat]) {
      const setup = create(positionFrom({ a1: King, d8: -King, a8: -Rook, h8: -Rook, [check]: Knight },'black',12))
      expect(accepts(setup,command('d8',to))).toBe(false)
    }
  })
  it('original rook departure or loss expires its corner; a replacement rook never restores it', () => {
    const setup = positionFrom({ e1: King, h1: Rook, a1: Rook, d8: -King, h7: -Knight },'white',3)
    const out = play(setup, move('h1','h2'))
    expect(out.castle).toBe(2)
    expect(play({ ...out, turn: 'white' },move('h2','h1')).castle).toBe(2)
    const attackedCorner = create(positionFrom({ e1: King, h1: Rook, d8: -King, h2: -Pawn },'black',1))
    const replacement = next(attackedCorner,'h2','h1', Rook)
    expect(replacement.position.castle).toBe(0)
    expect(next(create(setup), 'e1', 'e2').position.castle).toBe(0)
  })
})

describe('end conditions, commands and identity', () => {
  it.each([
    [{ a8: -King, a1: King, b6: Queen }, 'checkmate', 'white'],
    [{ a8: -King, a6: King, b1: Queen }, 'stalemate', null],
    [{ a8: -King, a1: King }, 'bare-kings', null],
  ] as const)('adjudicates a terminal study on creation', (diagram, reason, winner) => {
    const s = create(positionFrom(diagram,'black'))
    expect(s.end).toEqual({ reason, winner })
    expect(actions(s)).toEqual([])
    expect(accepts(s,{kind:'resign'})).toBe(false)
  })

  it('counts the initial position, automatically ends on its third appearance, and replays unchanged', () => {
    const initial = create(positionFrom({ a1: King, h8: -King, d2: Pawn }))
    let s = initial
    const line = [command('a1','a2'),command('h8','h7'),command('a2','a1'),command('h7','h8')]
    for (const action of line) s = apply(s,action)
    expect(s.end).toBeNull()
    expect(s.repetition[positionKey(s.position)]).toBe(2)
    for (const action of line) s = apply(s,action)
    expect(s.end).toEqual({ reason:'repetition',winner:null })
    expect(s.log.reduce((replay, entry) => apply(replay, {kind:'move',move:entry.move}), initial)).toEqual(s)
    expect(initial.log).toEqual([])
    expect(valid(JSON.parse(JSON.stringify(s)))).toBe(true)
  })

  it('counts 100 reversible half-moves and resets the clock on a pawn move or capture', () => {
    const pos = positionFrom({ a1: King, h8:-King, d2:Pawn, c3:-Pawn })
    pos.quiet = 99
    const s = create(pos)
    expect(next(s,'a1','a2').end).toEqual({reason:'quiet',winner:null})
    const after = next(s,'d2','e3')
    expect(after.position.quiet).toBe(0)
    expect(after.end).toBeNull()
    const capture = create({ ...positionFrom({ a1: King, h8:-King, a3:Knight, c3:-Pawn }), quiet:99 })
    expect(next(capture,'a3','c3').position.quiet).toBe(0)
  })

  it('keys include side, rights, base kinds and history as appropriate', () => {
    const s = create()
    const p = s.position
    for (const changes of [{ turn:'black' as const },{ castle:14 },{ board:p.board.map(n => n === Bishop ? Knight : n) }]) {
      expect(positionKey({ ...p,...changes })).not.toBe(positionKey(p))
    }
    expect(positionKey({ ...p,quiet:5 })).toBe(positionKey(p))
    expect(searchKey({ ...s,position:{...p,quiet:5} })).not.toBe(searchKey(s))
    expect(searchKey({ ...s,repetition:{[positionKey(p)]:2} })).not.toBe(searchKey(s))
    expect(searchKey(s)).toContain(VERSION)
  })

  it('enforces draw ownership, automatic decline, out-of-turn resignation, and rejects malformed commands', () => {
    const s = create()
    const offer = apply(s,{kind:'offer-draw'},'white')
    expect(accepts(offer,{kind:'accept-draw'},'white')).toBe(false)
    expect(apply(offer,{kind:'accept-draw'},'black').end).toEqual({reason:'agreement',winner:null})
    const moved = apply(offer,{kind:'move',move:moves(offer)[0]})
    expect(moved.drawOffer).toBe('white')
    expect(apply(moved,{kind:'move',move:moves(moved)[0]}).drawOffer).toBeNull()
    expect(apply(s,{kind:'resign'},'black').end).toEqual({reason:'resign',winner:'white'})
    expect(accepts(s,actions(s)[0],'black')).toBe(false)
    for (const malformed of [null,{kind:'fly'},{kind:'resign',x:1},{kind:'move',move:{from:8,to:16,promotion:0}},
      {kind:'move',move:{from:8,to:16,score:1}},{kind:'move',move:{from:100,to:16}}]) {
      expect(accepts(s,malformed)).toBe(false)
    }
    expect(valid({...s,version:'two-faced@2'})).toBe(false)
    expect(valid({...s,position:{...s.position,board:[]}})).toBe(false)
  })
})
