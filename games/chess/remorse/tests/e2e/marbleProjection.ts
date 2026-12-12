import { PerspectiveCamera, Vector3 } from 'three'
import { cameraPitch, cameraYaw, defaultCameraHeight, defaultCameraSide, type CameraHeight, type CameraSide } from '@iva-games/chess-table/camera-geometry'
import { frameCamera } from '../../src/scene/cameraFocus'

/** Screen projection of the visible slab inside the oversized cinematic canvas. */
export function marbleProjection(box: {x:number; y:number; width:number; height:number}, side: CameraSide = defaultCameraSide, flipped = false, height: CameraHeight = defaultCameraHeight) {
  const compact = box.width < 515
  const aspect = box.width / box.height
  const rig = {elevation:cameraPitch(height), yaw:cameraYaw(side)+(flipped?Math.PI:0),
    fov:35, focusAmount:0, focusPoint:[0,0] as const}
  const camera = new PerspectiveCamera(rig.fov, aspect, .18, 60)
  const frame = frameCamera(rig,aspect,compact)
  camera.position.copy(frame.position); camera.lookAt(frame.target); camera.updateMatrixWorld()
  return (square: string, dx = 0, dz = 0) => {
    const v = new Vector3(square.charCodeAt(0) - 100.5 + dx, .012, 4.5 - Number(square[1]) + dz).project(camera)
    return {x:box.x+(v.x+1)*box.width/2, y:box.y+(1-v.y)*box.height/2}
  }
}
