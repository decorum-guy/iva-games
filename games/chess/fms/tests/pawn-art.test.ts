import { readFile } from 'node:fs/promises'
import { Box3, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { expect, it } from 'vitest'
import { King, Pawn, square } from '@chess-2/engine-sdk/geometry'
import { pieceMotion } from '../src/ui/motion'

async function exportScene() {
  const bytes = await readFile(new URL('../art/pieces.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  return scene
}

it('both exported travelers hold the case lengthwise at their side, below the hand', async () => {
  const scene = await exportScene()
  for (const side of ['w', 'b']) {
    const part = (name: string) => {
      const node = scene.getObjectByName(side + '_pawn_' + name)
      if (!node) throw Error('Missing pawn part ' + name)
      return node
    }
    const bounds = (name: string) => new Box3().setFromObject(part(name), true)
    const bag = bounds('luggage'), hand = bounds('hand'), grip = bounds('handle')
    // Blender Z-up is converted to Y-up in the GLB. The playing direction is now Z.
    const size = bag.getSize(new Vector3())
    expect(size.z).toBeGreaterThan(1.65 * size.x)
    expect(bag.max.x).toBeLessThan(.4)
    expect(bag.max.y).toBeLessThan(hand.min.y)
    expect(bag.max.y).toBeLessThan(bounds('sleeve').min.y)
    expect(grip.intersectsBox(bag)).toBe(true)
    const palm = hand.getCenter(new Vector3())
    expect(grip.containsPoint(palm)).toBe(true)
    expect(grip.min.z).toBeLessThan(hand.min.z)
    expect(grip.max.z).toBeGreaterThan(hand.max.z)

    // Check the torso separately from the wider stepped foot. Blender's check_case.py
    // tests triangle intersections against the entire base, sleeve and bored grip.
    const point = new Vector3()
    let torsoEdge = -Infinity
    part('body').traverse(child => {
      if (!(child instanceof Mesh)) return
      const position = child.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld)
        if (point.y >= .22) torsoEdge = Math.max(torsoEdge, point.x)
      }
    })
    expect(Number.isFinite(torsoEdge)).toBe(true)
    expect(bag.min.x - torsoEdge).toBeGreaterThan(.006)
  }
})

it('sweeps the full exported silhouettes past one another during swaps and castling', async () => {
  const scene = await exportScene()
  const point = new Vector3()
  for (const side of ['w', 'b']) {
    const radius = (kind: string) => {
      let r = 0
      scene.getObjectByName(side + '_' + kind)!.traverse(child => {
        if (!(child instanceof Mesh)) return
        const positions = child.geometry.getAttribute('position')
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(child.matrixWorld)
          r = Math.max(r, Math.hypot(point.x, point.z))
        }
      })
      expect(r).toBeGreaterThan(.23)
      return r
    }
    const traveler = radius('pawn'), partner = Math.max(radius('bishop'), radius('knight'))
    const director = radius('king'), office = radius('rook')
    const sign = side === 'w' ? 1 : -1
    for (const direction of [-1, 1]) for (const swap of [true, false]) {
      const from = square(swap ? (sign > 0 ? 'e5' : 'e4') : (sign > 0 ? 'e1' : 'e8'))
      const to = from + (swap ? 1 : 2) * direction
      const paths = pieceMotion({ from, to }, sign * (swap ? Pawn : King), swap ? 'swap' : null)
      expect(paths).toHaveLength(2)
      const [a,b] = paths
      expect(b.from).toBe(swap ? to : from + (direction === 1 ? 3 : -4))
      expect(b.to).toBe(swap ? from : from + direction)
      let closest = Infinity
      for (let i = 0; i <= 1000; i++) {
        const p = i / 1000
        const dx = (a.from - b.from) * (1 - p) + (a.to - b.to) * p
        const dz = a.offsetZ!(p) - b.offsetZ!(p)
        closest = Math.min(closest, Math.hypot(dx, dz))
      }
      // A 0.02-square safety margin also covers motion between samples.
      expect(closest).toBeGreaterThan((swap ? traveler + partner : director + office) + .02)
    }
  }
})
