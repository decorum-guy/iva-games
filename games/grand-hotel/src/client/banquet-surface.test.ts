import { describe, expect, it } from 'vitest';
import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import { physicalModules } from '../games/physical';
import type { GamePlayer } from '../types';
import {
  banquetSurfaceNormal,
  banquetSurfacePlane,
  banquetSurfaceQuaternion,
} from './banquet-surface';

function players(): GamePlayer[] {
  return Array.from({ length: 2 }, (_, seat) => ({
    id: `p${seat}`,
    seat,
    name: `Guest ${seat}`,
    bot: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    alive: true,
    health: 1,
    score: 0,
    progress: 0,
    pose: 'idle',
    data: {},
  }));
}

describe('Banquet rendered surface agrees with simulation', () => {
  it.each([
    { x: 0, z: 2.4, owner: 'p0' },
    { x: 0, z: -2.4, owner: 'p1' },
    { x: 2.1, z: 1.5, owner: 'p0' },
    { x: -2.1, z: 1.5, owner: 'p0' },
    { x: -2.1, z: -1.5, owner: 'p1' },
  ])('supports an actual settled teapot at $x,$z', ({ x, z, owner }) => {
    const game = physicalModules.banquet!;
    const arena = game.create(7029, players(), 1);
    expect(game.act(arena, owner, { kind: 'place', target: 'teapot', x, z })).toBe(true);
    // Let the real spring table and contact solver produce the tilt and height.
    // No duplicate contact formula or manually positioned dish supplies the oracle.
    for (let i = 0; i < 180; i++) {
      arena.elapsed += 1 / 120;
      game.step(arena, 1 / 120, {});
    }
    const table = arena.entities.find((entity) => entity.kind === 'table')!;
    const dish = arena.entities.find((entity) => entity.kind === 'teapot')!;
    expect(dish.data?.settled).toBe(true);
    expect(dish.data?.fallen).toBe(false);
    const tiltX = table.data!.tiltX as number;
    const tiltZ = table.data!.tiltZ as number;
    expect(Math.hypot(tiltX, tiltZ)).toBeGreaterThan(0.01);
    if (x !== 0) expect(Math.abs(tiltZ)).toBeGreaterThan(0.01);
    const contact = new Vector3(dish.x, dish.y - dish.sy! / 2, dish.z);
    expect(Math.abs(banquetSurfacePlane(tiltX, tiltZ).distanceToPoint(contact))).toBeLessThan(
      1e-10,
    );
    const inverseOrientation = banquetSurfaceQuaternion(tiltX, tiltZ).invert();
    contact.sub(new Vector3(table.x, table.y, table.z)).applyQuaternion(inverseOrientation);
    expect(Math.abs(contact.y)).toBeLessThan(1e-10);
  });

  it.each([
    [0, 0],
    [0.2, 0],
    [0, -0.25],
    [0.2, 0.1],
    [-0.32, 0.32],
    [0.32, -0.32],
  ])('picks the visible tilted tabletop at slopes %s,%s', (tiltX, tiltZ) => {
    const geometry = new PlaneGeometry(7.6, 7.6).rotateX(-Math.PI / 2);
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const table = new Mesh(geometry, material);
    table.position.set(0, 1, 0);
    table.quaternion.copy(banquetSurfaceQuaternion(tiltX, tiltZ));
    table.updateMatrixWorld(true);
    const frame = 12.4;
    const aspect = 1040 / 711;
    const camera = new OrthographicCamera(
      (-frame * aspect) / 2,
      (frame * aspect) / 2,
      frame / 2,
      -frame / 2,
      0.1,
      100,
    );
    camera.position.set(8.7, 12.8, 15.8);
    camera.lookAt(0, 1.05, -0.35);
    camera.updateMatrixWorld(true);
    try {
      for (const [x, z] of [
        [0.2, 1.8],
        [-1.4, 1.2],
        [1.2, -0.6],
      ]) {
        const visiblePoint = table.localToWorld(new Vector3(x, 0, z));
        const screenPoint = visiblePoint.clone().project(camera);
        const ray = new Raycaster();
        ray.setFromCamera(new Vector2(screenPoint.x, screenPoint.y), camera);
        const hit = ray.intersectObject(table)[0];
        expect(hit, 'The visible tabletop is under this real camera ray').toBeDefined();
        expect(hit.point.distanceTo(visiblePoint)).toBeLessThan(1e-6);
        const picked = ray.ray.intersectPlane(banquetSurfacePlane(tiltX, tiltZ), new Vector3());
        expect(picked).not.toBeNull();
        expect(picked!.distanceTo(hit.point)).toBeLessThan(1e-6);
        const tangentX = new Vector3(1, 0, 0).applyQuaternion(table.quaternion);
        const tangentZ = new Vector3(0, 0, 1).applyQuaternion(table.quaternion);
        const normal = banquetSurfaceNormal(tiltX, tiltZ);
        expect(Math.abs(normal.dot(tangentX))).toBeLessThan(1e-12);
        expect(Math.abs(normal.dot(tangentZ))).toBeLessThan(1e-12);
      }
    } finally {
      geometry.dispose();
      material.dispose();
    }
  });

  it('updates reusable targets without mutating previously returned geometry', () => {
    const normal = banquetSurfaceNormal(0.2, -0.1);
    const plane = banquetSurfacePlane(0.2, -0.1);
    const quaternion = banquetSurfaceQuaternion(0.2, -0.1);
    const snapshot = {
      normal: normal.clone(),
      plane: plane.clone(),
      quaternion: quaternion.clone(),
    };
    const normalTarget = new Vector3();
    const planeTarget = new Plane();
    const quaternionTarget = new Quaternion();
    expect(banquetSurfaceNormal(-0.3, 0.3, normalTarget)).toBe(normalTarget);
    expect(banquetSurfacePlane(-0.3, 0.3, planeTarget)).toBe(planeTarget);
    expect(banquetSurfaceQuaternion(-0.3, 0.3, quaternionTarget)).toBe(quaternionTarget);
    expect(normal.equals(snapshot.normal)).toBe(true);
    expect(plane.equals(snapshot.plane)).toBe(true);
    expect(quaternion.equals(snapshot.quaternion)).toBe(true);
  });
});
