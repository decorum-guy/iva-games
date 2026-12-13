import { expect, it } from 'vitest'
import { checked, sameMove, square, type Move } from '@chess-2/engine-sdk/geometry'
import { exercises, lessonState, restoreProgress, practiceLimit } from '../src/ui/lesson'
import { instantReplies } from '../src/ui/queue'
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

it('compares capturing the sponsor with giving up an instant second contract', () => {
  const defence = lessonState({index:5,phase:'alternative'})
  expect(defence.history.at(-1)?.blocked).toEqual([square('c5')])
  expect(instantReplies(defence)).toEqual([])
  expect(score(defence,'white')).toBe(1)
  expect(instantReplies(lessonState({index:5,phase:'done'}))).toEqual([exercises[6].player])
  expect(instantReplies(exercises[4].start())).toEqual([exercises[4].player])
  expect(restoreProgress({index:3,phase:'alternative'})).toBeNull()
  const lateBishop = lessonState({index:0,phase:'alternative'})
  const latePawn = lessonState({index:0,phase:'reply'})
  expect(lateBishop.position.board).toEqual(latePawn.position.board)
  expect(lateBishop.files[square('e5')]).toBeUndefined()
  expect(latePawn.files[square('e5')]).toBeTruthy()
  const rook = lessonState({index:4,phase:'alternative'})
  expect(rook.queue).toBeNull()
  expect(rook.filled).toEqual([])
})

const line = (s:string):Move[] => s.split(' ').map(m=>({from:square(m.slice(0,2)),to:square(m.slice(2))}))
it('practice rewards moving the pawn under the bishop, not the reverse order', () => {
  const practice = (s:string) => lessonState({index:6,phase:'practice',turns:line(s)})
  expect(practice('d2d3 b2b4 c1d2').files[square('b4')]).toBeUndefined()
  expect(practice('d2d3 c1d2 b2b4').files[square('b4')]).toBeTruthy()
  const turns = line('d2d3 c1e3 f2f4 f4f5 g2g3 f1g2 g1h3 e1g1')
  const saved = {index:6,phase:'practice',turns} as const
  expect(restoreProgress(saved)).toEqual(saved)
  expect(lessonState(saved).filled).toEqual([square('f5')])
  for (const invalid of [[null],line('e2e5'),[...turns,...line('a2a3')],Array(practiceLimit+1).fill(turns[0])]) {
    expect(restoreProgress({...saved,turns:invalid})).toBeNull()
  }
})
