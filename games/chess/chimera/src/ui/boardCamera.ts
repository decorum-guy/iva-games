import { fitChessCamera, defaultCameraSide, type CameraSide } from '@iva-games/chess-table/camera-geometry'
import type { OrthographicCamera, PerspectiveCamera } from 'three'

export function frameBoardCamera(camera: OrthographicCamera | PerspectiveCamera, width: number, height: number,
  flipped: boolean, side: CameraSide = defaultCameraSide) {
  if ('isOrthographicCamera' in camera) fitChessCamera(camera, width, height, side, { flipped })
}
