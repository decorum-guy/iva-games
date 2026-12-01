import {
  BoxGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';

function timber(parent, start, end, width, color) {
  const a = new Vector3(...start),
    b = new Vector3(...end);
  const piece = new Mesh(
    new BoxGeometry(width, a.distanceTo(b), width * 0.76),
    new MeshStandardMaterial({ color, roughness: 0.94 }),
  );
  piece.position.copy(a).lerp(b, 0.5);
  piece.quaternion.setFromUnitVectors(
    new Vector3(0, 1, 0),
    b.sub(a).normalize(),
  );
  parent.add(piece);
  return piece;
}
function post(parent, x, height, z = 0) {
  timber(parent, [x, 0, z], [x + 0.008, height, z], 0.088, 0x6b4a32);
  timber(
    parent,
    [x + 0.014, height * 0.17, z + 0.034],
    [x + 0.013, height * 0.83, z + 0.034],
    0.012,
    0xae895d,
  );
}
function gate(color) {
  const pivot = new Group(),
    gate = new Group();
  post(gate, -0.36, 0.47);
  post(gate, 0.35, 0.4);
  pivot.position.set(-0.33, 0.08, 0);
  gate.add(pivot);
  timber(pivot, [0, 0.05, 0], [0.61, 0.06, 0], 0.061, 0xae8553);
  timber(pivot, [0, 0.25, 0], [0.61, 0.27, 0], 0.07, 0xbd9865);
  timber(pivot, [0.02, 0.05, 0.005], [0.58, 0.23, 0.005], 0.047, 0x87623f);
  for (const x of [0.05, 0.3, 0.56])
    timber(pivot, [x, 0, 0.012], [x, 0.33, 0.012], 0.043, 0x8f6642);
  timber(gate, [-0.361, 0.31, 0.041], [-0.36, 0.413, 0.041], 0.056, color);
  gate.rotation.set(0.58, -0.18, 0);
  return { gate, pivot };
}
function marker(color) {
  const group = new Group();
  // Two iron staples hold a bright sliding bolt. The coloured thumb tab is visible from above.
  timber(group, [-0.16, 0.07, 0], [0.16, 0.07, 0], 0.13, 0x835b35);
  for (const x of [-0.115, 0.095])
    timber(group, [x, 0.008, 0.04], [x, 0.128, 0.04], 0.043, 0x48483d);
  const bolt = new Mesh(
    new CylinderGeometry(0.024, 0.024, 0.37, 10),
    new MeshStandardMaterial({
      color: 0xc5bd9d,
      metalness: 0.56,
      roughness: 0.36,
    }),
  );
  bolt.rotation.z = Math.PI / 2;
  bolt.position.set(0, 0.091, 0.074);
  group.add(bolt);
  timber(group, [0.035, 0.09, 0.076], [0.035, 0.207, 0.076], 0.046, color);
  group.rotation.x = 0.6;
  return group;
}
function boulders(variation, frost) {
  const field = new Group();
  for (const [x, y, z, w, h, d, c] of [
    [0, 0.05, 0, 0.27, 0.17, 0.19, 0x7b7769],
    [-0.22, 0, 0.01, 0.16, 0.12, 0.13, 0x8f8b74],
    [0.18, -0.02, 0.04, 0.14, 0.115, 0.1, 0x616858],
  ]) {
    const geometry = new DodecahedronGeometry(1, 1),
      positions = geometry.attributes.position,
      colors = [];
    for (let i = 0; i < positions.count; i++) {
      const px = positions.getX(i),
        py = positions.getY(i),
        pz = positions.getZ(i);
      const scar = Math.sin(px * 7 + py * 13 + pz * 9 + variation),
        mineral = Math.cos(11 * px - 6 * py + variation);
      const f = 1 + scar * 0.105;
      positions.setXYZ(i, px * f, py * f, pz * f);
      const tint = new Color(c).multiplyScalar(0.87 + 0.1 * mineral);
      if (frost) tint.lerp(new Color(0x4b6066), 0.66);
      if (py > 0.32 && scar > -0.2) tint.lerp(new Color(frost ? 0xb3c3c1 : 0x89905d), 0.42);
      colors.push(tint.r, tint.g, tint.b);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const stone = new Mesh(
      geometry,
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        flatShading: true,
      }),
    );
    stone.position.set(x, y, z);
    stone.scale.set(w, h, d);
    stone.rotation.set(0.27, variation + x * 4, 0.16);
    field.add(stone);
  }
  field.rotation.x = 0.5;
  return field;
}
export function shadowMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'),
    gradient = ctx.createRadialGradient(32, 32, 3, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(24,20,13,.77)');
  gradient.addColorStop(0.47, 'rgba(24,20,13,.5)');
  gradient.addColorStop(1, 'rgba(24,20,13,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}
export function contactShadow(parent, map, x, y, w, h) {
  const shade = new Sprite(
    new SpriteMaterial({ map, transparent: true, depthWrite: false }),
  );
  shade.position.set(x, y, -0.44);
  shade.scale.set(w, h, 1);
  shade.renderOrder = -1;
  parent.add(shade);
  return shade;
}
export function dressYard(scene, shadow, board) {
  const hinges = [];
  const frost = board.predators.some(wolf => wolf.hunter);
  for (const id of board.rocks) {
    const rock = boulders(id * 0.17, frost);
    rock.position.set((id % 5) + 0.51, Math.floor(id / 5) + 0.48, 0);
    scene.add(rock);
    contactShadow(
      scene,
      shadow,
      rock.position.x,
      rock.position.y - 0.06,
      0.75,
      0.27,
    );
  }
  const doors = [...board.keepers];
  if (board.latch !== null) doors.push([board.exits[0], board.latch]);
  for (const [exit, latch] of doors) {
    const color = exit === board.exits[0] ? 0xb74826 : 0x31547a;
    const { gate: door, pivot } = gate(color),
      post = marker(color);
    const sideGate = exit % 5 === 4;
    if (sideGate) door.rotation.set(0.77, -1.16, 0);
    door.position.set(
      (exit % 5) + 0.52,
      Math.floor(exit / 5) + (sideGate ? 0.45 : 0.57),
      -0.25,
    );
    post.position.set((latch % 5) + 0.25, Math.floor(latch / 5) + 0.085, 1.15);
    scene.add(door, post);
    contactShadow(
      scene,
      shadow,
      door.position.x,
      door.position.y - 0.012,
      0.94,
      0.15,
    );
    hinges.push({ pivot, latch });
  }
  if (board.anchor !== null) {
    const watch = boulders(board.anchor * 0.17, true);
    watch.scale.setScalar(0.57);
    watch.position.set((board.anchor % 5) + 0.26, Math.floor(board.anchor / 5) + 0.15, 0.1);
    scene.add(watch);
  }
  return function showOpen(cell, latched) {
    for (const { pivot, latch } of hinges)
      pivot.rotation.y = latch === cell || (latch === board.latch && latched) ? -0.94 : 0;
  };
}
