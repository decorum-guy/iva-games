import * as T from 'three';

// The paint probe sees about one texel per degree on a phone. Keep the
// authored colours and transforms of the big silhouettes. Do not send the
// balconies, rail bolts and individual branchlets to eight extra cameras.
export function reflectedStreet(scene: T.Scene) {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  const shape = new T.BoxGeometry();
  const crown = new T.IcosahedronGeometry(0.5);
  const surface = new T.MeshLambertMaterial();
  const batches = new Map<string, { geo: T.BufferGeometry; items: number[] }>();
  const matrix = new T.Matrix4(),
    tint = new T.Color();
  const parts: T.InstancedMesh[] = [];
  function put(transform: T.Matrix4, color: number, tree: boolean) {
    const a = transform.elements;
    const key = [tree, Math.floor(a[12] / 100), Math.floor(a[14] / 100)].join();
    let cell = batches.get(key);
    if (!cell) batches.set(key, (cell = { geo: tree ? crown : shape, items: [] }));
    cell.items.push(...a, color);
  }
  function finish() {
    for (const { geo, items } of batches.values()) {
      const mesh = new T.InstancedMesh(geo, surface, items.length / 17);
      for (let i = 0; i < mesh.count; i++) {
        mesh.setMatrixAt(i, matrix.fromArray(items, i * 17));
        mesh.setColorAt(i, tint.set(items[i * 17 + 16]));
      }
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      parts.push(mesh);
      root.add(mesh);
    }
    batches.clear();
  }
  function move(x: number, z: number) {
    for (const mesh of parts) {
      const { center, radius } = mesh.boundingSphere!;
      mesh.visible = (x - center.x) ** 2 + (z + center.z) ** 2 < (92 + radius) ** 2;
    }
  }
  return { root, put, finish, move };
}
