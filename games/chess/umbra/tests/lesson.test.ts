import { expect, it } from 'vitest'
import { square } from '@chess-2/engine-sdk/geometry'
import { inCheck, slot } from '../src/core/umbra'
import { exercise, lessonBoard, restore } from '../src/ui/lesson'

it('continues the same rooks, remembers the selected layer and shows both ways to meet check', () => {
  expect(lessonBoard({step:0,done:true})).toEqual(exercise(1))
  const choice = {step:1,choice:square('a4'),filter:'both',flip:true}
  expect(restore(choice)).toEqual(choice)
  const draft = {step:2,sel:{at:square('h8'),layer:0},decision:{kind:'enter-shadow'}}
  expect(restore(draft)).toEqual(draft)
  expect(restore({...draft,step:3})).toBeNull()
  expect(lessonBoard({step:2,done:true}).anchors).toContain(slot(1,square('h8')))
  expect(exercise(3).end?.reason).toBe('mate')
  expect(inCheck(exercise(4),'white')).toBe(true)
  const shield = lessonBoard({step:4,done:true})
  expect(shield.anchors).toContain(slot(0,square('e3')))
  expect(inCheck(shield,'white')).toBe(false)
})
