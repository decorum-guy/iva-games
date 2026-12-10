import { Plane, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);
const TABLE_ORIGIN = new Vector3(0, 1, 0);
const NORMAL = new Vector3();

/** The simulation defines y = 1 + sin(tiltX) * z - sin(tiltZ) * x.
 * These are surface slopes, rather than a pair of Euler rotations. Deriving
 * the normal keeps rendering and ray picking on that exact same surface.
 */
export function banquetSurfaceNormal(
  tiltX: number,
  tiltZ: number,
  target = new Vector3(),
): Vector3 {
  return target.set(Math.sin(tiltZ), 1, -Math.sin(tiltX)).normalize();
}

export function banquetSurfacePlane(tiltX: number, tiltZ: number, target = new Plane()): Plane {
  return target.setFromNormalAndCoplanarPoint(
    banquetSurfaceNormal(tiltX, tiltZ, NORMAL),
    TABLE_ORIGIN,
  );
}

export function banquetSurfaceQuaternion(
  tiltX: number,
  tiltZ: number,
  target = new Quaternion(),
): Quaternion {
  return target.setFromUnitVectors(UP, banquetSurfaceNormal(tiltX, tiltZ, NORMAL));
}
