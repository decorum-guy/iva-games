import { expect, it } from 'vitest'
import { timetable } from './timetable'

it('reserves the entire bridge for one train in both directions until its tail clears', () => {
  const paths = [
    [17, 18],
    [18, 17],
    [13, 17, 18, 14],
    [18, 17, 13],
  ]
  const rows = timetable(paths)
  const blocks = new Map<string, (typeof rows)[number]>()
  rows.forEach((row, i) => {
    expect(row.map((leg) => leg.to)).toEqual(paths[i].slice(1))
    row.forEach((leg, j) => {
      expect(leg.end).toBeGreaterThan(leg.start)
      expect(leg.start).toBeGreaterThanOrEqual(row[j - 1]?.end ?? 0)
      const block = [leg.from, leg.to].sort().join('/')
      blocks.set(block, [...(blocks.get(block) ?? []), leg])
    })
  })
  for (const block of blocks.values()) {
    const ordered = block.sort((a, b) => a.start - b.start)
    for (const [j, leg] of ordered.entries()) {
      if (!j) continue
      expect(ordered[j - 1].clear).toBe(true)
      expect(leg.start).toBeGreaterThan(ordered[j - 1].end)
    }
  }
  expect(blocks.get('17/18')).toHaveLength(4)
})

it('keeps the train visible while an opposing train clears the second bridge of the practice route', () => {
  const [gold, , , opposing] = timetable([[16, 17, 18], [], [], [18, 17]])
  expect(gold[0].end).toBe(gold[1].start)
  expect(gold[1].start).toBeGreaterThan(opposing[0].end)
  expect(opposing[0].clear).toBe(true)
})
it('never delays another reservation on the approach while waiting for a second bridge', () => {
  const [gold, second, third] = timetable([
    [16, 17, 18],
    [17, 16],
    [18, 17],
  ])
  expect(gold[0].end).toBeLessThan(second[0].start)
  expect(gold[1].start).toBeGreaterThan(third[0].end)
})

it('allows simultaneous independent crossings and keeps the shuttle off the map', () => {
  const [a, b, idle] = timetable([[0, 1], [9, 10], []])
  expect(b[0].start).toBeLessThan(a[0].end)
  expect(a[0].clear).toBe(false)
  expect(idle).toEqual([])
})
