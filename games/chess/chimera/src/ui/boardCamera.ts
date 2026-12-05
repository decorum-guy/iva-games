import type { OrthographicCamera, PerspectiveCamera } from "three";

export function frameBoardCamera(
  camera: OrthographicCamera | PerspectiveCamera,
  width: number,
  height: number,
  flipped: boolean,
  preview = false,
) {
  if (preview) {
    // The menu vignette is composed around a diagonal display board.
    camera.position.set(7, 11, 9);
    camera.zoom = Math.min(width / 12.7, height / 10.6);
  } else {
    camera.position.set(0, 13, flipped ? -7.5 : 7.5);
    // Fit the full rim in width and leave headroom for the far rank.
    camera.zoom = Math.min(width / 9.25, height / 8.9);
  }
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
