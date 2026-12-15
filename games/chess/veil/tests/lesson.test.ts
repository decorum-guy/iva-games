import { expect, it } from 'vitest'
import { square } from '@chess-2/engine-sdk/geometry'
import { view } from '../src/core/veil'
import { lessonBoard, lessonMove, restore } from '../src/ui/lesson'

it('accepts all six scouts that cover both squares and remembers only the last sighting', () => {
  let count = 0
  for (let center = 0; center < 64; center++) {
    const frame = lessonMove({step:0,recon:true},{kind:'scout',center})!
    expect(restore(frame)).toEqual(frame)
    expect(view(lessonBoard(frame),'white').charges).toBe(1)
    if (!frame.compare) {
      count++
      const after = {step:3,center}
      const stay = view(lessonBoard(after),'white')
      expect(stay.scout).toBeNull()
      expect(stay.memory[square('e4')]?.ply).toBe(2)
      const gone = view(lessonBoard({...after,compare:'escape'}),'white')
      expect(gone.memory[square('e4')]).toBeNull()
      expect(gone.log.at(-1)?.to).toBeUndefined()
    }
  }
  expect(count).toBe(6)
  const blind = view(lessonBoard({step:0,compare:'blind'}),'white')
  expect(blind.charges).toBe(2)
  expect(blind.log.at(-1)?.to).toBe(square('e3'))
  expect(blind.board[square('e4')]).toBeNull()
  expect(restore({step:4,compare:'short',landed:square('g7')})).toBeNull()
  expect(lessonBoard({step:5}).end).toEqual({winner:'white',reason:'king'})
})
