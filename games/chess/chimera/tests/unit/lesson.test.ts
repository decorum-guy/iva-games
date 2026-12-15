import { describe, expect, it } from 'vitest'
import { actionKey, applyAction, inCheck, legalMoves, square } from '../../src/core'
import { fusionStep, lessonAccepts, lessons, lessonState, readFusion } from '../../src/ui/tutorial'

describe('Chimera lesson', () => {
  it('carries the same rook and knight through fusion, check and the bishop’s reply', () => {
    for (const [index] of lessons.entries()) {
      const state = lessonState(index)
      const solutions = legalMoves(state).filter(m => lessonAccepts(index,state,m))
      expect(solutions).toHaveLength(1)
      const frame = {index, key:actionKey(solutions[0])}
      expect(readFusion(frame)).toMatchObject(frame)
      const result = fusionStep(frame)
      expect(result.solved).toBe(true)
      if (index<2) {
        const next = lessonState(index+1)
        const reply = next.history.at(-1)!.action
        expect(applyAction(result.state,reply)).toEqual(next)
      }
      if (index===1 || index===2) expect(inCheck(result.state,'black')).toBe(true)
      if (index===2) {
        expect(result.state.board[square('f4')]?.components[0].id).toBe('d3-0')
        expect(result.state.board[square('f7')]?.components[0].id).toBe('d1-0')
      }
      if (index===6) expect(result.state.result?.reason).toBe('checkmate')
    }
  })
  it('distinguishes all four promotions and mate versus stalemate on the same square', () => {
    const promotion = legalMoves(lessonState(5)).filter(m => m.promotion)
    expect(promotion).toHaveLength(4)
    for (const m of promotion) {
      expect(fusionStep({index:5,key:actionKey(m)}).solved).toBe(m.promotion==='N')
    }
    const last = legalMoves(lessonState(6)).filter(m=>m.from===square('g6') && m.to===square('g7'))
    expect(last).toHaveLength(2)
    for (const m of last) {
      const step = fusionStep({index:6,key:actionKey(m)})
      expect(step.state.result?.reason).toBe(m.kind==='move'?'checkmate':'stalemate')
    }
    expect(readFusion({index:6,key:'not-a-move'})).toBeNull()
  })
})
