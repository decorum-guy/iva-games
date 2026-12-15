import { Mesh, MeshBasicMaterial, RingGeometry, type Group, type Vector3 } from 'three'

// The dark outside edge separates keyboard focus from bright destination
// corners even on a light square. Dimensions are fractions of one tile.
export const keyBorders = [
  [.391, .51, '#071827', 240],
  [.419, .48, '#74f6ff', 241],
] as const

export function squareRing(inside: number, outside: number): [number, number, number, number, number] {
  return [inside * Math.SQRT2, outside * Math.SQRT2, 4, 1, Math.PI / 4]
}

// Non-Fiber boards reuse the two meshes. A redraw first clears the marks
// group, so an input change or lost keyboard focus removes the outline.
export function createKeyboardFrame() {
  const edges = keyBorders.map(([inside, outside, color, order]) => {
    const node = new Mesh(new RingGeometry(...squareRing(inside, outside)), new MeshBasicMaterial({
      color, toneMapped: false, transparent: true, depthTest: false, depthWrite: false,
    }))
    node.renderOrder = order
    node.rotation.x = -Math.PI / 2
    return node
  })
  return {
    show(group: Group, position: Vector3) {
      for (const edge of edges) {
        edge.position.set(position.x, .09, position.z)
        group.add(edge)
      }
    },
    dispose() {
      for (const edge of edges) {
        edge.geometry.dispose()
        edge.material.dispose()
      }
    },
  }
}
