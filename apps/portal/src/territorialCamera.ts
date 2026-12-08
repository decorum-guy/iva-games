export type CameraPoint = { x: number; y: number };
export type CameraSize = { width: number; height: number };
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

function screenScale(camera: BoardCamera, map: CameraSize, viewport: CameraSize): number {
  const axis = rotatePoint({ x: 1, y: 0 }, camera.angle);
  const cos = Math.abs(axis.x), sin = Math.abs(axis.y);
  const fittedWidth = map.width * cos + map.height * sin;
  const fittedHeight = map.width * sin + map.height * cos;
  return Math.min(viewport.width / fittedWidth, viewport.height / fittedHeight) * camera.zoom;
}

export function cameraViewBox(camera: BoardCamera, map: CameraSize, viewport: CameraSize): string {
  const scale = screenScale(camera, map, viewport);
  const width = viewport.width / scale, height = viewport.height / scale;
  return [camera.x - width / 2, camera.y - height / 2, width, height].join(' ');
}

export function cameraPoint(camera: BoardCamera, map: CameraSize, viewport: CameraSize, world: CameraPoint): CameraPoint {
  const relative = rotatePoint({ x: world.x - camera.x, y: world.y - camera.y }, camera.angle);
  const scale = screenScale(camera, map, viewport);
  return { x: viewport.width / 2 + relative.x * scale, y: viewport.height / 2 + relative.y * scale };
}

export function adjustCamera(camera: BoardCamera, map: CameraSize, viewport: CameraSize, from: CameraPoint, to: CameraPoint,
  zoomFactor = 1, angleDelta = 0): BoardCamera {
  const next = { ...camera, zoom: clamp(camera.zoom * zoomFactor, cameraZoom.min, cameraZoom.max),
    angle: (camera.angle + angleDelta) % 360 };
  const offset = (point: CameraPoint, view: BoardCamera) => {
    const scale = screenScale(view, map, viewport);
    return rotatePoint({ x: (point.x - viewport.width / 2) / scale, y: (point.y - viewport.height / 2) / scale }, -view.angle);
  };
  const before = offset(from, camera), after = offset(to, next);
  // Keep the point under the cursor or between the fingers while a gesture zooms or rotates the board.
  return { ...next, x: clamp(camera.x + before.x - after.x, 0, map.width), y: clamp(camera.y + before.y - after.y, 0, map.height) };
}
