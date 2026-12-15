import { describe, expect, it } from 'vitest'
import { inCheck, legalMoves, network, pieceAt, square, squareName } from '../../src/core'
import { fitsTask, lessons, openingReport, readSignalFrame, signalBoard } from '../../src/ui/tutorial'

const move = (from:string,to:string) => ({from:square(from),to:square(to)})
describe('Signal lesson positions', () => {
  it('distinguishes a visible target from one the knight can take', () => {
    const take = move('c3','d5')
    expect(legalMoves(lessons[0].state())).not.toContainEqual(take)
    expect(legalMoves(lessons[1].state())).toContainEqual(take)
    for (const to of ['a2','b1']) {
      const first = {index:0,move:move('c3',to)}
      expect(readSignalFrame(first)).toMatchObject(first)
      expect(network(signalBoard(first),'white').connected).toHaveLength(2)
    }
    const after = signalBoard({index:1,move:take})
    expect(network(after,'white').connected).not.toContain(pieceAt(after,take.to)!.id)
    const reply = signalBoard({index:1,move:take,reply:true})
    expect(pieceAt(reply,take.to)?.color).toBe('black')
    expect(reply.history.at(-1)?.captured).toBe('knight')
  })
  it('breaks a check and uncovers another one', () => {
    expect(inCheck(lessons[2].state(),'white')).toBe(true)
    const after = signalBoard({index:2,move:move('h4','f5')})
    expect(inCheck(after,'white')).toBe(false)
    expect(inCheck(after,'black')).toBe(true)
  })
  it('accepts both opening solutions and reports which pieces dropped out', () => {
    const wins = []
    for (const m of legalMoves(lessons[3].state())) {
      expect(fitsTask(3,m)).toBe(true)
      const board = signalBoard({index:3,move:m})
      const report = openingReport(board)
      expect(report.lost.length + network(board,'white').connected.length).toBe(16)
      if (report.solved) wins.push(squareName(m.from)+squareName(m.to))
    }
    expect(wins.sort()).toEqual(['b2b3','g2g3'])
    expect(openingReport(signalBoard({index:3,move:move('e2','e4')})).lost).toHaveLength(4)
    expect(readSignalFrame({index:3,reply:true,move:move('g2','g3')})).toBeNull()
  })
})
