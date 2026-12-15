import { expect, it } from 'vitest'
import { square } from '@chess-2/engine-sdk/geometry'
import { exercises, startExercise, advanceLesson } from '../src/ui/lesson'

it('plays the bilingual studies and lets the actual check decide every promotion', () => {
  for (const [index, exercise] of exercises.entries()) {
    const script = exercise.moves
    for (const turn of [...exercise.prompts, ...exercise.hints, exercise.result]) {
      expect(turn[0]).toMatch(/[а-яё]/i)
      expect(turn[1]).not.toMatch(/[а-яё]/i)
    }
    for (const promotion of [2,3,4,5]) {
      let lesson = startExercise(index)
      for (const text of script) {
        const move = { from: square(text.slice(0,2)), to: square(text.slice(2,4)), ...(text[4] ? { promotion } : {}) }
        const next = advanceLesson(lesson, move)
        expect(next).not.toBe(lesson)
        expect(next.state.ply).toBe(lesson.state.ply + 1)
        if (text[4]) {
          expect(next.state.position.board[move.to]).toBe(promotion)
          expect(next.state.log.at(-1)?.check).toBe(promotion === 2)
        }
        lesson = next
      }
    }
  }
})

it('teaches the two knight moves before asking for a promotion without revealing the answer', () => {
  const [pawn, knight, , question] = exercises
  expect(pawn.prompts[1][0]).toMatch(/светлой e4.*по диагонали/i)
  expect(pawn.prompts[1][1]).toMatch(/e4.*light square.*diagonally/i)
  expect(knight.prompts[0][0]).toMatch(/светлого поля.*прыгает.*тёмного.*по прямой/i)
  expect(knight.prompts[0][1]).toMatch(/light squares.*jumps.*dark squares.*rook/i)
  for (const language of [0, 1] as const) {
    const prompt = question.title[language] + ' ' + question.prompts[0][language]
    expect(prompt).not.toMatch(/конь|коня|конём|knight|b7|b8/i)
    expect(question.hints[0][language]).toMatch(/b8.*(конь|knight)/i)
    expect(question.result[language]).toMatch(/b8.*h8/i)
  }
})
