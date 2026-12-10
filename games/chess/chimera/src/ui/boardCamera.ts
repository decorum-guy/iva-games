import { fitChessCamera, defaultCameraSide, type CameraSide } from '@iva-games/chess-table/camera-geometry'
import type { OrthographicCamera, PerspectiveCamera } from "three";

export function frameBoardCamera(
  camera: OrthographicCamera | PerspectiveCamera,
  width: number,
  height: number,
  flipped: boolean,
  preview = false,
  side: CameraSide = defaultCameraSide,
) {
  if (preview) {
    // The menu vignette is composed around a diagonal display board.
    camera.position.set(7, 11, 9);
    camera.zoom = Math.min(width / 12.7, height / 10.6);
  } else if ('isOrthographicCamera' in camera) {
    fitChessCamera(camera, width, height, side, { flipped });
    return;
  }
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
