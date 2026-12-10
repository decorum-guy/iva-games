import { Group, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { placeCustomSculpture } from '../src/sculptures'

it('keeps the sole centred, the figure upright and all three axes equally scaled when the board turns', () => {
  const board = new Group(), piece = new Group()
  board.add(piece)
  const square = new Vector3(-2.5, 0, 1.5)
  for (const flipped of [false, true]) {
    board.rotation.y = flipped ? Math.PI : 0
    const centre = board.localToWorld(square.clone())
    for (const white of [true, false]) for (const ghost of [true, false]) {
      placeCustomSculpture(piece, square, white, ghost)
      const scale = ghost ? .82 : 1
      const facing = white !== flipped ? 1 : -1
      const point = (x: number, y: number, z: number) => piece.localToWorld(new Vector3(x, y, z))
      const close = (actual: Vector3, expected: Vector3) =>
        expect(actual.distanceTo(expected)).toBeLessThan(1e-10)
      close(point(-.2, 0, -.2).lerp(point(.2, 0, .2), .5), centre)
      close(point(1, 0, 0).sub(centre), new Vector3(facing * scale, 0, 0))
      close(point(0, 1, 0).sub(centre), new Vector3(0, scale, 0))
      close(point(0, 0, 1).sub(centre), new Vector3(0, 0, facing * scale))
    }
  }
})
