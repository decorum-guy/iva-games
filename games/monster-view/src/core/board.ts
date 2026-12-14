/** Cells are row-major. The sorted neighbours are also the public timeout order. */
export const cells = Array.from({ length: 25 }, (_, i) => i)
export const fountain = 12
export const x = (tile: number) => tile % 5
export const y = (tile: number) => Math.floor(tile / 5)
export const coordinate = (tile: number) => 'ABCDE'[x(tile)] + (y(tile) + 1)
export const onBoard = (tile: unknown): tile is number =>
  typeof tile === 'number' && Number.isInteger(tile) && tile >= 0 && tile < 25
export function rotate(tile: number, turns: number) {
  for (let i = 0; i < turns % 4; i++) tile = x(tile) * 5 + 4 - y(tile)
  return tile
}
export const distance = (a: number, b: number) => Math.abs(x(a) - x(b)) + Math.abs(y(a) - y(b))
export const neighbours = cells.map((i) => cells.filter((j) => distance(i, j) === 1))
export const mask = (list: readonly number[]) => list.reduce((bits, t) => bits | (1 << t), 0)
export const includes = (bits: number, tile: number) => Boolean(bits & (1 << tile))
export const road = (steps: number[]) => {
  const feet = mask(steps)
  return { steps, feet, sides: mask(steps.flatMap((i) => neighbours[i])) & ~feet }
}
export type Road = ReturnType<typeof road>
export const startsWith = (r: Road, prefix: number[]) => prefix.every((tile, i) => tile === r.steps[i])

// No duplicates in these four cells, even when the last-five window moves.
const paths = cells.map((i) =>
  neighbours[i].flatMap((a) =>
    neighbours[a].filter((b) => b !== i).flatMap((b) =>
      neighbours[b].filter((c) => c !== a && c !== i).map((c) => road([a, b, c])),
    ),
  ),
)

export function departures(footprints: number[]) {
  // The head is always included. On the first walk the window is not yet full.
  let trail = footprints.slice(-5)
  const options = paths[trail[trail.length - 1]]
  for (;;) {
    const n = trail.length
    const routes = options.filter(({ steps }) =>
      !trail.includes(steps[0]) &&
      !trail.includes(steps[1], Math.max(0, n - 4)) &&
      !trail.includes(steps[2], Math.max(0, n - 3)),
    )
    if (routes.length) return { trail, routes }
    if (n <= 1) throw new RangeError('No exit from board')
    trail = trail.slice(1)
  }
}

export function branches(trail: number[], prefix: number[]) {
  const { routes } = departures(trail)
  const open = routes.filter((r) => startsWith(r, prefix))
  const next = prefix.length === 3 ? [] : [...new Set(open.map((r) => r.steps[prefix.length]))]
  return { next, preview: open[0]?.steps ?? [], count: open.length, targets: reachable(routes) }
}
export const reachable = (routes: Road[]) => routes.reduce((bits, r) => bits | r.feet, 0)
export const follow = (trail: number[], steps: number[]) => [...trail, ...steps].slice(-5)
