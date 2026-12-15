import { describe, expect, it } from 'vitest'
import { options, tokens } from '../src/core/echo'
import { notation } from '../src/core/position'
import { echoLesson, readEchoFrame } from '../src/ui/lesson'

describe('Echo lessons use the match engine', () => {
  it('only spends a token on confirmation and requires a fresh pair', () => {
    const {board, pending} = echoLesson({phase:'preview',chosen:'d2d4'})
    expect(tokens(board,'white')).toBe(2)
    expect(notation(pending!)).toBe('d2d4')
    const confirmed = readEchoFrame({phase:'paid',chosen:'d2d4'})
    expect(confirmed).toMatchObject({phase:'paid',chosen:'d2d4'})
    expect(readEchoFrame({phase:'paid',chosen:'e2e4'})).toBeNull()
    const paid = echoLesson(confirmed!).board
    expect(tokens(paid,'white')).toBe(1)
    expect(paid.journal.at(-1)?.erased).toEqual(['e2e4','e7e5'])
    expect(options(paid,'echo')).toEqual([])
    expect(options(echoLesson({phase:'counter'}).board,'echo')).toEqual([])
  })

  it('distinguishes a saved pawn, a surviving king and checkmate for every replacement', () => {
    const {board} = echoLesson({phase:'check'})
    expect(options(board,'move')).toEqual([])
    expect(board.result).toBeNull()
    const choices = options(board,'echo')
    expect(choices.map(notation)).not.toContain('g8f6')
    const saves: string[] = []
    let escapes = 0, losses = 0
    for (const move of choices) {
      const chosen = notation(move)
      const trial = {phase:'test',chosen} as const
      expect(readEchoFrame(trial)).toMatchObject(trial)
      if (!echoLesson(trial).attack) { saves.push(chosen); continue }
      const {board:answer,escaped} = echoLesson({phase:'answer',chosen})
      expect(options(answer,'echo')).toEqual([])
      if (escaped) {
        expect(answer.result).toBeNull()
        escapes++
      } else {
        expect(answer.result).toEqual({winner:'white',reason:'mate'})
        losses++
      }
    }
    expect(saves).toEqual(['g7g6'])
    expect(escapes).toBeGreaterThan(0)
    expect(losses).toBeGreaterThan(0)
    expect(readEchoFrame({phase:'answer',chosen:'g7g6'})).toBeNull()
    expect(readEchoFrame({phase:'test',chosen:'g8f6'})).toBeNull()
  })
})
