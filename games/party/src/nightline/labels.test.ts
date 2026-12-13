import { it, expect } from 'vitest'
import { labels, mapX, mapY, railClearance } from './labels'
import { cities, edges } from './data'
const fixtures = [
  [1280, 655],
  [873, 460],
  [470, 222],
  [340, 169],
  [300, 124],
  [348, 139],
]
it.each(fixtures)('keeps the train clear of destination signs at %d × %d', (w, h) => {
  const scale = Math.min(w / 24, h / 18)
  const sizes = cities.map((c) => ({
    width: Math.ceil(c[0].length * (w > 540 ? 8.8 : 5.7) + 10),
    height: w > 540 ? 21 : 15,
  }))
  let visible = 0
  for (const { a, b } of [...edges, ...edges.map(({ a, b }) => ({ a: b, b: a }))]) {
    const stops = labels(w, h, [[a, b]], sizes, 0)
    if (stops[b] && stops[a]) visible++
    for (const [id, pos] of stops.entries()) {
      if (!pos) continue
      const { width, height } = sizes[id]
      const left = (w * mapX(id)) / 100 + pos.x - width / 2,
        top = (h * mapY(id)) / 100 + pos.y
      const dx = (w * (mapX(b) - mapX(a))) / 100,
        dy = (h * (mapY(b) - mapY(a))) / 100
      const end = (scale * 0.85) / Math.hypot(dx, dy / 0.8)
      for (let k = 0; k <= 24; k++) {
        const t = end + (k / 24) * (1 - 2 * end)
        const x = (w * mapX(a)) / 100 + t * dx,
          y = (h * mapY(a)) / 100 + t * dy
        const hit =
          x + scale * 0.38 > left &&
          x - scale * 0.38 < left + width &&
          y + scale * 0.32 > top &&
          y - scale * 1.12 < top + height
        if (hit) throw Error('Label ' + id + ' on ' + a + ' → ' + b)
      }
    }
  }
  expect(visible).toBe(edges.length * 2)
})
it('prioritises the player when several arrivals converge at the centre', () => {
  const sizes = cities.map(() => ({ width: 58, height: 18 }))
  const result = labels(
    872,
    433,
    [
      [0, 4, 9],
      [7, 8, 9],
      [12, 13, 9],
      [18, 14, 9],
    ],
    sizes,
    2,
  )
  expect(result[9]).toBeDefined()
})
// On night 23 (seed 827) two lines fence off Beacon right at the top
// of the map. All the usual anchor points overlap a moving locomotive.
it.each([...fixtures, [374, 310], [304, 145], [344, 151], [876, 515]])(
  'keeps Beacon identified above converging trains at %d × %d',
  (w, h) => {
    const runs = [
      [12, 7, 3, 0],
      [0, 4, 5],
      [4, 8, 7, 12],
      [18, 17, 16],
    ]
    const sizes = cities.map((c) => ({
      width: Math.ceil(Math.max(c[0].length, c[1].length) * (w < 540 ? 6.1 : 8.6) + (w < 540 ? 9 : 13)),
      height: w < 540 ? 17 : 22,
    }))
    const boxes = railClearance(w, h, runs)
    const stops = labels(w, h, runs, sizes, 0, 0)
    expect(stops[0]).toBeDefined()
    for (const [j, pos] of stops.entries()) {
      if (!pos) continue
      const { width, height } = sizes[j]
      const x = (w * mapX(j)) / 100 + pos.x - width / 2,
        y = (h * mapY(j)) / 100 + pos.y
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(w)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y + height).toBeLessThanOrEqual(h)
      expect(
        boxes.some((r) => x + width > r.x && x < r.x + r.width && y + height > r.y && y < r.y + r.height),
      ).toBe(false)
      boxes.push({ x, y, width, height })
    }
  },
)
