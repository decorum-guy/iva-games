import { expect, it } from 'vitest'
import { square } from '@chess-2/engine-sdk/geometry'
import { lessonBoard, restore } from '../src/ui/lesson'

it('replays all three actual coin branches from either half without drawing a fresh coin', () => {
  for (const right of [false,true]) for (const result of ['missed','taken','escaped'] as const) {
    const frame = {step:1 as const,result,right}
    const state = lessonBoard(frame)
    expect(restore(frame)).toEqual(frame)
    expect(state.history[0].coins).toHaveLength(result === 'missed' ? 1 : 2)
    expect(state.history[0].captured !== 0).toBe(result === 'taken')
    expect(lessonBoard(restore(JSON.parse(JSON.stringify(frame)))!)).toEqual(state)
  }
  expect(lessonBoard({step:0,result:'split'}).pairs).toEqual([[square('d6'),square('f6')]])
  expect(restore({step:3,result:'safe',to:square('e2')})).toBeNull()
  for (const to of ['d1','d2','f1','f2']) {
    const frame = restore({step:3,result:'safe',to:square(to)})
    expect(frame).toBeTruthy()
    expect(lessonBoard(frame!).history[0].coins).toHaveLength(0)
  }
})
