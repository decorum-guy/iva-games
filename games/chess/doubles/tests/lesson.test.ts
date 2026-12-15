import { expect, it } from 'vitest'
import { square } from '@chess-2/engine-sdk/geometry'
import { exercises, startExercise, lessonMove } from '../src/ui/lesson'

it('plays the bilingual studies and lets the actual check decide every promotion', () => {
  for (const [index, exercise] of exercises.entries()) {
    const script = [exercise.move]
    for (const turn of [exercise.intro, exercise.selected, exercise.hint, exercise.result]) {
      expect(turn[0]).toMatch(/[а-яё]/i)
      expect(turn[1]).not.toMatch(/[а-яё]/i)
    }
    for (const promotion of [2,3,4,5]) {
      let lesson = startExercise(index)
      for (const text of script) {
        const move = { from: square(text.slice(0,2)), to: square(text.slice(2,4)), ...(text[4] ? { promotion } : {}) }
        const next = lessonMove(lesson, move)
        expect(next).not.toBe(lesson)
        expect(next.state.ply).toBe(lesson.state.ply + (exercise.reject ? 0 : 1))
        if (text[4]) {
          expect(next.state.position.board[move.to]).toBe(promotion)
          expect(next.state.log.at(-1)?.check).toBe(promotion === 4 || promotion === 5)
          expect(next.state.position.pairs).toMatchObject([{ white: square("a8"), black: square("h7") }])
        }
        lesson = next
      }
    }
  }
})
