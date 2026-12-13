import { expect, it } from 'vitest'
import { attempt, puzzle } from './lesson'
import { pendingBeats } from './playback'
import { choose, create, unit, view } from './rules'

it('teaches supply, open lanes and offerings with the same attacks as a real turn', () => {
  for (const [stage, gap] of [1, 3, 0].entries()) {
    const start = puzzle(stage)
    const s = stage ? start : attempt(start, { kind: 'salt' })
    const index = s.players[0].hand.indexOf(2)
    for (let lane = 0; lane < 4; lane++) {
      const play = attempt(s, { kind: 'play', index, lane, victim: stage === 2 ? 2 : -1 })
      expect(play).not.toBe(s)
      const end = attempt(play, { kind: 'end' })
      expect(end.score[0]).toBe(Number(lane === gap))
      expect(end.players[1].hp).toBe(lane === gap ? 0 : stage === 2 ? 4 : 2)
      expect(end.log.at(-1)?.type).toBe(lane === gap ? 'win' : 'hit')
    }
    expect(start).toEqual(puzzle(stage))
  }
})

it('allows a wrong supply, a non-rushing spirit and a rejected sacrifice without altering a match', () => {
  const draw = attempt(puzzle(0), { kind: 'draw' })
  expect(draw.players[0].hand).toHaveLength(3)
  expect(draw.players[0].salt).toBe(0)
  const play = { kind: 'play' as const, index: 0, lane: 3, victim: -1 }
  const missed = attempt(attempt(puzzle(1), play), { kind: 'end' })
  expect(missed.log.at(-1)?.type).toBe('pass')
  const last = puzzle(2)
  expect(attempt(last, play)).toBe(last)
  expect(attempt(last, { ...play, victim: 1 })).toBe(last)
})

it('shows the first hit when a full turn ends with a breach and a win', () => {
  const zero = () => 0
  const s = create(['A', 'B'], zero)
  s.turn = 17
  s.players[0].row = [0, 0, 1, 8].map((id) => ({ ...unit(id), fresh: false }))
  s.players[1].row = [null, null, unit(1), unit(0)]
  s.players[1].hp = 3
  choose(s, 0, { kind: 'salt' }, zero)
  const before = structuredClone(view(s, 0, 'test'))
  expect(choose(s, 0, { kind: 'end' }, zero)).toBe(true)
  const after = view(s, 0, 'test')
  const queue = pendingBeats([before.log[0]], before, after)
  expect(queue.map((b) => b.type)).toEqual(['face', 'face', 'hit', 'hit', 'breach', 'win'])
  expect(queue[0].lane).toBe(0)
  expect(pendingBeats(queue, after, { ...after, turn: 1, fight: 2 })).toEqual([])
})
