import { expect, it } from 'vitest'
import { appendFrame, indexIn, isRecord, lessonKey, optionalSquare, readFrames } from '../src/lesson-history'
import { tutorialOpenings, type TutorialGame } from '../src/tutorial-openings'

const decode = (raw: unknown) => isRecord(raw) && indexIn(raw.step, 10) && optionalSquare(raw.at)
  ? { step: raw.step, at: raw.at } : null

it('keeps the previous selection and reply independent of the branch taken', () => {
  const decision = [{ step: 0, at: 0 }, { step: 1, at: 63 }]
  const result = appendFrame(decision, { step: 2, at: 23 })
  const restored = readFrames(JSON.stringify(result), decode)
  expect(restored.slice(0, -1)).toEqual(decision)
  expect(appendFrame(restored.slice(0, -1), { step: 3, at: 17 })).toEqual([...decision, { step: 3, at: 17 }])
  expect(result[2].step).toBe(2)
})

it('rejects broken history instead of restoring a later result with a different predecessor', () => {
  for (const raw of ['{', 'null', '[null]', '[{"step":0.1}]', '[{"step":-1}]', '[{"step":10}]',
    '[{"step":1,"at":64},{"step":2}]', JSON.stringify(Array(257).fill({step: 1}))]) {
    expect(readFrames(raw, decode)).toEqual([])
  }
})

it('isolates every course from the others and from match keys', () => {
  const keys = (Object.keys(tutorialOpenings) as TutorialGame[]).map(lessonKey)
  expect(new Set(keys).size).toBe(Object.keys(tutorialOpenings).length)
  expect(keys.every(key => key.startsWith('iva.chess.lesson.'))).toBe(true)
})
