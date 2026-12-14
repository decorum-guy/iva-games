import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { between, mix, point, ramp, type Pose } from './motion'
import { cells } from '../core/board'

export type Lens = 'promenade' | 'island' | 'east' | 'west' | 'poster'
export type Rect = { left: number; top: number; width: number; height: number }
export type Frame = { w: number; h: number; box: Rect }
export type ScreenPoint = { x: number; y: number }
export type TileView = { tile: number; corners: ScreenPoint[]; centre: ScreenPoint; width: number }
export type Layout = { tiles: TileView[]; labels: ScreenPoint[] }
export const cameraRig = () => ({
  island: new OrthographicCamera(-1, 1, 1, -1, 0.1, 80),
  promenade: new PerspectiveCamera(35, 1, 0.12, 80),
})
export type Rig = ReturnType<typeof cameraRig>
const rad = Math.PI / 180

export function frameCamera(rig: Rig, screen: Frame, lens: Lens, body: Pose, film: number, reduced: boolean) {
  const { w, h, box } = screen
  const cinema = film < 0 || reduced ? 0 : ramp(film, 40, 1000) * (1 - ramp(film, 5930, 7270))
  const poster = lens === 'poster'
  const wide = lens === 'promenade'
  const mobile = box.width < 525
  const yaw = (wide ? -16 : lens === 'east' ? 63 : lens === 'west' ? -54 : 34) * rad
  const tilt = mix(poster ? 18 : wide ? 26 : 47, wide ? 17 : 25, cinema) * rad
  const reference = { x: 0, y: poster ? 0.796 : wide ? -0.07 : 0.21, z: 0 }
  const framing = between(reference, { ...body.centre, y: 0.892 + Math.max(0, body.centre.y - 0.035) * 0.269 }, cinema)
  const target = new Vector3(framing.x, framing.y, framing.z)
  const direction = new Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
  const centreX = box.left + box.width / 2
  const centreY = box.top + box.height / 2
  const zoom = poster ? Math.min(box.width / 2.92, box.height / 2.46) : Math.min(box.width / (wide ? 8.3 : mobile ? 7.45 : 7.12), box.height / (wide ? 5.3 : 6.01))
  const px = mix(zoom, Math.min(box.height / 3.28, box.width / (mobile ? 3.4 : 4.12)), cinema)
  const cam = wide ? rig.promenade : rig.island
  const distance = wide ? mix(8.7, 5.4, cinema) : 14
  cam.position.copy(target).addScaledVector(direction, distance)
  cam.up.set(0, 1, 0)
  cam.lookAt(target)
  if (cam instanceof OrthographicCamera) {
    cam.left = -centreX / px
    cam.right = (w - centreX) / px
    cam.top = centreY / px
    cam.bottom = (centreY - h) / px
    cam.updateProjectionMatrix()
  } else {
    cam.aspect = w / h
    cam.fov = 2 * Math.atan(0.5 * h / (distance * px)) / rad
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[8] = 1 - 2 * centreX / w
    cam.projectionMatrix.elements[9] = 2 * centreY / h - 1
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  cam.updateMatrixWorld()
  return cam
}

export function project(camera: Rig[keyof Rig], { w, h }: Frame, t: number, y = 0.034, dx = 0, dz = 0) {
  const p = point(t, y)
  const v = new Vector3(p.x + dx, p.y, p.z + dz).project(camera)
  return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 }
}
export function layout(camera: Rig[keyof Rig], frame: Frame): Layout {
  const tiles = cells.map((tile) => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) =>
      project(camera, frame, tile, 0.034, x / 2, z / 2))
    const centre = project(camera, frame, tile)
    const width = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y)
    return { tile, corners, centre, width }
  })
  const labels = Array.from({ length: 10 }, (_, i) =>
    i < 5 ? project(camera, frame, i, 0.04, 0, -0.68) : project(camera, frame, (i - 5) * 5, 0.04, -0.68, 0))
  return { tiles, labels }
}
