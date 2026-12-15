import { describe, expect, it } from 'vitest'
import { Bishop as B, King as K, Knight as N, name, opposite, Pawn as P, Queen as Q, Rook as R, square } from '@chess-2/engine-sdk/geometry'
import { actions, actor, advance, agentSquare, apply, capture, ending, inCheck, initial, key, positionKey, seamPath, view } from '../src/rules'
import { boardAt } from '../src/panels'
import { lessonActions, lessonBoard, lessons, restoreLesson, spyFixture, study } from '../src/lessons'
import { choose, presets } from '../src/engine'
import type { Action, Game, Market, State } from '../src/types'
const turn = (s: State, text: string, reveal = false, promotion?: number) => apply(s, {
  kind: reveal ? 'reveal' : 'move', from: square(text.slice(0,2)), to: square(text.slice(2)), ...(promotion ? {promotion} : {}),
}, actor(s))
const market = (w = 0, b = 0, pawn = 1): Market => ({game:'market',score:{white:w,black:b},prices:[0,pawn,3,3,5,9],lead:null})
const seam = (row: number | null) => ({game:'seam' as const,row})
describe('Market', () => {
  it('pays old price, crosses eight and gives one reply', () => {
    const s = lessons('market')[0].state, claim = turn(s,'a4a6')
    expect(claim.special).toMatchObject({prices:[0,6,3,3,5,9],score:{white:12,black:3},lead:'white'})
    expect(turn(claim,'f8f2')).toMatchObject({special:{lead:null,score:{black:6}},result:null})
    expect(turn(claim,'g8h7').result).toEqual({winner:'white',reason:'lead'})
    expect(turn(turn(turn(turn(s,'f2g3'),'f8f6'),'a4a6'),'f6a6').special).toMatchObject({lead:null,score:{white:12,black:8}})
  })
  it('mate on the reply overrides the lead; a new lead and stalemate draw', () => {
    const s = study({g1:K,f2:P,g2:P,h2:P},{h8:K,b2:R},'black',{...market(9),lead:'white'})
    expect(turn(s,'b2b1').result).toEqual({winner:'black',reason:'mate'})
    expect(turn(study({g6:K,b7:Q},{h8:K,f7:P},'white',market(7)),'b7f7').result?.reason).toBe('stalemate')
  })
  it('scores en passant and promotion by the real victim', () => {
    const s = turn(study({e1:K,e5:P},{e8:K,d5:P},'white',market(0,0,4),square('d6')),'e5d6')
    expect(s.position.board[square('d5')]).toBe(0)
    expect(s.special).toMatchObject({score:{white:4},prices:[0,5,3,3,5,9]})
    const d = market(); d.prices[R] = 6
    expect(turn(study({g1:K,b7:P},{h8:K,a8:R},'white',d),'b7a8',false,Q).special).toMatchObject({score:{white:6},prices:[0,1,3,3,7,9]})
  })
  it('awaits the last king reply when eight is reached', () => {
    const s = turn(study({c4:K},{h8:K,d5:P},'white',market(7,0,2)),'c4d5')
    expect(s.result).toBeNull(); expect(turn(s,'h8g8').result?.reason).toBe('lead')
    expect(turn(study({c4:K},{h8:K,d5:P},'white',market(4,0,2)),'c4d5').result?.reason).toBe('kings')
  })
})
describe('Seam', () => {
  it('moves and closes the shared row; alternate paths are one action', () => {
    const s = turn(lessons('seam')[0].state,'e3e4'), kept = turn(s,'g8f6')
    expect(turn(kept,'a4h4').history.at(-1)?.path?.map(name)).toEqual(['h4'])
    expect(() => turn(turn(s,'d7d6'),'a4h4')).toThrow()
    expect(seamPath(Array(64).fill(0),square('a4'),square('e4'))?.map(name)).toEqual(['b4','c4','d4','e4'])
    const opened = study({e1:K,a4:Q},{e8:K},'white',seam(3))
    expect(actions(opened).filter(a => key(a) === 'movea4h4')).toHaveLength(1)
  })
  it('can close check and cannot open self-check', () => {
    const s = lessons('seam')[2].state; expect(inCheck(s.position,s.special)).toBe(true)
    const rescued = turn(s,'e2e3'); expect(inCheck(rescued.position,rescued.special,'white')).toBe(false)
    expect(() => turn(study({a4:K,e3:P},{e8:K,h4:R,f4:P},'white',seam(5)),'e3e4')).toThrow()
  })
  it('changes the rank on noncapture promotion only, respects final castling position and en passant', () => {
    const s = study({g1:K,a7:P},{h8:K,b8:B,d8:N},'white',seam(3))
    const quiet = turn(s,'a7a8',false,R), taking = turn(s,'a7b8',false,R)
    expect(quiet.special).toEqual(seam(7)); expect(inCheck(quiet.position,quiet.special)).toBe(true)
    expect(taking.special).toEqual(seam(3)); expect(inCheck(taking.position,taking.special)).toBe(false)
    const castle = study({e1:K,d1:B,h1:R},{e8:K,a1:R},'white',seam(0),-1,1)
    expect(() => turn(castle,'e1g1')).toThrow()
    expect(turn({...castle,special:seam(null)},'e1g1').position.board[square('f1')]).toBe(R)
    const ep = turn(study({e1:K,e4:P},{e8:K,d4:P},'black',seam(3),square('e3')),'d4e3')
    expect(ep.special).toEqual(seam(3)); expect(ep.position.board[square('e4')]).toBe(0)
  })
})
describe('Impostor', () => {
  it('conceals the opponent selection, carries the original identity, and discloses it at the end', () => {
    const s = apply(initial('impostor'),{kind:'recruit',origin:square('g8')},'white')
    expect(view(s,'black').special).toMatchObject({picks:{white:null,black:null}})
    expect(view(s,'black')).not.toHaveProperty('repetitions')
    expect(view(s,'black')).not.toHaveProperty('publicCounts')
    const picked = apply(s,{kind:'recruit',origin:square('b1')},'black')
    expect(actor(picked)).toBe('white')
    const next = turn(turn(picked,'e2e4'),'g8f6')
    if (next.special.game !== 'impostor') throw Error()
    expect(agentSquare(next.special,'white')).toBe(square('f6'))
    expect(view(apply(next,{kind:'resign'},'black'),'white').special).toMatchObject({picks:{black:square('b1')}})
  })
  it('requires an empty protected landing square and opens the checking file', () => {
    const s=lessons('impostor')[1].state, transition=turn(s,'e3g5',true)
    expect(transition.position.board[square('g5')]).toBe(-B); expect(inCheck(transition.position,transition.special)).toBe(true)
    expect(turn(transition,'e1f2').result).toBeNull()
    for (const [at,piece] of [['g5',P],['h6',0]] as const) {
      const bad=structuredClone(s); bad.position.board[square(at)]=piece
      expect(() => turn(bad,'e3g5',true)).toThrow()
    }
  })
  it('counts an actual hidden defence, forbids self-check and expires a captured agent', () => {
    const s=lessons('impostor')[2].state
    expect(actions(s).map(key)).toEqual(['revealc3a2'])
    const after=turn(s,'c3a2',true); expect(inCheck(after.position,after.special,'white')).toBe(false)
    expect(() => turn(s,'c3a4',true)).toThrow()
    const exhausted=structuredClone(s.special)
    if(exhausted.game!=='impostor') throw Error()
    exhausted.revealed.white=true
    expect(ending(s.position,exhausted,null,1)).toEqual({winner:'black',reason:'mate'})
    expect(() => turn(study({e1:K,h3:P},{h8:K,e8:R,e3:N},'white',spyFixture('white','b8','e3')),'e3g4',true)).toThrow()
    const lost=turn(study({g1:K,a1:R},{g8:K,a5:N},'white',spyFixture('white','b8','a5')),'a1a5')
    if(lost.special.game!=='impostor') throw Error()
    expect(agentSquare(lost.special,'white')).toBe(-1)
    expect(view(lost,'black').special).toMatchObject({picks:{white:null}})
  })
})
describe('Shared contracts', () => {
  it('checks every tutorial operation through the normal core and reconstructs the board', () => {
    for(const g of ['market','seam','impostor'] as const) for(const lesson of lessons(g)) {
      const next=apply(lesson.state, lesson.action, actor(lesson.state))
      expect(boardAt(view(next,'white'),0)).toEqual(lesson.state.position.board)
    }
  })
  it('replays the exact recruit, alternatives and reply from a compact lesson journal', () => {
    for (const id of ['market','seam','impostor'] as const) {
      const course = lessons(id)
      for (const [index, stage] of course.entries()) {
        for (const move of lessonActions(stage)) {
          const frame = { index, phase:'after' as const, choice:key(move), flipped:true }
          expect(restoreLesson(course, JSON.parse(JSON.stringify(frame)))).toEqual(frame)
          expect(lessonBoard(stage, frame)).toEqual(apply(stage.state, move, actor(stage.state)))
        }
        expect(restoreLesson(course, {index,phase:'action',draft:'bogus'})).toBeNull()
        for (const pair of [stage.context, stage.title, stage.instruction, stage.retry, stage.after]) {
          expect(pair[0]).toMatch(/[а-яё]/i)
          expect(pair[1]).not.toMatch(/[а-яё]/i)
        }
      }
    }
    const spy = lessons('impostor')
    expect(lessonActions(spy[0])).toHaveLength(4)
    expect(lessonBoard(spy[1], {index:1,phase:'variation'}).position.board[square('e3')]).toBe(-R)
    const seam = lessons('seam')
    expect(lessonBoard(seam[0], {index:0,phase:'reply'}).position).toEqual(seam[1].state.position)
    expect(lessonBoard(seam[0], {index:0,phase:'variation'}).special).toMatchObject({row:5})
    const market = lessons('market')
    expect(lessonBoard(market[0], {index:0,phase:'after'}).special).toEqual(market[1].state.special)
    expect(lessonBoard(market[1], {index:1,phase:'variation'}).result).toEqual({winner:'white',reason:'lead'})
  })
  it('settles repetition, and only the other side can accept a draw', () => {
    let s=initial('market')
    for(let i=0;i<2;i++) for(const m of ['g1f3','g8f6','f3g1','f6g8']) s=turn(s,m)
    expect(s.result?.reason).toBe('repeat')
    const offered=apply(initial('seam'),{kind:'offer-draw'},'black')
    expect(() => apply(offered,{kind:'accept-draw'},'black')).toThrow()
    expect(apply(offered,{kind:'accept-draw'},'white').result?.reason).toBe('agreement')
    expect(positionKey(s.position,seam(3))).not.toBe(positionKey(s.position,seam(2)))
  })
  it('runs real searches at ten budgets and chooses a forced market win or defensive defection', () => {
    expect(new Set(presets.map(p=>p.maxNodes)).size).toBe(10); expect(new Set(presets.map(p=>p.elo)).size).toBe(10)
    const marketMate=study({g1:K,f2:P,g2:P,h2:P},{h8:K,b2:R},'black',{...market(9),lead:'white'})
    const spy=lessons('impostor')[2].state
    const seamRescue=lessons('seam')[2].state
    for(const s of [marketMate,spy,seamRescue]) {
      const decision=choose(view(s,actor(s)),10,{nodeLimit:1500,now:()=>0,random:()=>0.5})
      expect(decision.diagnostics.nodes).toBeGreaterThan(0)
      const next=advance(s,decision.command!)
      if(s===marketMate) expect(next.result?.reason).toBe('mate')
      else expect(inCheck(next.position,next.special,opposite(next.position.turn))).toBe(false)
      if(s===spy) expect(decision.command?.kind).toBe('reveal')
    }
  })
  it('never sends secret identities to an opposing search and initial positions are playable', () => {
    const choices: Action[]=[{kind:'recruit',origin:square('b8')},{kind:'recruit',origin:square('f1')}]
    const seeded=(game:Game)=>initial(game)
    const start=seeded('impostor'); const a=advance(start, choices[0])
    const x=advance(a,choices[1]), y=advance(a,{kind:'recruit',origin:square('b1')})
    expect(view(x,'white')).toEqual(view(y,'white'))
    expect(choose(view(x,'white'),5,{nodeLimit:80,now:()=>0,random:()=>.4}).command).toEqual(choose(view(y,'white'),5,{nodeLimit:80,now:()=>0,random:()=>.4}).command)
    expect(actions(x)).toHaveLength(20); expect(actions(seeded('seam'))).toHaveLength(20)
    const p=seeded('market').position
    expect(capture(p,{from:square('e2'),to:square('e4')})).toBe(0)
  })
})
