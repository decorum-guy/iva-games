import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { batchRigidMeshes } from './rigid-batching';
import { HotelArt } from './models';

function resources() {
  return {
    materialCache: new Map<string, THREE.Material>(),
    geometryCache: new Map<string, THREE.BufferGeometry>(),
  };
}

function opaque(color: string, roughness = 0.6, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(parent: THREE.Object3D, material: THREE.Material, x = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.4), material);
  mesh.position.x = x;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function visibleMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverseVisible((object) => {
    if (object instanceof THREE.Mesh) meshes.push(object);
  });
  return meshes;
}

function triangles(root: THREE.Object3D): number {
  return visibleMeshes(root).reduce(
    (sum, mesh) =>
      sum + (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3,
    0,
  );
}

/** Geometry, normals, diffuse linear colour and PBR state, independent of mesh partitioning. */
function surfaceSamples(root: THREE.Object3D): string[] {
  root.updateMatrixWorld(true);
  const samples: string[] = [];
  for (const mesh of visibleMeshes(root)) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    const positions = mesh.geometry.getAttribute('position');
    const normals = mesh.geometry.getAttribute('normal');
    const colors = mesh.geometry.getAttribute('color');
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < positions.count; i++) {
      const position = new THREE.Vector3()
        .fromBufferAttribute(positions, i)
        .applyMatrix4(mesh.matrixWorld);
      const normal = new THREE.Vector3()
        .fromBufferAttribute(normals, i)
        .applyNormalMatrix(normalMatrix);
      const color = material.color.clone();
      if (material.vertexColors && colors)
        color.multiply(new THREE.Color(colors.getX(i), colors.getY(i), colors.getZ(i)));
      samples.push(
        [
          ...position.toArray(),
          ...normal.toArray(),
          ...color.toArray(),
          material.roughness,
          material.metalness,
        ]
          .map((value) => (Math.abs(value) < 0.00005 ? '0.0000' : value.toFixed(4)))
          .join(','),
      );
    }
  }
  return samples.sort();
}

describe('rigid geometry batching', () => {
  it('preserves world surfaces, linear colours and PBR parameters while merging diffuse colours', () => {
    const root = new THREE.Group();
    root.position.set(2.2, -0.7, 3.1);
    root.rotation.set(0.13, 0.41, -0.09);
    const red = box(root, opaque('#b92f43'), -0.8);
    red.scale.set(0.8, 1.2, 0.6);
    red.rotation.y = 0.28;
    const child = new THREE.Group();
    child.position.set(0.8, 0.3, -0.2);
    child.rotation.z = -0.16;
    root.add(child);
    box(child, opaque('#227f8c'));
    box(root, opaque('#cca95e', 0.28, 0.7), 2);
    const before = surfaceSamples(root),
      count = triangles(root);

    batchRigidMeshes(root, resources());

    expect(visibleMeshes(root)).toHaveLength(2);
    expect(triangles(root)).toBe(count);
    expect(surfaceSamples(root)).toEqual(before);
    const merged = visibleMeshes(root).find((mesh) => mesh.geometry.hasAttribute('color'))!;
    expect((merged.material as THREE.MeshStandardMaterial).color.toArray()).toEqual([1, 1, 1]);
    expect(merged.geometry.boundingBox).not.toBeNull();
    expect(merged.geometry.boundingSphere).not.toBeNull();
  });

  it('retains independently moving joints and their exact surfaces after posing', () => {
    const makeRig = () => {
      const body = new THREE.Group(),
        left = new THREE.Group(),
        right = new THREE.Group();
      left.position.x = -0.8;
      right.position.x = 0.8;
      body.add(left, right);
      for (const joint of [left, right]) {
        box(joint, opaque('#234c4f'));
        const hand = box(joint, opaque('#c99977'));
        hand.position.set(0, -0.6, 0.1);
        hand.scale.setScalar(0.4);
      }
      return { body, left, right };
    };
    const expected = makeRig(),
      actual = makeRig(),
      cache = resources();
    batchRigidMeshes(actual.left, cache);
    batchRigidMeshes(actual.right, cache);
    batchRigidMeshes(actual.body, { ...cache, shallow: true });
    for (const rig of [expected, actual]) {
      rig.body.rotation.y = 0.4;
      rig.left.rotation.set(-0.8, 0.2, -0.1);
      rig.right.rotation.set(0.5, 0, 0.3);
    }
    expect(actual.body.children).toContain(actual.left);
    expect(actual.body.children).toContain(actual.right);
    expect(visibleMeshes(actual.body)).toHaveLength(2);
    expect(surfaceSamples(actual.body)).toEqual(surfaceSamples(expected.body));
  });

  it('preserves raycast hit positions and separate entity ownership roots', () => {
    const scene = new THREE.Group(),
      entities: THREE.Group[] = [];
    for (const x of [-2, 2]) {
      const entity = new THREE.Group();
      entity.userData.target = x < 0 ? 'left-entity' : 'right-entity';
      entity.position.x = x;
      box(entity, opaque('#792942'), -0.4);
      box(entity, opaque('#234c4f'), 0.4);
      scene.add(entity);
      entities.push(entity);
    }
    const hit = (x: number) => {
      scene.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 0, 3), new THREE.Vector3(0, 0, -1));
      const intersection = ray.intersectObjects(entities, true)[0];
      let owner: THREE.Object3D | null = intersection.object;
      while (owner && !owner.userData.target) owner = owner.parent;
      return { point: intersection.point.toArray(), target: owner?.userData.target };
    };
    const before = [-2.4, 2.4].map(hit);
    for (const entity of entities) batchRigidMeshes(entity, resources());
    expect([-2.4, 2.4].map(hit)).toEqual(before);
    expect(visibleMeshes(scene)).toHaveLength(2);
  });

  it('leaves named runtime controls, mutable transparent projections and nested targets intact', () => {
    const group = new THREE.Group(),
      material = opaque('#ded4b9');
    box(group, material, -2);
    box(group, material, -1);
    const goal = box(group, material, 0);
    goal.name = 'closed-goal';
    const hidden = box(group, material, 1);
    hidden.visible = false;
    const projection = box(
      group,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8 }),
      2,
    );
    const target = new THREE.Group();
    target.userData.target = 'independent';
    box(target, material, 3);
    box(target, material, 4);
    group.add(target);

    batchRigidMeshes(group, { ...resources(), protectedNames: new Set(['closed-goal']) });

    expect(group.getObjectByName('closed-goal')).toBe(goal);
    expect(goal.parent).toBe(group);
    expect(hidden.parent).toBe(group);
    expect(hidden.visible).toBe(false);
    expect(target.children).toHaveLength(2);
    const nextProjectionMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      color: '#163e3b',
    });
    projection.material = nextProjectionMaterial;
    expect(projection.parent).toBe(group);
    expect(projection.material).toBe(nextProjectionMaterial);
  });

  it('does not merge incompatible shadow state, PBR parameters, reflected or custom-shader meshes', () => {
    const group = new THREE.Group(),
      cache = resources();
    box(group, opaque('#234c4f', 0.2));
    box(group, opaque('#792942', 0.8), 1);
    const noShadow = box(group, opaque('#234c4f', 0.2), 2);
    noShadow.castShadow = false;
    const reflected = box(group, opaque('#234c4f', 0.2), 3);
    reflected.scale.x = -1;
    const customMaterial = opaque('#ded4b9');
    customMaterial.onBeforeCompile = () => undefined;
    const customA = box(group, customMaterial, 4),
      customB = box(group, customMaterial, 5);
    batchRigidMeshes(group, cache);
    expect(visibleMeshes(group)).toHaveLength(6);
    expect(customA.parent).toBe(group);
    expect(customB.parent).toBe(group);
    expect(reflected.scale.x).toBe(-1);
    expect(noShadow.castShadow).toBe(false);
  });

  it('reuses immutable merged buffers and materials without mutating shared source geometry', () => {
    const cache = resources(),
      geometry = new THREE.BoxGeometry(1, 1, 1);
    const source = Array.from(geometry.getAttribute('position').array);
    const build = (offset: number) => {
      const group = new THREE.Group();
      group.position.x = offset;
      for (const [x, color] of [
        [-1, '#234c4f'],
        [1, '#792942'],
      ] as const) {
        const mesh = new THREE.Mesh(geometry, opaque(color));
        mesh.position.x = x;
        group.add(mesh);
      }
      batchRigidMeshes(group, cache);
      return visibleMeshes(group)[0];
    };
    const first = build(0),
      second = build(8);
    expect(second.geometry).toBe(first.geometry);
    expect(second.material).toBe(first.material);
    expect(Array.from(geometry.getAttribute('position').array)).toEqual(source);
    expect(geometry.hasAttribute('color')).toBe(false);
    expect(cache.geometryCache.size).toBe(1);
  });

  it('keeps complete articulated production guests within the rigid draw-object budget', () => {
    const art = new HotelArt();
    for (let seat = 0; seat < 6; seat++) {
      const rig = art.createCharacter('#49746c', seat);
      expect(visibleMeshes(rig.root).length).toBeLessThanOrEqual(16);
      for (const joint of [rig.head, rig.leftArm, rig.rightArm, rig.leftLeg, rig.rightLeg])
        expect(joint.parent).toBe(rig.body);
      expect(rig.shadow.parent).toBe(rig.root);
      expect(rig.ring.parent).toBe(rig.root);
    }
    // These transparent materials cover one plane, preserving both faces in a single pass.
    const material = art.flat('#000000', 0.22);
    expect(material.side).toBe(THREE.DoubleSide);
    expect(material.forceSinglePass).toBe(true);
    expect(material.depthWrite).toBe(false);
    art.dispose();
  });
});
