import { describe, expect, it } from 'vitest'
import { Bishop, King, Knight, Pawn, Queen, Rook, name, square } from '@chess-2/engine-sdk/geometry'
import {
  VERSION, accepts, actions, apply, checked, create, legalMoves, moves, play, positionFrom,
  positionKey, preview, pseudoMoves, searchKey, stakes, startPosition, valid,
} from '../src/core/rules'
import type { Move, Position, Stake, State } from '../src/core/rules'

const move = (from: string, to: string, promotion?: number): Move =>
  promotion === undefined ? { from: square(from), to: square(to) } : { from: square(from), to: square(to), promotion }
const command = (from: string, to: string, promotion?: number) => ({ kind: 'move' as const, move: move(from, to, promotion) })
const next = (state: State, from: string, to: string, promotion?: number) => apply(state, command(from, to, promotion))
const prices = [0,1,3,3,5,9]
const kinds: Record<Stake, number[]> = {
  'queen-pawn':[Queen,Pawn], 'rook-pawn':[Rook,Pawn], 'queen-knight':[Queen,Knight],
}
describe('one open deal for the lifetime of the game', () => {
  it.each(stakes)('%s deals six distinct opposing pairs at equal total cost', stake => {
    const pawnFiles = new Set<number>(), assignments = new Set<string>()
    for (let seed = 0; seed < 144; seed++) {
      const p = startPosition(seed, stake), { pairs,board } = p
      expect(pairs).toHaveLength(6)
      const squares = pairs.flatMap(pair => [pair.white,pair.black])
      expect(new Set(squares).size).toBe(12)
      expect(pairs.map(pair => pair.id)).toEqual([1,2,3,4,5,6])
      expect(pairs.slice(0,2).map(pair => [board[pair.white], -board[pair.black]])).toEqual([kinds[stake], [...kinds[stake]].reverse()])
      for (const pair of pairs.slice(2)) expect(prices[board[pair.white]]).toBe(prices[-board[pair.black]])
      expect(pairs.slice(2).filter(pair => board[pair.white] === Pawn).length).toBeLessThanOrEqual(2)
      expect(pairs.reduce((diff,pair) => diff + prices[board[pair.white]] - prices[-board[pair.black]],0)).toBe(0)
      pairs.flatMap(pair => [pair.white,pair.black]).forEach(at => {
        if (Math.abs(board[at]) === Pawn) pawnFiles.add(at % 8)
      })
      assignments.add(positionKey(p))
    }
    expect(pawnFiles.size).toBe(8)
    expect(assignments.size).toBe(144)
  })

  it('draws each of the three stakes from a bound of three and samples uniformly among eligible concrete pairs', () => {
    const calls: number[] = []
    const position = startPosition(n => { calls.push(n); return n - 1 })
    expect(calls.slice(0,5)).toEqual([3,1,2,2,1])
    // After both Q↔N stakes: 8×8 pawn, 3×3 minor and 2×2 rook candidates.
    expect(calls[5]).toBe(77)
    expect(Math.abs(position.board[position.pairs[0].black])).toBe(Knight)
    for (let i=0;i<3;i++) {
      let count = 0
      const p = startPosition(() => count++ === 0 ? i : 0)
      expect([p.board[p.pairs[0].white],-p.board[p.pairs[0].black]]).toEqual(kinds[stakes[i]])
    }
  })

  it('never draws during moves, position reconstruction or replay', () => {
    let count = 0
    const p = startPosition(n => { ++count; return n - 1 })
    const afterDeal = count, s = create(p)
    const result = next(next(s,'e2','e4'),'e7','e5')
    expect(result.initialPairs).toEqual(s.initialPairs)
    expect(valid(JSON.parse(JSON.stringify(result)))).toBe(true)
    const restored = create({ ...startPosition(1), pairs: result.initialPairs })
    expect(result.log.reduce((state,entry) => apply(state,{kind:'move',move:entry.move}),restored)).toEqual(result)
    expect(count).toBe(afterDeal)
    expect(create(42)).toEqual(create(42))
    expect(create(43).initialPairs).not.toEqual(create(42).initialPairs)
  })
})

describe('six book studies, both losses before checking king safety', () => {
  it('taking insured a4 pays with h5 queen; blocking keeps both original links', () => {
    const pos = positionFrom({g1:King,d1:Queen,a4:Pawn,e8:-King,h5:-Queen,c6:-Bishop,a6:-Pawn},
      'black',0,[['a4','h5'],['d1','a6']])
    const s = create(pos), action = move('c6','a4')
    expect(preview(pos,action)).toEqual({
      victim:{at:square('a4'),piece:Pawn},twin:{at:square('h5'),piece:-Queen},mutual:false,
    })
    const paid = next(s,'c6','a4')
    expect(paid.position.board[square('a4')]).toBe(-Bishop)
    expect(paid.position.board[square('h5')]).toBe(0)
    expect(paid.position.pairs).toEqual([pos.pairs[1]])
    expect(paid.log[0].losses.map(loss => loss.reason)).toEqual(['capture','twin'])
    const block = next(s,'a6','a5')
    expect(block.position.pairs).toHaveLength(2)
    expect(block.position.pairs[1].black).toBe(square('a5'))
    expect(accepts(block,command('a4','a5'))).toBe(false)
    expect(s.position).toEqual(pos)
  })

  it('Nc3×d5+ removes own screen from e3 and discovers the rook check', () => {
    const pos = positionFrom({ g1:King,e1:Rook,e3:Bishop,c3:Knight,e8:-King,d5:-Knight },'white',0,[['e3','d5']])
    const withoutPayment = next(create({...pos,pairs:[]}), 'c3','d5')
    expect(withoutPayment.log[0].check).toBe(false)
    const paid = next(create(pos),'c3','d5')
    expect(paid.position.board[square('e3')]).toBe(0)
    expect(paid.position.board[square('d5')]).toBe(Knight)
    expect(paid.position.pairs).toEqual([])
    expect(paid.log[0].check).toBe(true)
  })

  it('forbidden payment uncovers check on own king; rejected command preserves both sides', () => {
    const pos = positionFrom({ e1:King,e2:Rook,c3:Knight,a8:-King,e8:-Rook,d5:-Pawn },'white',0,[['e2','d5']])
    const action = move('c3','d5'), s = create(pos)
    expect(pseudoMoves(pos)).toContainEqual(action)
    expect(checked(play(pos,action),'white')).toBe(true)
    expect(moves(s)).not.toContainEqual(action)
    expect(() => next(s,'c3','d5')).toThrow('illegalCommand')
    expect(s.position).toEqual(pos)
    expect(accepts(create({...pos,pairs:[]}),command('c3','d5'))).toBe(true)
  })

  it('mutual capture on rank eight is a single move without any promotion choices', () => {
    const s = create(positionFrom({ g1:King,b7:Pawn,h8:-King,a8:-Rook },'white',0,[['b7','a8']]))
    const visiting = moves(s).filter(m => m.from === square('b7') && m.to === square('a8'))
    expect(visiting).toEqual([move('b7','a8')])
    expect(accepts(s,command('b7','a8',Queen))).toBe(false)
    const paid = next(s,'b7','a8')
    expect(paid.position.board[square('a8')]).toBe(0)
    expect(paid.position.board[square('b7')]).toBe(0)
    expect(paid.log[0].losses).toEqual([
      {reason:'capture',piece:-Rook,at:square('a8')},{reason:'twin',piece:Pawn,at:square('a8')},
    ])
    expect(paid.end).toEqual({winner:null,reason:'bare-kings'})
  })

  it('en passant charges for the actual passed pawn and consumes the missing corner rook right', () => {
    const p = positionFrom({ e1:King,a1:Rook,e5:Pawn,h8:-King,d7:-Pawn },'black',2,[['a1','d7']])
    const passed = next(create(p),'d7','d5')
    expect(passed.position.ep).toBe(square('d6'))
    expect(passed.position.pairs[0].black).toBe(square('d5'))
    const paid = next(passed,'e5','d6')
    expect(paid.position.board[square('d6')]).toBe(Pawn)
    expect([square('d5'),square('a1')].map(at => paid.position.board[at])).toEqual([0,0])
    expect(paid.position.castle).toBe(0)
    expect(paid.position.quiet).toBe(0)
    expect(paid.log[1].losses).toEqual([
      {reason:'capture',at:square('d5'),piece:-Pawn},{reason:'twin',at:square('a1'),piece:Rook},
    ])
    expect(accepts(create({...passed.position,ep:-1}),command('e5','d6'))).toBe(false)
  })

  it('promoting a paired pawn preserves its link; the new queen can still be removed through its partner', () => {
    const s = create(positionFrom({ g1:King,a7:Pawn,h8:-King,h7:-Pawn },'white',0,[['a7','h7']]))
    expect(accepts(s,command('a7','a8'))).toBe(false)
    const after = next(s,'a7','a8',Queen)
    expect(after.log[0].check).toBe(true)
    expect(after.position.pairs).toEqual([{id:1,white:square('a8'),black:square('h7')}])
    expect(after.initialPairs).toEqual([{id:1,white:square('a7'),black:square('h7')}])
    const variant = create(positionFrom({g1:King,a8:Queen,h6:Rook,g7:-King,h7:-Pawn},'white',0,[['a8','h7']]))
    expect(next(variant,'h6','h7').position.board[square('a8')]).toBe(0)
  })
})

describe('ordinary geometry, paired identities and adjudication', () => {
  it.each([
    ['white','e1','g1','h1','f1',1], ['white','e1','c1','a1','d1',2],
    ['black','e8','g8','h8','f8',4], ['black','e8','c8','a8','d8',8],
  ] as const)('castling %s %s–%s moves the paired rook from %s to %s', (side,from,to,corner,landing,right) => {
    const pos = side === 'white'
      ? positionFrom({[from]:King,[corner]:Rook,a8:-King,d7:-Pawn},side,right,[[corner,'d7']])
      : positionFrom({[from]:-King,[corner]:-Rook,h1:King,d2:Pawn},side,right,[['d2',corner]])
    const castled = next(create(pos),from,to)
    expect(castled.position.pairs[0][side]).toBe(square(landing))
    expect(castled.position.castle).toBe(0)
    expect(accepts(create({...pos,castle:0}),command(from,to))).toBe(false)
  })

  it('king can capture a linked opponent only if both removals leave its destination safe', () => {
    const p = positionFrom({ e1:King,c2:Rook,a8:-King,e2:-Pawn },'white',0,[['c2','e2']])
    const legal = next(create(p),'e1','e2')
    expect(legal.position.board[square('e2')]).toBe(King)
    const unshield = positionFrom({ e1:King,e4:Rook,a8:-King,e8:-Rook,e2:-Pawn },'white',0,[['e4','e2']])
    expect(accepts(create(unshield),command('e1','e2'))).toBe(false)
  })

  it('keys preserve legal en passant only, including the additional self-check caused by the payment', () => {
    const p = positionFrom({e1:King,e2:Rook,f5:Pawn,a8:-King,e8:-Rook,g5:-Pawn},'white',0,[['e2','g5']],square('g6'))
    const no = {...p,ep:-1}
    expect(pseudoMoves(p)).toContainEqual(move('f5','g6'))
    expect(legalMoves(p)).not.toContainEqual(move('f5','g6'))
    expect(positionKey(p)).toBe(positionKey(no))
    const free = { ...p, pairs:[] }
    expect(legalMoves(free)).toContainEqual(move('f5','g6'))
    expect(positionKey(free)).not.toBe(positionKey({...free,ep:-1}))
  })

  it('only coordinates of live relationships affect repetition, not labels, array order, or deal seed', () => {
    const pos = startPosition(13)
    expect(positionKey({...pos,pairs:pos.pairs.map((pair,i) => ({...pair,id:6-i})).reverse()})).toBe(positionKey(pos))
    const changed = pos.pairs.map(pair => ({...pair}))
    ;[changed[0].black,changed[1].black] = [changed[1].black,changed[0].black]
    expect(positionKey({...pos,pairs:changed})).not.toBe(positionKey(pos))
    const s = create(pos)
    expect(searchKey(s)).toContain(VERSION)
    expect(searchKey(s)).not.toBe(searchKey({...s,repetition:{[positionKey(pos)]:2}}))
    expect(searchKey(s)).not.toBe(searchKey({...s,position:{...pos,quiet:7}}))
  })

  it('replays a complete cycle from the initial deal and counts its third occurrence', () => {
    const s = create(11)
    const line = [command('g1','f3'),command('g8','f6'),command('f3','g1'),command('f6','g8')]
    const once = line.reduce((state,action) => apply(state,action),s)
    const done = line.reduce((state,action) => apply(state,action),once)
    expect(once.repetition[positionKey(s.position)]).toBe(2)
    expect(done.end).toEqual({reason:'repetition',winner:null})
    expect(done.position.pairs).toEqual(s.position.pairs)
    expect(actions(done)).toEqual([])
    expect(valid(JSON.parse(JSON.stringify(done)))).toBe(true)
  })

  it('bare kings, mate, stalemate, quiet and social endings stay distinct', () => {
    const diagram = (p:Position) => create(p).end?.reason
    expect(diagram(positionFrom({a1:King,h8:-King}))).toBe('bare-kings')
    expect(diagram(positionFrom({a8:-King,c6:King,b7:Queen},'black'))).toBe('checkmate')
    expect(diagram(positionFrom({a8:-King,c6:King,c7:Queen},'black'))).toBe('stalemate')
    expect(diagram({...startPosition(1),quiet:100})).toBe('quiet')
    const s = create(11), offer = apply(s,{kind:'offer-draw'})
    expect(accepts(offer,{kind:'accept-draw'},'white')).toBe(false)
    expect(apply(offer,{kind:'accept-draw'},'black').end?.reason).toBe('agreement')
    expect(apply(s,{kind:'resign'},'black').end?.winner).toBe('white')
  })

  it('refuses corrupt links, versions and commands without changing the state', () => {
    const s = create(21), p = s.position
    for (const white of [p.pairs[1].white,square('e1'),square('a4'),square('a8')]) {
      const bad = { ...p,pairs:[{...p.pairs[0],white},...p.pairs.slice(1)] }
      expect(valid({...s,position:bad})).toBe(false)
    }
    expect(valid({...s,version:'doubles@2'})).toBe(false)
    expect(accepts(s,{kind:'move',move:{from:8,to:16,x:1}})).toBe(false)
    expect(accepts(s,actions(s)[0],'black')).toBe(false)
    expect(s.log).toEqual([])
    expect(p.pairs.map(pair => name(pair.white))).toHaveLength(6)
  })
})
