import * as T from 'three';
import { angle, at, city, HALF, offset, tunnel, type Sample } from './roads';

// Bake small repeatable textures once. Alpha-tested sprays keep a broken
// silhouette in the sun shadow without one mesh per leaf.
function landscapeMaterials() {
  let seed = 4581;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function paint(size: number, draw: (c: CanvasRenderingContext2D) => void) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = size;
    draw(tile.getContext('2d')!);
    const tex = new T.CanvasTexture(tile);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const spray = paint(256, (c) => {
    for (let i = 0; i < 80; i++) {
      const a = 2.4 * i,
        rad = Math.sqrt(rand()) * 98;
      const x = 128 + rad * Math.cos(a),
        y = 124 + rad * Math.sin(a);
      c.strokeStyle = '#766754';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(128, 147);
      c.quadraticCurveTo(x, 147, x, y);
      c.stroke();
      for (let j = 0; j < 44; j++) {
        const l = 35 + (256 - y) * 0.11 + rand() * 30;
        c.fillStyle = 'hsl(69,23%,' + l + '%)';
        c.beginPath();
        c.ellipse(
          x + rand() * 36 - 18,
          y + rand() * 33 - 16,
          2 + rand() * 5,
          1.7 + rand() * 2,
          rand() * Math.PI,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
  });
  const layers = paint(512, (c) => {
    const img = c.createImageData(512, 512);
    const field = Float32Array.from({ length: 256 * 256 }, () => rand() - 0.5);
    function noise(x: number, y: number, f: number) {
      const u = x * f,
        v = y * f,
        i = Math.floor(u),
        j = Math.floor(v);
      const row = (k: number) =>
        field[(k & (f - 1)) * 256 + (i & (f - 1))] * (1 - u + i) +
        field[(k & (f - 1)) * 256 + ((i + 1) & (f - 1))] * (u - i);
      return row(j) * (1 - v + j) + row(j + 1) * (v - j);
    }
    for (let i = 0; i < 512 * 512; i++) {
      const x = (i % 512) / 512,
        y = Math.floor(i / 512) / 512;
      const grain =
        noise(x, y, 8) * 0.56 + noise(x, y, 32) * 0.25 + noise(x, y, 64) * 0.14 + noise(x, y, 256) * 0.12;
      const split = (y + grain * 0.063) * 24;
      const seam = split - Math.floor(split);
      const v =
        187 + grain * 141 + noise(x, y, 128) * 55 + rand() * 26 - (seam < 0.095 ? 51 : seam < 0.19 ? -31 : 0);
      img.data.set([v + 6, v, v - 10, 255], 4 * i);
    }
    c.putImageData(img, 0, 0);
  });
  const stone = new T.MeshStandardMaterial({
    map: layers,
    bumpMap: layers,
    bumpScale: 0.15,
    roughness: 0.94,
  });
  const leaves = new T.MeshLambertMaterial({ map: spray, alphaTest: 0.38, side: T.DoubleSide });
  stone.addEventListener('dispose', () => layers.dispose());
  leaves.addEventListener('dispose', () => spray.dispose());
  return { stone, leaves };
}
export function world(scene: T.Scene) {
  let seed = 1979;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const cube = new T.BoxGeometry(),
    rock = new T.IcosahedronGeometry(1, 1),
    leaf = new T.PlaneGeometry(1, 1);
  const { leaves, stone } = landscapeMaterials();
  const pos = rock.getAttribute('position');
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j),
      y = pos.getY(j),
      z = pos.getZ(j);
    const r = 1 + 0.14 * Math.sin(x * 13 + y * 7 + z * 6);
    pos.setXYZ(j, x * r, y * r, z * r);
  }
  rock.computeVertexNormals();
  const batches = new Map<string, { g: T.BufferGeometry; glow: boolean; items: [T.Matrix4, number][] }>();
  const dummy = new T.Object3D();
  function put(g: T.BufferGeometry, c: number, p: T.Vector3, w: number, h: number, d: number, glow = false) {
    const id = [g.id, glow, Math.floor(p.x / 185), Math.floor(p.z / 185)].join();
    let batch = batches.get(id);
    if (!batch) batches.set(id, (batch = { g, glow, items: [] }));
    dummy.position.copy(p);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    batch.items.push([dummy.matrix.clone(), c]);
  }
  function block(
    p: Sample,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    c: number,
    tilt = 0,
    glow = false,
    grade = 0,
    g: T.BufferGeometry = cube,
  ) {
    const v = offset(p, 0, x);
    dummy.rotation.set(grade, -p.a, tilt, 'YXZ');
    put(g, c, new T.Vector3(v.x, v.y + y, -v.z), w, h, d, glow);
  }
  function tree(p: Sample, x: number) {
    const h = 5 + rand() * 4;
    block(p, x, h / 2 - 1, 0.4, h + 2, 0.43, 0x49342c, 0.11 * Math.sign(x));
    for (const branch of [-1, 1])
      block(p, x + branch * 1.2, h * 0.79, 0.21, h * 0.72, 0.21, 0x482f23, -branch * 0.56);
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4,
        r = 3.74 * Math.sqrt(i / 20),
        tilt = rand() - 0.5;
      const anchor = offset(p, Math.sin(a) * r, x + Math.cos(a) * r - Math.sign(x) * 1.16) as Sample;
      anchor.a += a;
      block(
        anchor,
        0,
        h + 3.4 - r * 0.71 + rand() * 1.35,
        4.1 + rand() * 2,
        3.4 + rand() * 1.4,
        1,
        [0x335424, 0x557630, 0x899834, 0x2f5636][i % 4],
        tilt,
        false,
        (rand() - 0.5) * 1.9,
        leaf,
      );
    }
  }
  const hills = new T.Group();
  for (let layer = 0; layer < 3; layer++) {
    const verts: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= 580; i++) {
      const phi = (i / 580) * Math.PI * 2,
        r = 590 + layer * 180;
      const x = Math.cos(phi) * r,
        z = Math.sin(phi) * r;
      const y =
        28 +
        layer * 54 +
        (21 + layer * 17) * Math.sin(phi * 8 + layer * 3) +
        17 * Math.cos(21 * phi + layer) +
        rand() * 12;
      verts.push(x, -180, z, x, y, z);
      const j = i * 2;
      if (i) idx.push(j - 2, j - 1, j, j - 1, j + 1, j);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    hills.add(
      new T.Mesh(
        geo,
        new T.MeshBasicMaterial({ side: T.DoubleSide, color: [0x685c72, 0x946d78, 0xba8582][layer] }),
      ),
    );
  }
  scene.add(hills);
  // The western breakwater is visible from the promenade and the old town.
  const pier = at(city.roads.AB, 0);
  for (let i = -26; i < 21; i++) {
    const base = offset(pier, i * 20, -297 + Math.sin(i * 0.24) * 28) as Sample;
    const h = 13 + rand() * 31 + (i % 7 === 0 ? 27 : 0);
    block(base, 0, -4, 94, 3, 22, 0x433b4a);
    block(base, 0, h / 2 - 4, 21, h, 18, [0x594456, 0x695364, 0x464661][Math.abs(i) % 3]);
    block(base, 0, h - 4, 17, 3, 10, 0x3d3c51);
    for (let j = 0; j < h - 7; j += 3) {
      for (let k = -1; k <= 1; k++)
        if (rand() > 0.37) block(offset(base, k * 5) as Sample, 10.56, j, 1, 1.4, 3.9, 0xffbc7d, 0, true);
    }
  }
  // A sunset observation wheel. Spokes and gondolas share the same hub.
  const wheel = offset(pier, 263, -126) as Sample;
  block(wheel, 0, -4, 65, 3.4, 16, 0x514453);
  block(wheel, 0, -2.3, 64, 0.32, 15.9, 0xffc279, 0, true);
  for (let j = 0; j < 12; j++) block(offset(wheel, j * 14) as Sample, 0, -4, 5, 2.8, 15, 0x534447);
  for (const k of [-1, 1]) block(wheel, k * 8, 13, 1.5, 40, 1.6, 0xbb542e, k * 0.43);
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32;
    block(wheel, Math.cos(a) * 31, 31 + Math.sin(a) * 31, 0.74, 3.17, 0.55, 0xfdd594, a, true);
    if (i % 4 === 0) {
      block(wheel, Math.cos(a) * 15.5, 31 + Math.sin(a) * 15.5, 31, 0.21, 0.32, 0x8a4d43, a);
      block(wheel, Math.cos(a) * 31, 30 + Math.sin(a) * 31, 2.6, 2.4, 1.9, 0xcd3822);
      block(wheel, Math.cos(a) * 31, 30.3 + Math.sin(a) * 31, 2.66, 0.98, 2, 0xffe08b, 0, true);
    }
  }
  // Cable stays on the elevated expressway. Deck and pylons follow the grade.
  for (const u of [310, 930]) {
    const base = at(city.roads.EF, u);
    for (const k of [-1, 1]) {
      block(base, k * 10, 10, 2.2, 114, 3.6, 0xbd4929);
      block(base, k * 10, 67.4, 1, 0.9, 1, 0xff3524, 0, true);
      for (const sign of [-1, 1])
        for (let j = 1; j < 9; j++) {
          const toe = at(city.roads.EF, u + sign * j * 15, k * 9.3),
            top = offset(base, 0, 10 * k);
          const a = new T.Vector3(toe.x, toe.y, -toe.z),
            b = new T.Vector3(top.x, top.y + 67 - j * 2, -top.z);
          dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
          put(cube, 0xd2bf9a, a.clone().lerp(b, 0.5), 0.17, a.distanceTo(b), 0.17);
        }
    }
    block(base, 0, 44, 21, 2.5, 2.8, 0xb14229);
  }
  const steel = 0x364352,
    gold = 0xffb531;
  for (const [id, r] of Object.entries(city.roads)) {
    const urban = ['AB', 'GA', 'FG', 'HG'].includes(id);
    const wild = ['CD', 'DE', 'EJ', 'CJ'].includes(id);
    for (let s = 2, i = 0; s < r.length; s += 4, i++) {
      const p = at(r, s),
        grade = Math.atan((at(r, s + 2).y - at(r, s - 2).y) / 4);
      const curve = angle(at(r, s + 15).a - at(r, s - 15).a);
      const covered = tunnel(p) > 0.02;
      block(p, 0, -0.54, 16.6, 1.04, 4.52, 0x6e6867, 0, false, grade);
      if (i % 5 === 0) block(p, 0, -p.y / 2 - 1, 5, p.y + 1, 2.6, 0x877973);
      if (covered) {
        block(p, 0, 7.3, 18, 1, 4.6, 0x56535b, 0, false, grade);
        for (const k of [-1, 1]) block(p, 4 * k, 6.77, 0.4, 0.08, 3.4, 0xffe8af, 0, true, grade);
      }
      for (const k of [-1, 1]) {
        const x = k * HALF;
        // Leave both mouths of a junction unobstructed.
        const clear = (d: number) => {
          const v = offset(p, 0, d * k);
          for (const n of [-1, 0, 1]) {
            const a = city.nearest(offset(v, n * 2));
            if (a.hit && a.hit.id !== id && a.error < HALF + 2) return false;
          }
          return true;
        };
        if (!clear(8.5)) continue;
        block(p, x, 0.21, 0.32, 0.43, 4.22, 0x8f8984, 0, false, grade);
        block(p, x, 0.56, 0.16, 0.37, 0.19, steel);
        block(p, x, 0.49, 0.26, 0.063, 4.24, 0xbda789, 0, false, grade);
        if (i % 2 === 0) block(p, x - k * 0.16, 0.31, 0.08, 0.14, 0.34, 0xffc881, 0, true);
        block(p, x, 0.72, 0.39, 0.089, 4.26, steel, 0, false, grade);
        block(p, x, 0.81, 0.16, 0.12, 0.32, i % 3 ? 0xf9ebc3 : gold, 0, true);
        if (covered) {
          block(p, x + k * 0.6, 3.1, 1.04, 8, 4.45, 0x73675d, 0, false, grade);
          block(p, x, 1.55, 0.15, 0.16, 4.15, 0xff9734, 0, true, grade);
          continue;
        }
        if (Math.abs(curve) > 0.093 && Math.sign(curve) === -k && i % 3 === 0) {
          block(p, x, 1.54, 1.26, 1.21, 0.11, 0x14202c);
          for (const side of [-1, 1])
            for (const sign of [-1, 1]) {
              const u = offset(p, side * 0.069) as Sample;
              block(u, x, 1.54 + sign * 0.204, 0.681, 0.169, 0.034, gold, k * sign * 0.73, true);
            }
        }
        if (i % 8 === 0 && clear(11)) {
          block(p, x + 0.38 * k, 4, 0.14, 8, 0.14, steel);
          block(p, x - k * 1.16, 7.97, 3.22, 0.13, 0.2, steel);
          block(p, x - k * 2.3, 7.87, 1.08, 0.11, 0.29, 0xffe7ba, 0, true);
        }
        if (k === 1 || wild || (id === 'GA' && k === -1)) {
          if (!clear(14) || !clear(23)) continue;
          if (wild) {
            const h = (k === 1 ? 12 : 1) + rand() * 17;
            block(
              p,
              k * (24 + rand() * 3),
              -8,
              14,
              h + 7,
              10,
              [0x866e66, 0xaa8874, 0x745e59][i % 3],
              k * 0.14,
              false,
              rand() * 0.36,
              rock,
            );
          }
          if (wild) {
            block(
              p,
              k * (13 + rand() * 3),
              -0.36,
              2 + rand() * 3,
              1 + rand() * 2,
              3 + rand(),
              0x957558,
              k * 0.22,
              false,
              rand() * 0.3,
              rock,
            );
            for (let n = 0; n < 3; n++) {
              const shrub = offset(p, n * 1.25, k * (10.5 + rand() * 2)) as Sample;
              shrub.a += n * 1.1;
              block(shrub, 0, 0.47, 2.7, 1.2 + rand(), 1, 0x7c8b29, 0.18, false, 0.14, leaf);
            }
          }
          if (i % 4 === 1) tree(p, 11.55 * k);
          if (i % 3 === 1 && wild) tree(p, 16.3 * k);
          if (urban) {
            block(p, 9 * k, 0.085, 1.12, 0.16, 4.14, 0xc4b09a, 0, false, grade);
            if (i % 7 === 3) {
              for (const d of [-0.55, 0.55])
                block(offset(p, d) as Sample, k * 10.7, 0.33, 0.55, 0.64, 0.11, steel);
              for (let j = 0; j < 4; j++) block(p, k * (10.38 + j * 0.16), 0.63, 0.136, 0.08, 1.81, 0x955834);
              block(p, k * 10.98, 0.97, 0.11, 0.43, 1.87, 0x754733, -k * 0.16);
            }
            if (i % 7 === 0) {
              block(p, k * 14, 1.52, 2.3, 3.19, 3.84, 0x28354a);
              block(p, k * 14, 2.28, 2.34, 0.84, 3.9, 0xffb45d, 0, true);
              block(p, k * 14, 3.22, 3.2, 0.26, 4.32, 0xb94e34);
            }
          }
          block(p, 16 * k, -0.75, 16, 1.41, 4.7, wild ? 0x70643f : 0x957e6b, 0, false, grade);
          if (urban && i % 6 === 0 && clear(33)) {
            const h = 11 + Math.floor(rand() * 9) * 3;
            for (const sign of [-1, 1]) {
              const side = offset(p, sign * 10.56) as Sample;
              for (let j = 4; j < h - 1; j += 3) {
                block(side, 30 * k, j, 14, 1.81, 0.13, 0x253847);
                for (let bay = -2; bay <= 2; bay++) {
                  if (rand() > 0.6) block(side, (30 + bay * 2.7) * k, j, 2.28, 1.58, 0.16, 0xffc985, 0, true);
                  block(side, (31.3 + bay * 2.7) * k, j, 0.24, 2, 0.22, 0x86786a);
                }
              }
            }
            block(p, 30 * k, h / 2 - 3, 16, h + 6, 21, [0xc38a6c, 0xb6ac98, 0x805a57, 0x526071][i % 4], 0);
            block(p, 30 * k, h + 0.32, 17, 0.7, 22, 0x473e41);
            block(p, 28 * k, h + 1.34, 8, 2.5, 8, 0x4f545c);
            block(p, 21.4 * k, 2.68, 2.44, 0.28, 20, i % 3 ? 0xa53322 : 0xe9b550);
            block(p, 21.69 * k, 1.26, 0.65, 2.6, 18, 0x151f2b);
            for (let l = -3; l <= 3; l++) {
              const bay = offset(p, l * 3.05) as Sample;
              block(bay, 21.6 * k, h / 2, 0.96, h, 0.26, 0xb0a18d);
              if (l % 2) block(bay, 21.28 * k, 1.1, 0.23, 1.71, 2.51, 0xffc27e, 0, true);
            }
            for (let j = 4; j < h - 1; j += 3) {
              if ((i / 6) % 3 !== 1) {
                for (const z of [-6, 3]) {
                  const terrace = offset(p, z) as Sample;
                  block(terrace, 21.17 * k, j - 1, 1.85, 0.25, 5.61, 0xd2b695);
                  block(terrace, 20.32 * k, j - 0.49, 0.12, 0.8, 5.5, 0x344d57);
                  block(terrace, 20.32 * k, j - 0.05, 0.14, 0.09, 5.6, 0xe1c387);
                  for (const d of [-2.63, 0, 2.63])
                    block(offset(terrace, d) as Sample, 20.25 * k, j - 0.5, 0.08, 0.93, 0.09, steel);
                }
              }
              block(p, 21.75 * k, j - 1, 0.68, 0.18, 20, 0x574539);
              block(p, 21.94 * k, j, 0.2, 1.79, 19, 0x283e4f);
              for (let l = -2; l <= 2; l++)
                if (rand() > 0.43)
                  block(
                    offset(p, l * 3.8) as Sample,
                    21.8 * k,
                    j,
                    0.13,
                    1.53,
                    2.78,
                    rand() < 0.5 ? 0xfac07a : 0xffe5a1,
                    0,
                    true,
                  );
            }
          }
        }
      }
    }
  }
  const solid = new T.MeshStandardMaterial({ roughness: 0.79 }),
    lit = new T.MeshBasicMaterial();
  const cells: T.InstancedMesh[] = [];
  for (const { g, items, glow } of batches.values()) {
    const mesh = new T.InstancedMesh(
      g,
      glow ? lit : g === leaf ? leaves : g === rock ? stone : solid,
      items.length,
    );
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new T.Color(c));
    });
    mesh.castShadow = mesh.receiveShadow = !glow;
    mesh.computeBoundingSphere();
    scene.add(mesh);
    cells.push(mesh);
  }
  return (x: number, y: number, z: number, range: number) => {
    hills.position.set(x, y, -z);
    for (const m of cells) {
      const b = m.boundingSphere!;
      m.visible = Math.hypot(x - b.center.x, z + b.center.z) < range + b.radius;
    }
  };
}
