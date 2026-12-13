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

it('allows simultaneous independent crossings and keeps the shuttle off the map', () => {
  const [a, b, idle] = timetable([[0, 1], [9, 10], []])
  expect(b[0].start).toBeLessThan(a[0].end)
  expect(a[0].clear).toBe(false)
  expect(idle).toEqual([])
})
