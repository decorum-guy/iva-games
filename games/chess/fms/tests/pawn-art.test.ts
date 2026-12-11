import { readFile } from 'node:fs/promises'
import { Box3, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { expect, it } from 'vitest'

it('both exported travelers hold the case lengthwise at their side, below the hand', async () => {
  const bytes = await readFile(new URL('../art/pieces.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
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
