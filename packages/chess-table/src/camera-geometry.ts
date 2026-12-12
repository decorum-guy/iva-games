import type { OrthographicCamera } from 'three'

export const cameraSides = ['front', 'right', 'far-right'] as const
export type CameraSide = typeof cameraSides[number]
export const defaultCameraSide: CameraSide = 'front'

const radians = Math.PI / 180
export const cameraYaw = (side: CameraSide) => ({ front: 0, right: 8, 'far-right': 16 })[side] * radians

export const cameraHeights = ['low', 'medium', 'high'] as const
export type CameraHeight = typeof cameraHeights[number]
export const defaultCameraHeight: CameraHeight = 'medium'
const elevations = { low: 48, medium: 54, high: 60 }

export const cameraPitch = (height: CameraHeight) => elevations[height] * radians

// The high view determines the scale for the entire height control.
const framingRise = Math.sin(cameraPitch('high'))
const framingRun = Math.cos(cameraPitch('high'))

export interface CameraFraming { flipped?: boolean; height?: CameraHeight; rim?: number; crown?: number }

/** Project a settled preset at any viewport size, including a black-side view. */
export function fitChessCamera(
  camera: OrthographicCamera, width: number, height: number, side: CameraSide = defaultCameraSide,
  { flipped, height: level = defaultCameraHeight, ...framing }: CameraFraming = {},
) {
  fitChessOrbit(camera, width, height, cameraYaw(side) + (flipped ? Math.PI : 0), cameraPitch(level), framing)
}

/** Refit the entire board at the actual orbital angles, including flips in flight. */
export function fitChessOrbit(
  camera: OrthographicCamera, width: number, height: number, yaw: number, pitch: number,
  { rim = 9.10, crown = 1.65 }: Pick<CameraFraming, 'rim' | 'crown'> = {},
) {
  if (width <= 0 || height <= 0) return
  const rise = Math.sin(pitch), run = Math.cos(pitch)
  const aim = .16, reach = 18
  camera.position.set(reach * run * Math.sin(yaw), aim + reach * rise, reach * run * Math.cos(yaw))
  camera.lookAt(0, aim, 0)
  const diagonal = Math.abs(Math.sin(yaw)) + Math.abs(Math.cos(yaw))
  const span = rim * diagonal
  // The cabinet reaches the edge. Tall pieces sit inside it, on centres of squares.
  const projectedHeight = Math.max(span * framingRise + 2 * (.38 + aim) * framingRun,
    7.8 * diagonal * framingRise + 2 * (crown - aim) * framingRun)
  camera.left = -width / 2
  camera.right = width / 2
  camera.top = height / 2
  camera.bottom = -height / 2
  camera.zoom = Math.min(width / (span + .16), height / (projectedHeight + .16))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
