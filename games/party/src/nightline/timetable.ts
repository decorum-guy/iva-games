export interface Crossing {
  from: number
  to: number
  start: number
  end: number
  clear: boolean
}

// A bridge is a single-track block, also for trains travelling in opposite
// directions. Reserve in rounds so a long route cannot monopolise the network.
export function timetable(paths: number[][]) {
  const occupied = new Map<string, Crossing>()
  const rows: Crossing[][] = paths.map(() => [])
  const block = (from: number, to: number) => (from < to ? from + '/' + to : to + '/' + from)
  for (let k = 1; k < Math.max(0, ...paths.map((p) => p.length)); k++) {
    paths.forEach((path, i) => {
      if (k >= path.length) return
      const from = path[k - 1],
        to = path[k]
      const key = block(from, to)
      const prior = occupied.get(key)
      if (prior) prior.clear = true
      const release = prior ? prior.end + 0.12 : 0
      const previous = rows[i].at(-1)
      const start = Math.max(release, previous?.end ?? i * 0.08)
      // Approach the signal slowly instead of disappearing at the interchange.
      // Only extend if nobody has reserved the block behind us.
      if (previous && previous.end < start && occupied.get(block(previous.from, previous.to)) === previous)
        previous.end = start
      const end = start + (path.length === 2 ? 1.65 : 1.09)
      const leg = { from, to, start, end, clear: k < path.length - 1 }
      rows[i].push(leg)
      occupied.set(key, leg)
    })
  }
  return rows
}
