import { T, type V } from '../atelier'
// The drawing operations work in integer block coordinates. Shared faces are culled.
// At each corner three neighbouring cells darken the vertex if it sits in a crevice.
const key = (x: number, y: number, z: number) => (y + 512) * 1048576 + (x + 512) * 1024 + z + 512
const vector = (q: V, d: V, n = 1): V => [q[0] + n * d[0], q[1] + n * d[1], q[2] + n * d[2]]
const axes: V[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
export class Blocks {
  cells = new Map<number, { at: V; color: string }>()
  block(x: number, y: number, z: number, c: string) {
    const at: V = [Math.round(x), Math.round(y), Math.round(z)]
    this.cells.set(key(...at), { at, color: c })
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) for (let k = 0; k < d; k++) this.block(x + i, y + j, z + k, c)
  }
  line(a: V, b: V, c: string, w = 1) {
    const n = Math.max(1, ...b.map((v, i) => Math.abs(a[i] - v)))
    for (let i = 0; i <= n; i++) this.box(...(a.map((v, j) => v + ((b[j] - v) * i) / n) as V), w, w, w, c)
  }
  disc(x: number, y: number, z: number, r: number, c: string) {
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r + 0.25) this.block(x + i, y, z + j, c)
  }
  build(parent: T.Object3D, x = 0, y = 0, z = 0, unit = 0.16) {
    const pos: number[] = [],
      norm: number[] = [],
      colors: number[] = [],
      indices: number[] = []
    const occupied = (v: V) => Number(this.cells.has(key(...v)))
    const palette = new Map<string, T.Color>()
    for (const { at, color } of this.cells.values()) {
      let c = palette.get(color)
      if (!c) {
        c = new T.Color(color)
        palette.set(color, c)
      }
      for (let i = 0; i < 3; i++)
        for (const d of [1, -1]) {
          const n = axes[i].map((v) => v * d) as V,
            q = vector(at, n)
          if (occupied(q)) continue
          const u = axes[(i + 1) % 3],
            v = axes[(i + 2) % 3],
            k = pos.length / 3,
            occ = []
          const variation = 1 + 0.034 * Math.sin(at[0] * 137 + at[1] * 309 + at[2] * 17)
          for (const [a, b] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            const ca = vector(q, u, a),
              cb = vector(q, v, b * d),
              cross = vector(ca, v, b * d)
            const p = vector(vector(vector(at, n, 0.5), u, a / 2), v, (b * d) / 2)
            pos.push(...p)
            norm.push(...n)
            const dark = occupied(ca) + occupied(cb) + occupied(cross)
            occ.push(dark)
            const f = variation * [1, 0.82, 0.67, 0.53][dark]
            colors.push(c.r * f, c.g * f, c.b * f)
          }
          if (occ[0] + occ[2] > occ[1] + occ[3]) indices.push(k, k + 1, k + 3, k + 1, k + 2, k + 3)
          else indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
        }
    }
    const geo = new T.BufferGeometry()
    geo.setIndex(indices)
    for (const [name, arr] of Object.entries({ position: pos, normal: norm, color: colors }))
      geo.setAttribute(name, new T.Float32BufferAttribute(arr, 3))
    const shape = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }))
    shape.position.set(x, y, z)
    shape.scale.setScalar(unit)
    shape.castShadow = shape.receiveShadow = true
    parent.add(shape)
    return shape
  }
}
