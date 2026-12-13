import { positions } from './data'
type Size = { width: number; height: number }
type Position = { x: number; y: number }
type Rect = Position & Size
const intersects = (a: Rect, b: Rect) =>
  a.x + a.width > b.x && a.x < b.x + b.width && a.y + a.height > b.y && a.y < b.y + b.height

export const mapX = (i: number) => 50 + positions[i].x * 20
export const mapY = (i: number) => 50 + positions[i].y * 19.2

// Reserve the whole swept area, so a tag cannot chase a moving train.
// In the orthographic view the camera projects 80% of world depth and
// 60% of height. The nose stops just inside the island's outer ring.
export function railClearance(w: number, h: number, paths: number[][]) {
  const scale = Math.min(w / 24, h / 18)
  const half = 0.52 * scale + 2,
    roof = 1.3 * scale + 2
  const blocks: Rect[] = []
  for (const path of paths) {
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1],
        b = path[j]
      const ax = (mapX(a) * w) / 100,
        ay = (mapY(a) * h) / 100
      const dx = ((mapX(b) - mapX(a)) * w) / 100,
        dy = ((mapY(b) - mapY(a)) * h) / 100
      const length = Math.hypot(dx, dy / 0.8)
      const end = (0.73 * scale) / length
      const count = Math.ceil(length / Math.max(3, scale * 0.26))
      for (let k = 0; k <= count; k++) {
        const t = end + ((1 - 2 * end) * k) / count
        blocks.push({ x: ax + t * dx - half, y: ay + t * dy - roof, width: 2 * half, height: roof + half })
      }
    }
  }
  return blocks
}

// A pair of train lines can fence off every position directly beside a stop.
// Scan the free intervals between them, preferring the nearest readable sign.
// Use this fallback only for the player's route or the prize city.
function nearest(w: number, h: number, at: Position, size: Size, blocked: Rect[], sizes: Size[]) {
  const { width, height } = size
  const pad = 2,
    radius = Math.min(w / 24, h / 18) * 0.45
  const avoid = blocked
    .concat(
      sizes.map((_, k) => ({
        x: (w * mapX(k)) / 100 - radius,
        y: (h * mapY(k)) / 100 - radius,
        width: 2 * radius,
        height: 2 * radius,
      })),
    )
    .sort((a, b) => a.x - b.x)
  let best: Position | undefined,
    distance = Infinity
  const mx = at.x - width / 2,
    my = at.y - height / 2
  for (let y = 1; y <= h - height - 1; y++) {
    const dy = (y - my) * 1.12
    if (Math.abs(dy) >= distance) continue
    let x = 1
    const consider = (end: number) => {
      if (x + width > end) return
      const left = Math.max(x, Math.min(mx, end - width))
      const score = Math.hypot(left - mx, dy)
      if (score >= distance) return
      distance = score
      best = { x: left - mx, y: y - at.y }
    }
    for (const r of avoid) {
      if (r.y >= y + height + pad || r.y + r.height <= y - pad) continue
      consider(Math.min(w - 1, r.x - pad))
      x = Math.max(x, r.x + r.width + pad)
      if (x + width > w - 1 || x > mx + distance) break
    }
    consider(w - 1)
  }
  return best
}

export function labels(w: number, h: number, runs: number[][], sizes: Size[], mine: number, prize?: number) {
  const blocked = railClearance(w, h, runs)
  const scale = Math.min(w / 24, h / 18)
  const ends = runs.map((route) => route.at(-1))
  const origin = runs[mine]?.[0]
  const order = new Set([ends[mine], origin, prize, ...ends, ...sizes.map((_, j) => j)])
  const small = w < 540 || h < 246
  const result: (Position | undefined)[] = sizes.map(() => undefined)
  for (const j of order) {
    if (j === undefined) continue
    const important = ends[mine] === j || j === origin || j === prize
    const { width, height } = sizes[j]
    const x = (w * mapX(j)) / 100,
      y = (h * mapY(j)) / 100
    const down = Math.max(0, Math.min(h * 0.027, h - y - height - 2)),
      side = Math.min(w * 0.067, width * 0.64)
    const offset = height + Math.min(11, h * 0.026)
    const below = scale * 0.52 + 5,
      above = height + 1.3 * scale + 5,
      beside = width / 2 + scale * 0.52 + 6
    // Reserve room for the player's departure, destination and prize.
    // Avoid attaching displaced names to the nearest other island.
    if (small && !important && (origin !== undefined || !ends.includes(j))) continue
    const candidates = [
      [0, down],
      [0, below],
      [-side, down],
      [side, down],
      [0, -offset],
      [-side, -offset],
      [side, -offset],
      [0, 0],
      [beside, -height / 2],
      [-beside, -height / 2],
      [beside, below],
      [-beside, below],
      [0, -above],
      [side, -above],
      [-side, -above],
    ]
    if (important) {
      // Rare junctions can have trains approaching from both sides.
      for (let t = 0; t <= 6; t++)
        for (const sign of [-1, 1]) {
          const shift = sign * t * Math.max(3, scale * 0.33)
          for (const y of [down, 0, below, -height - 1, -above]) candidates.push([shift, y])
        }
    }
    const distance = ([tx, ty]: number[]) => Math.hypot(tx, (ty + height / 2) * 1.25) + (ty < 0 ? 6 : 0)
    if (small) candidates.sort((a, b) => distance(a) - distance(b))
    place: for (const guard of small ? [0.8, 0.3] : [0])
      for (const [tx, ty] of candidates) {
        const left = x + tx - width / 2,
          top = y + ty
        if (left < 1 || left + width > w - 1 || top < 1 || top + height > h - 1) continue
        const box = { x: left - 2, y: top - 2, width: width + 4, height: height + 4 }
        if (blocked.some((area) => intersects(box, area))) continue
        if (
          small &&
          sizes.some(
            (_, k) =>
              k !== j &&
              intersects(
                { x: left, y: top, width, height },
                {
                  x: (mapX(k) * w) / 100 - scale * guard,
                  y: (mapY(k) * h) / 100 - scale * guard,
                  width: scale * 2 * guard,
                  height: scale * 2 * guard,
                },
              ),
          )
        )
          continue
        result[j] = { x: tx, y: ty }
        blocked.push(box)
        break place
      }
    if (!result[j] && important) {
      const spot = nearest(w, h, { x, y }, sizes[j], blocked, sizes)
      if (
        spot &&
        (ends[mine] === j || Math.hypot(spot.x, spot.y + height / 2) < Math.min(0.16 * w, 0.24 * h + 19))
      ) {
        result[j] = spot
        blocked.push({
          x: x + spot.x - width / 2 - 2,
          y: y + spot.y - 2,
          width: width + 4,
          height: height + 4,
        })
      }
    }
  }
  return result
}
