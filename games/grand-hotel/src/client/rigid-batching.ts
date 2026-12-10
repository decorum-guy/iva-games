import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface RigidBatchOptions {
  shallow?: boolean;
  protectedNames?: ReadonlySet<string>;
  materialCache: Map<string, THREE.Material>;
  /** Source geometries must be immutable, as HotelArt's cached primitives are. */
  geometryCache: Map<string, THREE.BufferGeometry>;
}

interface Candidate {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  matrix: THREE.Matrix4;
  vertexColor: THREE.Color | null;
  materialKey: string;
}

function geometryFormat(geometry: THREE.BufferGeometry): string {
  return [
    !!geometry.index,
    ...Object.entries(geometry.attributes)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, attribute]) =>
        [name, attribute.itemSize, attribute.normalized, attribute.array.constructor.name].join(
          ':',
        ),
      ),
  ].join('|');
}

/** Keep the complete built-in PBR state; only diffuse colour becomes a vertex attribute. */
function colorBatchKey(material: THREE.Material): string | null {
  if (
    !(material instanceof THREE.MeshStandardMaterial) ||
    material.type !== 'MeshStandardMaterial' ||
    material.vertexColors ||
    material.clippingPlanes?.length ||
    material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
    material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey
  )
    return null;
  // Textured/custom-shader materials retain their original per-material batching path.
  if (Object.values(material).some((value) => value instanceof THREE.Texture)) return null;
  const state = material.toJSON() as unknown as Record<string, unknown>;
  for (const key of ['uuid', 'name', 'metadata', 'color', 'userData']) delete state[key];
  return `rigid-color:${JSON.stringify(state)}`;
}

/**
 * Merge opaque, rigid geometry inside one ownership boundary. Animated joints,
 * separately interactive roots and transparent sorting remain separate objects.
 * The caller owns both caches and disposes each cached resource once.
 */
export function batchRigidMeshes(group: THREE.Group, options: RigidBatchOptions): void {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map<string, Candidate[]>();
  const materialKeys = new Map<THREE.Material, string | null>();
  const visit = (node: THREE.Object3D): void => {
    if (
      !node.visible ||
      options.protectedNames?.has(node.name) ||
      node.userData.target !== undefined ||
      node.userData.rig ||
      (node instanceof THREE.Group && node.renderOrder !== 0)
    )
      return;
    if (
      node instanceof THREE.Mesh &&
      !(node instanceof THREE.InstancedMesh) &&
      !(node instanceof THREE.SkinnedMesh) &&
      !Array.isArray(node.material) &&
      !node.material.transparent &&
      node.material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
      node.material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey &&
      !(node.material instanceof THREE.MeshStandardMaterial && node.material.displacementMap) &&
      !Object.keys(node.geometry.morphAttributes).length &&
      node.geometry.drawRange.start === 0 &&
      node.geometry.drawRange.count === Infinity &&
      node.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
      node.onAfterRender === THREE.Object3D.prototype.onAfterRender
    ) {
      const matrix = new THREE.Matrix4().multiplyMatrices(inverse, node.matrixWorld);
      // A baked reflection changes winding; leave such meshes in their original transform.
      if (matrix.determinant() > 0) {
        if (!materialKeys.has(node.material))
          materialKeys.set(node.material, colorBatchKey(node.material));
        const colorKey = materialKeys.get(node.material) ?? null;
        const materialKey = colorKey ?? `rigid-material:${node.material.uuid}`;
        const key = [
          materialKey,
          geometryFormat(node.geometry),
          node.castShadow,
          node.receiveShadow,
          node.renderOrder,
          node.layers.mask,
          node.frustumCulled,
        ].join('|');
        const list = buckets.get(key) ?? [];
        list.push({
          mesh: node as THREE.Mesh<THREE.BufferGeometry, THREE.Material>,
          matrix,
          vertexColor: colorKey ? (node.material as THREE.MeshStandardMaterial).color : null,
          materialKey,
        });
        buckets.set(key, list);
      }
    }
    if (!options.shallow) for (const child of node.children) visit(child);
  };
  for (const child of group.children) visit(child);

  for (const candidates of buckets.values()) {
    if (candidates.length < 2) continue;
    const first = candidates[0];
    const geometryKey = `rigid-geometry:${candidates
      .map(({ mesh, matrix, vertexColor }) =>
        [mesh.geometry.uuid, ...matrix.elements, ...(vertexColor?.toArray() ?? [])].join(','),
      )
      .join('|')}`;
    let merged = options.geometryCache.get(geometryKey);
    if (!merged) {
      const sources = candidates.map(({ mesh, matrix, vertexColor }) => {
        const geometry = mesh.geometry.clone().applyMatrix4(matrix);
        if (vertexColor) {
          const colors = new Float32Array(geometry.getAttribute('position').count * 3);
          for (let i = 0; i < colors.length; i += 3) {
            colors[i] = vertexColor.r;
            colors[i + 1] = vertexColor.g;
            colors[i + 2] = vertexColor.b;
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }
        return geometry;
      });
      merged = mergeGeometries(sources, false) ?? undefined;
      for (const source of sources) source.dispose();
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      options.geometryCache.set(geometryKey, merged);
    }

    let material = first.mesh.material;
    if (first.vertexColor) {
      const existing = options.materialCache.get(first.materialKey);
      if (existing) material = existing;
      else {
        const colored = (material as THREE.MeshStandardMaterial).clone();
        colored.color.setRGB(1, 1, 1);
        colored.vertexColors = true;
        options.materialCache.set(first.materialKey, colored);
        material = colored;
      }
    }
    const combined = new THREE.Mesh(merged, material);
    combined.castShadow = first.mesh.castShadow;
    combined.receiveShadow = first.mesh.receiveShadow;
    combined.renderOrder = first.mesh.renderOrder;
    combined.layers.mask = first.mesh.layers.mask;
    combined.frustumCulled = first.mesh.frustumCulled;
    for (const { mesh } of candidates) mesh.removeFromParent();
    group.add(combined);
  }
}
