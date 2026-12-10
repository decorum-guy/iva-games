import type { OrthographicCamera } from 'three'

export const cameraSides = ['front', 'right', 'far-right'] as const
export type CameraSide = typeof cameraSides[number]
export const defaultCameraSide: CameraSide = 'right'

const radians = Math.PI / 180
export const cameraYaw = (side: CameraSide) => ({ front: 0, right: 8, 'far-right': 16 })[side] * radians

// The lower two positions match the side profile seen in the published Chorus and Colossus sets.
export const cameraPitch = (side: CameraSide, compact: boolean) =>
  ((side === 'front' ? 51 : 48) + (compact ? 2 : 0)) * radians

/** One world unit has the same pixel scale on both axes. Pitch alone gives the ranks depth. */
export function fitChessCamera(
  camera: OrthographicCamera, width: number, height: number, side: CameraSide = defaultCameraSide,
  { flipped = false, rim = 9.10, crown = 1.65 }: { flipped?: boolean; rim?: number; crown?: number } = {},
) {
  if (width <= 0 || height <= 0) return
  const yaw = cameraYaw(side) + (flipped ? Math.PI : 0)
  const pitch = cameraPitch(side, width < 500)
  const rise = Math.sin(pitch), run = Math.cos(pitch)
  const aim = .16, reach = 18
  camera.position.set(reach * run * Math.sin(yaw), aim + reach * rise, reach * run * Math.cos(yaw))
  camera.lookAt(0, aim, 0)
  const diagonal = Math.abs(Math.sin(yaw)) + Math.abs(Math.cos(yaw))
  const span = rim * diagonal
  // The cabinet reaches the edge. Tall pieces sit inside it, on centres of squares.
  const projectedHeight = Math.max(span * rise + 2 * (.38 + aim) * run,
    7.8 * diagonal * rise + 2 * (crown - aim) * run)
  camera.left = -width / 2
  camera.right = width / 2
  camera.top = height / 2
  camera.bottom = -height / 2
  camera.zoom = Math.min(width / (span + .16), height / (projectedHeight + .16))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
