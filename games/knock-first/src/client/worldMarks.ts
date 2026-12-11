import * as THREE from 'three';
import { floorAt, floorHeight } from '../core/level';
import type { KnockLevel, TeamMark } from '../core/types';

type Point = readonly [number, number];
type Stroke = readonly Point[];

// Temporary crew marks read as chalk on the actual floor, rather than a
// luminous post in the room. The same permitted mark still owns its lifetime.
const symbols: Record<TeamMark['kind'], readonly Stroke[]> = {
  here: [[[-.11, .11], [.11, -.11]], [[-.04, -.11], [.11, -.11], [.11, .04]]],
  battery: [[[-.10, -.15], [.10, -.15], [.10, .15], [-.10, .15], [-.10, -.15]], [[-.04, -.20], [.04, -.20]], [[-.04, .20], [.04, .20]]],
  handle: [[[-.16, .13], [-.16, -.08], [-.08, -.15], [.08, -.15], [.16, -.08], [.16, .13]], [[-.16, .08], [.16, .08]]],
  danger: [[[0, -.18], [.17, .14], [-.17, .14], [0, -.18]], [[0, -.07], [0, .04]], [[0, .085], [0, .105]]],
  help: [[[-.15, 0], [.15, 0]], [[0, -.15], [0, .15]]],
};

export function createWorldMark(kind: TeamMark['kind']): THREE.Group {
  const corners: Stroke[] = [
    [[-.28, -.15], [-.28, -.28], [-.15, -.28]],
    [[.15, -.28], [.28, -.28], [.28, -.15]],
    [[.28, .15], [.28, .28], [.15, .28]],
    [[-.15, .28], [-.28, .28], [-.28, .15]],
  ];
  const vertices: number[] = [];
  for (const stroke of [...corners, ...symbols[kind]]) for (let i = 1; i < stroke.length; i++) {
    const [ax, az] = stroke[i - 1], [bx, bz] = stroke[i];
    const length = Math.hypot(bx - ax, bz - az);
    const dx = -(bz - az) / length * .011, dz = (bx - ax) / length * .011;
    const a = [ax + dx, 0, az + dz], b = [ax - dx, 0, az - dz];
    const c = [bx + dx, 0, bz + dz], d = [bx - dx, 0, bz - dz];
    vertices.push(...a, ...c, ...b, ...b, ...c, ...d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const ink = new THREE.MeshStandardMaterial({
    color: kind === 'danger' ? '#cf9c65' : '#d9d1b6',
    roughness: 1, metalness: 0, transparent: true, opacity: .78,
    depthTest: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, ink));
  return group;
}

export function placeWorldMark(group: THREE.Group, mark: TeamMark, level: KnockLevel, time: number): void {
  const floor = floorAt(level, mark.position.x, mark.position.z);
  group.position.set(mark.position.x, floor ? floorHeight(floor, mark.position.x, mark.position.z) + .012 : mark.position.y + .012, mark.position.z);
  const normal = new THREE.Vector3(-(floor?.slopeX ?? 0), 1, -(floor?.slopeZ ?? 0)).normalize();
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  group.visible = mark.expiresAt > time;
  const ink = (group.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
  ink.opacity = .78 * THREE.MathUtils.clamp((mark.expiresAt - time) / 2, 0, 1);
}
