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
  const spray = paint(512, (c) => {
    c.scale(2, 2);
    for (let i = 0; i < 161; i++) {
      const a = 2.4 * i,
        rad = Math.sqrt(rand()) * (89 + 16 * Math.cos(a * 5));
      const x = 128 + rad * Math.cos(a),
        y = 124 + rad * Math.sin(a);
      c.strokeStyle = '#766754';
      c.lineWidth = 0.69;
      c.beginPath();
      c.moveTo(128, 147);
      c.quadraticCurveTo(x, 147, x, y);
      c.stroke();
      for (let j = 0; j < 40; j++) {
        const l = 21 + (256 - y) * 0.152 + rand() * 44;
        c.fillStyle = 'hsl(69,23%,' + l + '%)';
        c.beginPath();
        c.ellipse(
          x + rand() * 36 - 18,
          y + rand() * 33 - 16,
          1.12 + rand() * 3.27,
          0.73 + rand() * 1.34,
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
  const leaves = new T.MeshLambertMaterial({
    map: spray,
    alphaTest: 0.28,
    alphaToCoverage: true,
    emissive: 0x0a0c04,
    side: T.DoubleSide,
  });
  stone.addEventListener('dispose', () => layers.dispose());
  leaves.addEventListener('dispose', () => spray.dispose());
  // Mortar, water streaks and worn lower edges are projected in metres.
  const plaster = paint(512, (c) => {
    c.fillStyle = '#dbd9d4';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4700; i++) {
      const x = rand() * 512,
        y = rand() * 512;
      c.fillStyle = i % 3 ? '#44392b09' : '#ffffff30';
      c.fillRect(x, y, rand() * 4, rand() ** 4 * 90);
    }
    const im = c.getImageData(0, 0, 512, 512);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = (rand() - 0.5) * 52;
      for (let j = 0; j < 3; j++) im.data[i + j] += v;
    }
    c.putImageData(im, 0, 0);
    for (let j = 0; j < 4; j++) {
      const y = j * 128;
      c.fillStyle = '#514a4160';
      c.fillRect(0, y, 512, 1.4);
      c.fillStyle = '#fff6';
      c.fillRect(0, y + 2, 512, 1.2);
      for (let i = 0; i < 2; i++) {
        const x = i * 256 + 36 + (j % 2) * 112;
        c.fillStyle = '#41362d55';
        c.fillRect(x, y, 1.5, 128);
        for (const dy of [12, 116]) {
          c.beginPath();
          c.arc(x + 13, y + dy, 2, 0, 7);
          c.fill();
        }
      }
    }
  });
  const solid = new T.MeshStandardMaterial({ map: plaster, roughness: 0.83 });
  solid.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
    vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec3 p=(position+.5)*dims;
    vec2 plane=abs(normal.y)>.5?p.xz:abs(normal.z)>.5?p.xy:p.zy;
    vMapUv=plane/4.+fract(instanceMatrix[3].xz*.037);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
     #include <color_fragment>
     diffuseColor.rgb*=.87+.29*smoothstep(.0,.48,fract(vMapUv.y*4.));`,
    );
  };
  solid.addEventListener('dispose', () => plaster.dispose());
  return { stone, leaves, solid };
}
export function world(scene: T.Scene) {
  let seed = 1979;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const cube = new T.BoxGeometry(),
    rock = new T.IcosahedronGeometry(1, 2),
    leaf = new T.PlaneGeometry(1, 1);
  const trunk = new T.CylinderGeometry(0.19, 0.53, 1, 8);
  const bark = new T.MeshLambertMaterial();
  bark.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float phase = vBark.x * 176. + 2. * sin(vBark.x * 68. + vBark.y * 13.);
      float groove = sin(phase) * sin(phase * 3. + vBark.y * 8.);
      diffuseColor.rgb *= (.45 + .32 * vBark.y) * (1. + .66 * groove * (1.-smoothstep(.2,3.,fwidth(phase))));
    `,
    );
    shader.vertexShader =
      'varying vec2 vBark;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBark=uv;');
    shader.fragmentShader = 'varying vec2 vBark;\n' + shader.fragmentShader;
  };
  const { leaves, stone, solid } = landscapeMaterials();
  const pos = rock.getAttribute('position');
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j),
      y = pos.getY(j),
      z = pos.getZ(j);
    const r = 1 + 0.104 * Math.sin(x * 7 + y * 3 + z * 6) + 0.043 * Math.sin(y * 24 + x * 9);
    pos.setXYZ(j, x * r, Math.tanh(y * 1.64) * (0.91 + 0.39 * (r - 1)) + x * 0.12, z * r);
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
    const side = Math.sign(x),
      h = 3.33 + rand() * 5.32;
    const tall = rand() < 0.25,
      spread = tall ? 1.7 : 3.97 + rand() * 2.42;
    const bend = (0.051 + rand() * 0.161) * side;
    const stem = offset(p, 0, x);
    const root = new T.Vector3(stem.x, stem.y - 0.18, -stem.z);
    const point = (d: number, s: number, y: number) => {
      const t = offset(p, s, x + d - y * bend);
      return new T.Vector3(t.x, t.y + y, -t.z);
    };
    const limb = (a: T.Vector3, b: T.Vector3, r: number) => {
      dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      put(trunk, 0x665140, a.clone().lerp(b, 0.5), r, a.distanceTo(b), r);
    };
    limb(root, point(0, 0, h), 0.32 + rand() * 0.34);
    const tone = rand() < 0.5 ? [0x4e6338, 0x79934c, 0x94ad52] : [0x345c42, 0x54763d, 0x78834b];
    for (let j = 0; j < 7; j++) {
      const a = 2.4 * j + rand() * 0.43,
        r = spread * (0.51 + 0.43 * rand());
      const dx = Math.cos(a) * r,
        dz = Math.sin(a) * r;
      const top = h * (0.76 + rand() * 0.55) + 0.61,
        fork = point(dx * 0.43, dz * 0.57, top * 0.81);
      limb(point(0, 0, h * (0.31 + rand() * 0.33)), fork, 0.156);
      limb(fork, point(dx, dz, top), 0.136);
      limb(fork, point(dx * 0.82 - dz * 0.44, dz * 0.68 + dx * 0.44, top + 0.74), 0.102);
      // A shorter, drooping secondary branch below the outer crown.
      if (j % 2 === 0) {
        const bud = point(0.79 * dx - 0.28 * dz, 0.79 * dz + 0.28 * dx, top * 0.73);
        limb(fork, bud, 0.091);
        dummy.rotation.set(0.46 * Math.cos(a), a + 1.77, 0.64 * Math.sin(a), 'YXZ');
        put(leaf, tone[0], bud, 2.78, 2.42, 1);
      }
      for (let n = 0; n < 4; n++) {
        const v = n === 3 ? 0.31 : 1,
          y = top + rand() * 0.93 + (n === 3 ? (tall ? 4 : 1.7) : 0);
        const sprig = point(dx * v + rand() - 0.5, dz * v + rand() - 0.5, y);
        dummy.rotation.set((rand() - 0.5) * 1.81, n * 1.45 + a, rand() - 0.5, 'YXZ');
        put(leaf, tone[n % 3], sprig, (tall ? 2.82 : 3.77) + rand(), (tall ? 5.87 : 3.83) + rand(), 1);
      }
    }
  }
  const hills = new T.Group();
  for (let layer = 0; layer < 3; layer++) {
    const verts: number[] = [],
      colors: number[] = [],
      idx: number[] = [];
    const count = 1024;
    for (let i = 0; i <= count; i++) {
      const phi = (2 * Math.PI * i) / count;
      const ridge =
        64 +
        layer * 51 +
        Math.sin(5 * phi + layer * 1.7) * (16 + layer * 16) +
        Math.cos(14 * phi + layer) * 17 +
        Math.sin(phi * 37) * 6 +
        Math.sin(phi * 71) * 3;
      for (let j = 0; j <= 10; j++) {
        const t = j / 10,
          a = phi + 0.043 * (1 - t) * Math.sin(7 * phi);
        const fold =
          Math.cos(32 * phi + layer + 0.8 * t) +
          0.52 * Math.sin(77 * phi + 5 * t) +
          0.31 * Math.sin(141 * phi + t);
        const r = 537 + layer * 147 + 186 * t + fold * 17;
        const y =
          -21 +
          t *
            (ridge + fold * 6 + Math.sin(151 * phi + layer * 7) * 1.69 + Math.cos(312 * phi + layer) * 1.07) +
          1.98 * Math.sin(267 * phi + t * 9 + layer * 4);
        verts.push(r * Math.cos(a), y, r * Math.sin(a));
        const color = new T.Color([0x435949, 0x51616c, 0x807c78][layer]);
        if (t > 0.63 + 0.09 * fold) color.lerp(new T.Color(0xb3aea0), layer === 2 ? 0.74 : 0.26);
        color.multiplyScalar(0.8 + 0.16 * fold + 0.18 * t);
        colors.push(color.r, color.g, color.b);
        const v = i * 11 + j;
        if (i && j) idx.push(v - 12, v - 1, v, v - 12, v, v - 11);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, fog: false });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.mist = { value: 0.086 + 0.146 * layer };
      shader.uniforms.relief = { value: stone.map };
      shader.vertexShader =
        'varying vec3 slope;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n slope=position;');
      shader.fragmentShader =
        'varying vec3 slope;uniform sampler2D relief;uniform float mist;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
     vec2 uv=vec2(slope.x*.64+slope.z*.83,slope.y*.46)/89.;
     vec3 grain=texture2D(relief,uv).rgb;
     outgoingLight*=.37+grain*1.31;
     vec3 crags=texture2D(relief,uv*vec2(4.7,3.9)+grain.xy*.04).rgb;
     outgoingLight*=.47+crags*1.04;
     float air=mist+.18*(1.-smoothstep(1.,113.,slope.y));
     outgoingLight=mix(outgoingLight,vec3(.62,.691,.75),air);
     #include <opaque_fragment>`,
        );
    };
    hills.add(new T.Mesh(geo, m));
  }
  scene.add(hills);
  // The western breakwater is visible from the promenade and the old town.
  const pier = at(city.roads.AB, 0);
  for (let i = -26; i < 21; i++) {
    const base = offset(pier, i * 20, -297 + Math.sin(i * 0.24) * 28) as Sample;
    const h = 13 + rand() * 31 + (i % 7 === 0 ? 27 : 0);
    block(base, 0, -5, 34, 5, 24, 0x56514a);
    const c = [0x9c8376, 0x9f9487, 0x796d65, 0xb4a493][Math.abs(i) % 4];
    block(base, 0, h / 2 - 4, 20, h, 17, c);
    block(base, 0, h - 4, 21, 0.84, 18, 0x514a47);
    block(base, 0, h - 2.5, 11, 3, 10, 0x504e51);
    for (let j = 0; j < h - 5; j += 3.4) {
      block(base, 10.1, j, 1, 1.93, 16.5, 0x405468);
      block(base, 10.6, j - 1.21, 1.7, 0.29, 17, 0xb8a88d);
      for (let k = -2; k <= 2; k++) {
        const bay = offset(base, k * 3.17) as Sample;
        block(bay, 10.64, j, 0.23, 2.2, 0.31, c);
        if (rand() < 0.17) block(offset(bay, 1.28) as Sample, 10.61, j, 0.15, 1.6, 1.9, 0xd8ad78, 0, true);
      }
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
  // Two rims with transverse ties give the wheel depth from the side.
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32;
    const rear = offset(wheel, 3.7) as Sample;
    block(rear, Math.cos(a) * 31, 31 + Math.sin(a) * 31, 0.47, 3.15, 0.4, 0xa74124, a);
    block(rear, Math.cos(a) * 28.8, 31 + Math.sin(a) * 28.8, 0.22, 2.94, 0.28, 0x82452e, a);
    if (i % 2 === 0)
      block(
        offset(wheel, 1.84) as Sample,
        Math.cos(a) * 31,
        31 + Math.sin(a) * 31,
        0.21,
        0.21,
        3.74,
        0x863921,
        a,
      );
  }
  block(wheel, 0, 31, 3.42, 3.42, 8.18, 0xa49984);
  for (let i = 0; i < 11; i++) {
    const pontoon = offset(wheel, -7 - 12 * i) as Sample;
    block(pontoon, 0, -4.51, 8.38, 0.73, 12.1, 0x635440);
    for (const side of [-1, 1]) block(pontoon, side * 3.49, -4.83, 0.7, 3.4, 0.7, 0x4e4035);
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
        block(p, x, 0.78, 0.12, 0.069, 0.21, i % 3 ? 0xf9ebc3 : gold, 0, true);
        if (urban && k < 0 && id !== 'GA') {
          block(p, x - 1.02, -p.y * 0.5 - 1, 2.54, p.y + 2.1, 4.67, 0x756859, 0, false, grade);
          if (i % 5 === 0 && i % 15 !== 0) tree(p, -9.26);
          if (i % 4 !== 0)
            for (let n = 0; n < 3; n++) {
              const salt = offset(p, n * 1.27 - 1.6, -9.26) as Sample;
              salt.a += n * 2.137;
              block(salt, 0, 0.28, 2.36, 1.43 + rand(), 1, 0x647e3d, 0.2, false, 0.15, leaf);
            }
          for (let j = 0; j < 2; j++)
            block(
              offset(p, j * 2) as Sample,
              x - 3.34,
              -p.y - 0.57,
              1.89,
              1 + rand(),
              2.24,
              0x665a4e,
              0,
              false,
              rand(),
              rock,
            );
        }
        if (covered) {
          block(p, x - k * 0.12, 6.21, 2.41, 0.36, 4.57, 0x58504a, k * 0.69, false, grade);
          if (i % 3 === 0) block(p, x, 3.83, 0.28, 5.95, 0.23, 0x453c3c);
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
            const h = (k === 1 ? 9 : 2) + 6 * Math.sin(s * 0.063) + rand() * 7;
            block(
              p,
              k * (25 + rand() * 3),
              -6,
              13,
              h + 8,
              10,
              [0x817e73, 0x938776, 0x746f64][i % 3],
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
              0x837e67,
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
          if (i % 4 === 1 || (urban && i % 8 === 3)) tree(p, (10.27 + rand() * 2) * k);
          if (urban || wild) {
            block(p, k * 9.68, 0.26, 1.44, 0.47, 4.25, 0x716251, 0, false, grade);
            for (let j = 0; j < 5; j++) {
              const bush = offset(p, j * 0.85 - 1.7, k * (9.53 + rand() * 0.4)) as Sample;
              bush.a += rand() * Math.PI;
              block(bush, 0, 0.61, 2.54, 0.91 + rand() * 0.73, 1, 0x849443, 0.17, false, 0.19, leaf);
            }
          }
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
              block(p, k * 14, 2.28, 2.34, 0.84, 3.9, 0x435254);
              block(p, k * 14, 3.22, 3.2, 0.26, 4.32, 0xb94e34);
            }
          }
          block(p, 16 * k, -0.75, 16, 1.41, 4.7, wild ? 0x70643f : 0x957e6b, 0, false, grade);
          if (urban && i % 6 === 0 && clear(33)) {
            const floors = 3 + Math.floor(rand() ** 2 * 6),
              h = floors * 3.23 + 3.4;
            const render = [0xcdb795, 0x9b6850, 0xdecbaa, 0x968982, 0x728585][Math.floor(rand() * 5)];
            const awning = [0x763c2b, 0x3e5548, 0xbd894a][Math.floor(rand() * 3)];
            const line = 20 + rand() * 2.4;
            block(p, k * (line + 8), h / 2 - 3, 16, h + 6, 20, render);
            block(p, k * (line + 8), h + 0.18, 16.93, 0.42, 20.7, 0x6f635a);
            block(p, k * (line + 8), h + 1, 10, 2.4, 12, 0x877267);
            for (const d of [-6, 3.3])
              block(offset(p, d) as Sample, k * (line + 6), h + 1.1, 1, 3.7, 1.3, 0x74554a);
            for (const sign of [-1, 1]) {
              const side = offset(p, sign * 10.14) as Sample;
              for (let f = 1; f <= floors; f++) {
                const y = 1.57 + f * 3.23;
                block(side, k * (line + 8), y, 13.8, 1.87, 0.27, 0x324250);
                block(side, k * (line + 8), y - 1, 14.3, 0.14, 0.59, 0xbda68c);
              }
              for (let j = 0; j <= 5; j++)
                block(side, k * (line + 1.1 + 2.76 * j), h / 2, 0.74, h, 0.54, render);
            }
            const long = rand() < 0.49;
            for (let j = -2; j <= 2; j++) {
              const bay = offset(p, j * 3.94) as Sample;
              const trim = offset(bay, -1.88) as Sample;
              block(trim, (line - 0.21) * k, h / 2, 0.65, h, 0.62, render);
              block(bay, (line - 0.08) * k, 1.49, 0.26, 2.78, 3.45, 0x283441);
              block(bay, (line - 0.91) * k, 2.77, 2.01, 0.16, 3.47, awning, k * 0.15);
              block(bay, (line - 1.87) * k, 2.57, 0.11, 0.28, 3.47, awning);
              block(bay, (line - 0.28) * k, 1.34, 0.21, 2.62, 0.085, 0xa3927d);
              for (let f = 1; f <= floors; f++) {
                const y = 1.57 + f * 3.23;
                const tint = rand();
                block(
                  bay,
                  (line - 0.061) * k,
                  y,
                  0.21,
                  2.19,
                  2.46,
                  tint < 0.1 ? 0xe6b472 : tint < 0.47 ? 0x4d5b5c : 0x283b47,
                  0,
                  tint < 0.1,
                );
                block(bay, (line - 0.21) * k, y, 0.127, 2.24, 0.104, 0xa29682);
                block(bay, (line - 0.24) * k, y + 1.14, 0.61, 0.19, 2.81, render);
                block(bay, (line - 0.22) * k, y - 1.19, 0.57, 0.22, 2.73, 0x9a8470);
                if (j % 2 === 0 || long) {
                  block(bay, (line - 0.91) * k, y - 1.28, 2, 0.21, 3.78, 0xc5b394);
                  block(bay, (line - 1.84) * k, y - 0.66, 0.089, 0.93, 3.7, 0x455457);
                  block(bay, (line - 1.86) * k, y - 0.17, 0.13, 0.086, 3.81, 0xbcb4a1);
                  if (rand() < 0.42) block(bay, (line - 1.93) * k, y - 0.47, 0.31, 0.42, 1.72, 0x604935);
                } else
                  for (const d of [-1.38, 1.38])
                    block(offset(bay, d) as Sample, k * (line - 0.32), y, 0.28, 2.19, 0.43, awning);
              }
            }
          }
        }
      }
    }
  }
  const lit = new T.MeshBasicMaterial();
  const cells: T.InstancedMesh[] = [];
  for (const { g, items, glow } of batches.values()) {
    const mesh = new T.InstancedMesh(
      g,
      glow ? lit : g === leaf ? leaves : g === rock ? stone : g === trunk ? bark : solid,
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
    hills.position.set(x * 0.964 + 48, y * 0.25, -z * 0.964 + 18);
    for (const m of cells) {
      const b = m.boundingSphere!;
      m.visible = Math.hypot(x - b.center.x, z + b.center.z) < range + b.radius;
    }
  };
}
