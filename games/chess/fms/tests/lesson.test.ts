import { expect, it } from 'vitest'
import { checked, sameMove, square } from '@chess-2/engine-sdk/geometry'
import { exercises, lessonState, restoreProgress } from '../src/ui/lesson'
import { apply, moves, score } from '../src/core/rules'

it('teaches only legal moves, replies and recoverable positions', () => {
  for (const [index, e] of exercises.entries()) {
    const start = e.start()
    expect(checked(start.position, start.position.turn === 'white' ? 'black' : 'white'), e.title[0]).toBe(false)
    expect(moves(start).some(m => sameMove(m,e.player)), e.title[0]).toBe(true)
    const s = lessonState({index, phase:'done'})
    expect(s.ply).toBe(e.reply ? 2 : 1)
    expect(restoreProgress({index,phase:'done'})).toEqual({index,phase:'done'})
  }
  expect(restoreProgress({index:-1,phase:'move'})).toBeNull()
  expect(restoreProgress({index:2,phase:'reply'})).toBeNull()
  expect(lessonState({index:1,phase:'reply'}).pending).toEqual([square('f5')])
  expect(score(lessonState({index:1,phase:'done'}),'white')).toBe(1)
  expect(lessonState({index:2,phase:'done'}).filled).toHaveLength(0)
  expect(lessonState({index:3,phase:'done'}).history[0].transfer).toBe('swap')
  expect(lessonState({index:4,phase:'done'}).history[0].instant).toBe(true)
  expect(lessonState({index:5,phase:'done'}).queue).toBe(square('c5'))
  expect(lessonState({index:6,phase:'done'}).end).toEqual({winner:'white',reason:'plan'})
})
it('sponsorship is opt-in and does not give the front pawn a travel permit', () => {
  const s = exercises[5].start()
  const action = {kind:'move' as const,move: exercises[5].player}
  expect(apply({...s,profile:'standard'},action,'white').pending).toEqual([])
  const filed = apply(s,action,'white')
  expect(filed.pending).toEqual([square('c5')])
  expect(filed.files[square('c5')]).toBeUndefined()
})
