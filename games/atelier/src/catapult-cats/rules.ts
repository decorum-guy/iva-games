export type Height = 0 | 1 | 2
export type Heights = [Height, Height]
export type CatSpec = { x: number; window: number }
export type Cat = CatSpec & { id: 1 | 2; status: 'sheet' | 'saved' | 'stuck' }
export type Level = { cats: CatSpec[]; blankets: number[] }
export type Landing = { cat: Cat; from: number; intended: number; to: number; high: boolean; wall: boolean }

export function impulse([left, right]: Heights) {
  return { shift: left - right, high: left + right >= 2 }
}
export function land(cat: Cat, heights: Heights, blankets: number[]): Landing | null {
  if (cat.status !== 'sheet') return null
  const { shift, high } = impulse(heights)
  const intended = cat.x + shift
  const to = Math.max(1, Math.min(7, intended))
  const status = high && to === cat.window ? 'saved' : high && blankets.includes(to) ? 'stuck' : 'sheet'
  return { cat: { ...cat, status, x: to }, from: cat.x, intended, to, high, wall: to !== intended }
}
export function possible(heights: Heights): Heights[] {
  const result: Heights[] = []
  const values: Height[] = [0, 1, 2]
  for (const left of values) {
    for (const right of values) {
      if (Math.abs(left - heights[0]) <= 1 && Math.abs(right - heights[1]) <= 1) result.push([left, right])
    }
  }
  return result
}
