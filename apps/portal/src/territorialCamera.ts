export type CameraPoint = { x: number; y: number };
export type CameraSize = { width: number; height: number };
export type CameraViewport = CameraSize & { gutterX?: number; gutterY?: number; bottomTools?: number };
export type BoardCamera = CameraPoint & { zoom: number; angle: number };
export const cameraZoom = { min: .8, max: 3.6 };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function cameraHome(map: CameraSize): BoardCamera {
  return { x: map.width / 2, y: map.height / 2, zoom: 1, angle: 0 };
}

export function rotatePoint(point: CameraPoint, degrees: number): CameraPoint {
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

export function cameraCenter(viewport: CameraViewport): CameraPoint {
  return { x: viewport.width / 2, y: (viewport.height - (viewport.bottomTools ?? 0)) / 2 };
}

export function screenScale(camera: BoardCamera, map: CameraSize, viewport: CameraViewport): number {
  const axis = rotatePoint({ x: 1, y: 0 }, camera.angle);
  const cos = Math.abs(axis.x), sin = Math.abs(axis.y);
  const fittedWidth = map.width * cos + map.height * sin;
  const fittedHeight = map.width * sin + map.height * cos;
  const width = viewport.width - 2 * (viewport.gutterX ?? 0);
  const height = viewport.height - 2 * (viewport.gutterY ?? 0) - (viewport.bottomTools ?? 0);
  return Math.min(Math.max(1, width) / fittedWidth, Math.max(1, height) / fittedHeight) * camera.zoom;
}

export function cameraViewBox(camera: BoardCamera, map: CameraSize, viewport: CameraViewport): string {
  const scale = screenScale(camera, map, viewport);
  const width = viewport.width / scale, height = viewport.height / scale;
  const center = cameraCenter(viewport);
  return [camera.x - center.x / scale, camera.y - center.y / scale, width, height].join(' ');
}

export function cameraPoint(camera: BoardCamera, map: CameraSize, viewport: CameraViewport, world: CameraPoint): CameraPoint {
  const relative = rotatePoint({ x: world.x - camera.x, y: world.y - camera.y }, camera.angle);
  const scale = screenScale(camera, map, viewport);
  const center = cameraCenter(viewport);
  return { x: center.x + relative.x * scale, y: center.y + relative.y * scale };
}

export function adjustCamera(camera: BoardCamera, map: CameraSize, viewport: CameraViewport, from: CameraPoint, to: CameraPoint,
  zoomFactor = 1, angleDelta = 0): BoardCamera {
  const next = { ...camera, zoom: clamp(camera.zoom * zoomFactor, cameraZoom.min, cameraZoom.max),
    angle: (camera.angle + angleDelta) % 360 };
  const center = cameraCenter(viewport);
  const offset = (point: CameraPoint, view: BoardCamera) => {
    const scale = screenScale(view, map, viewport);
    return rotatePoint({ x: (point.x - center.x) / scale, y: (point.y - center.y) / scale }, -view.angle);
  };
  const before = offset(from, camera), after = offset(to, next);
  // Keep the point under the cursor or between the fingers while a gesture zooms or rotates the board.
  return { ...next, x: clamp(camera.x + before.x - after.x, 0, map.width), y: clamp(camera.y + before.y - after.y, 0, map.height) };
}
