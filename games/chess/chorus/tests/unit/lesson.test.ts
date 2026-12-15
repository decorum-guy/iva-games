import { describe, expect, it } from 'vitest'
import { applyAction, legalActions, parseSquare, previewAction, representativeActions, squareName, type PlayAction } from '../../src/core'
import { lessonAt, lessons, passing, readOrderFrame, rehearsal } from '../../src/ui/tutorial'

const ready = (index:number) => {
  const lesson = lessonAt(index)
  return representativeActions(lesson.state()).find(lesson.accept) as PlayAction
}

describe('Chorus orders', () => {
  it('continues the opening through a real reply and reports stationary pieces and simultaneous captures', () => {
    const first = rehearsal({index:0,action:ready(0)})
    expect(first.state.history.at(-1)?.moves).toHaveLength(8)
    const second = lessons[1].state()
    expect(applyAction(first.state,second.history.at(-1)!.action)).toEqual(second)
    expect(rehearsal({index:1,action:ready(1)}).state.history.at(-1)?.moves.map(m=>squareName(m.to)).sort()).toEqual(['c3','h3'])
    const third = rehearsal({index:2,action:ready(2)}).state
    expect(third.pieces.some(p=>p.square===parseSquare('a1'))).toBe(true)
    expect(third.history.at(-1)?.moves).toHaveLength(1)
    expect(rehearsal({index:3,action:ready(3)}).state.history.at(-1)?.captures).toHaveLength(2)
    expect(passing.state().epOffers).toHaveLength(2)
    expect(rehearsal({index:lessons.length,action:ready(lessons.length)}).state.history.at(-1)?.captures).toHaveLength(2)
  })
  it('round-trips both promotion choices in all sixteen combinations', () => {
    const index=4, board=lessons[index].state()
    const actions=legalActions(board).filter(lessons[index].accept) as PlayAction[]
    expect(actions).toHaveLength(16)
    for (const action of actions) {
      const selected=previewAction(board,action)![0].id
      const choice={index,selected,pending:action}
      expect(readOrderFrame(choice)).toMatchObject(choice)
      expect(readOrderFrame({index,selected:'unknown',pending:action})).toBeNull()
      expect(rehearsal({index,action}).solved).toBe(true)
    }
  })
  it('distinguishes a coordinated mate, a stalemate and a possible escape', () => {
    const index=5
    const cases=representativeActions(lessons[index].state()).filter(a=>a.kind==='order'||a.kind==='king')
    const results=cases.map(action=>rehearsal({index,action}))
    expect(results.filter(x=>x.solved)).toHaveLength(1)
    expect(results.find(x=>x.solved)?.state.result?.reason).toBe('checkmate')
    expect(results.some(x=>x.state.result?.reason==='stalemate')).toBe(true)
    expect(results.some(x=>x.reply!==undefined)).toBe(true)
  })
})
