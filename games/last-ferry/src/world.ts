import { reflectedStreet } from './reflectedStreet';
import { kiosk, pierWalk } from './promenade';
import { coastline } from './capes';
import { ridges } from './atmosphere';
import * as T from 'three';
import { harbour, roofForm } from './quay';
import { glazing } from './glazing';
import { outcrop, shale } from './bedrock';
import { foliage, growTrees, highland } from './grove';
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
  const { leaves, leaf } = foliage(rand);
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
  const stone = shale(layers);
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
  return { stone, leaves, leaf, solid };
}
// Carry the station, elevation and lateral distance of each tunnel
// segment into its material. The baked fixture pools continue beyond
// the moving shadow camera, where an outdoor light would leak inside.
function tunnelLining(solid: T.MeshStandardMaterial) {
  const panel = solid.clone();
  panel.onBeforeCompile = (shader, renderer) => {
    solid.onBeforeCompile(shader, renderer);
    shader.vertexShader =
      'attribute vec4 section;varying vec4 tunnelPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      tunnelPos=section+vec4(position*vec3(1.,1.,-1.)*dims,0.);`,
      );
    shader.fragmentShader =
      'varying vec4 tunnelPos;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float height=tunnelPos.y;
      float station=mod(tunnelPos.z+2.,8.)-4.;
      float across=abs(tunnelPos.x)-4.;
      float longitudinal=max(abs(station)-1.48,0.);
      float offsetUp=6.56-height;
      float pool=1./(1.+.39*longitudinal*longitudinal+.18*across*across+.096*offsetUp*offsetUp);
      float strip=exp(-abs(height-1.55)*3.2)*smoothstep(6.7,7.9,abs(tunnelPos.x));
      vec3 ambient=vec3(.084,.103,.155)+vec3(.77,.54,.32)*pool;
      vec3 bounce=diffuseColor.rgb*ambient*(.37+.63*smoothstep(.15,1.3,height));
      bounce+=vec3(.078,.024,.004)*strip*smoothstep(7.84,8.08,abs(tunnelPos.x));
      vec3 spec=reflectedLight.directSpecular;
      outgoingLight=mix(outgoingLight,bounce+spec/(1.+8.*spec),tunnelPos.w);
      #include <opaque_fragment>`,
      );
  };
  return panel;
}

export function world(scene: T.Scene, field: T.Texture, sun: T.Vector3, phone = false) {
  const street = new T.Group();
  scene.add(street);
  const reflected = phone ? reflectedStreet(scene) : undefined;
  let bough = 0;
  let seed = 1979;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const cube = new T.BoxGeometry(),
    rock = outcrop();
  const trunk = new T.CylinderGeometry(0.393, 0.52, 1, 8, 1, true);
  const pane = new T.BoxGeometry();
  const { glass, outside } = glazing();
  const bark = new T.MeshLambertMaterial();
  bark.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float phase = vBark.x * 176. + 2. * sin(vBark.x * 68. + vBark.y * 13.);
      float groove = sin(phase) * sin(phase * 3. + vBark.y * 8.);
      diffuseColor.rgb *= (.78 + .11 * vBark.y) * (1. + .66 * groove * (1.-smoothstep(.2,3.,fwidth(phase))));
    `,
    );
    shader.vertexShader =
      'varying vec2 vBark;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBark=uv;');
    shader.fragmentShader = 'varying vec2 vBark;\n' + shader.fragmentShader;
  };
  const { leaves, leaf, stone, solid } = landscapeMaterials();
  const lining = tunnelLining(solid);
  const batches = new Map<
    string,
    { g: T.BufferGeometry; glow: boolean; items: number[]; sections: number[] }
  >();
  const dummy = new T.Object3D();
  function put(
    g: T.BufferGeometry,
    c: number,
    p: T.Vector3,
    w: number,
    h: number,
    d: number,
    glow = false,
    section?: number[],
  ) {
    const foliage = g === leaf || g === trunk || g === rock || g === tuft || g === spray;
    const cell = phone ? (foliage ? 72 : 98) : foliage ? 96 : 185;
    const id = [g.id, !!section, glow, Math.floor(p.x / cell), Math.floor(p.z / cell)].join();
    let batch = batches.get(id);
    if (!batch) batches.set(id, (batch = { g, glow, items: [], sections: [] }));
    dummy.position.copy(p);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    if (section) batch.sections.push(...section);
    batch.items.push(...dummy.matrix.elements, c);
    if (reflected) {
      if (g === leaf || g === spray) {
        if (++bough % 9 === 0) {
          dummy.scale.set(w * 1.14, h * 0.86, w);
          dummy.updateMatrix();
          reflected.put(dummy.matrix, 0x233d1d, true);
        }
      } else if (
        g === trunk
          ? w > 0.25
          : g !== tuft && g !== pane && (Math.abs(w * h * d) > 4 || Math.max(w * h, w * d, h * d) > 10)
      ) {
        reflected.put(dummy.matrix, c, g === rock);
      }
    }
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
    const covered = !glow && g === cube ? tunnel(p) : 0;
    put(
      g,
      c,
      new T.Vector3(v.x, v.y + y, -v.z),
      w,
      h,
      d,
      glow,
      covered > 0 ? [x, y, p.u, covered] : undefined,
    );
  }
  const { needles, straw, spray, tuft, fir, verge } = highland(dummy, put, trunk);
  const tree = growTrees(dummy, put, trunk, leaf);
  // Randomised bedding and broken scree stop at the shoulder. Avoid placing
  // vegetation or rock inside a junction shared with another route.
  function cut(p: Sample, k: number, i: number) {
    const ridge = 0.5 + 0.5 * Math.cos(p.s * 0.047 + k * 2.3);
    const rise = (k === 1 ? 5 : 2.4) + ridge * (k === 1 ? 9 : 3);
    const stoneAt = (side: number, y: number, w: number, h: number, d: number) => {
      const v = offset(p, rand() * 3.6 - 1.8, k * side);
      dummy.rotation.set(
        (rand() - 0.5) * 0.33,
        -p.a + (rand() - 0.5) * 0.87,
        k * (0.18 + rand() * 0.18),
        'YXZ',
      );
      put(
        rock,
        [0x76736b, 0x99938c, 0x53504b, 0x6a6865, 0x858281][Math.floor(rand() * 5)],
        new T.Vector3(v.x, p.y + y, -v.z),
        w,
        h,
        d,
      );
    };
    stoneAt(21 + rand() * 2, -3, 7, 5 + rise, 6.8);
    stoneAt(14.3 + rand() * 1.2, -0.9, 3.25, 1.5 + rand() * rise * 0.63, 2.75 + rand() * 1.18);
    if (ridge > 0.34 && k > 0) stoneAt(12.8 + rand(), 1, 2.31, 2 + ridge * 2.7, 1.71);
    else if (i % 2 === 0) tree(p, k * (10 + rand() * 1.7));
    for (let j = 0; j < 5; j++) {
      const w = 0.37 + rand() ** 2 * 1.32;
      stoneAt(9.7 + w + rand() * 1.45, w * 0.18, w, w * (0.59 + rand() * 0.94), w * 0.85);
    }
    for (let n = 0; n < 13; n++) {
      const yaw = p.a + rand() * 6.28;
      const scale = 0.61 + rand() ** 2 * (k === 1 ? 1.8 : 3.5);
      const d = offset(p, n * 0.31 - 1.94, k * (8.9 + rand() * 3.1));
      const tone = [0x81904b, 0x425936, 0x979257, 0x495622][n % 4];
      dummy.rotation.set(-rand(), yaw, rand() - 0.5, 'YXZ');
      put(leaf, tone, new T.Vector3(d.x, p.y + 0.12 + scale * 0.32, -d.z), scale * 1.26, scale, scale * 0.68);
    }
    verge(p, k);
    if (i % 2 === 1 && rand() < 0.77) {
      const x = k * (10.78 + rand() * 1.56);
      if (Math.cos(p.s * 0.036 + k) + Math.sin(i * 1.69) > 0.2) fir(p, x);
      else tree(p, x, true);
    }
    if (i % 4 === 1) fir(p, k * (16 + rand() * 3.2));
  }
  const hills = new T.Group();
  const ridgelines: T.Mesh[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const verts: number[] = [],
      colors: number[] = [],
      idx: number[] = [];
    const count = phone ? 768 : 1536;
    for (let i = 0; i <= count; i++) {
      const phi = (2 * Math.PI * i) / count;
      // A periodic height field keeps the horizon closed. Offset each
      // catchment as it descends, so the ridges fork instead of repeating.
      const hash = (n: number) => {
        let v = Math.imul(n + 211 * layer + 703, 0x45d9f3b);
        v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
        return (v >>> 0) / 2147483648 - 1;
      };
      const noise = (u: number, cells: number) => {
        const a = u * cells;
        const left = Math.floor(a);
        const f = a - left;
        const x = (left + cells) % cells;
        const y = (x + 1) % cells;
        const weight = f * (0.46 + 0.54 * f * (3 - 2 * f));
        return hash(x + cells) * (1 - weight) + hash(y + cells) * weight;
      };
      const u = i / count;
      const arc = u + 0.013 * noise(u, 13) + 0.002 * noise(u, 37);
      const ridge =
        49 +
        layer * 68 +
        (24 + layer * 17) * noise(arc, 11) +
        (11 + layer * 7) * noise(arc, 6) +
        24 * noise(arc, 29) +
        14 * noise(u, 63) +
        7 * noise(u, 151) +
        4.8 * noise(u, 337) +
        1.85 * noise(u, 713);
      for (let j = 0; j <= 10; j++) {
        const t = j / 10;
        const a = phi + 0.019 * (1 - t) * Math.sin(7 * phi + layer);
        const valley = arc + (1 - t) * (0.013 * noise(u, 21) + 0.0065 * noise(u, 46));
        const fold =
          1.05 * noise(valley, 41) +
          0.55 * noise(valley + 0.003 * t, 87) +
          0.29 * noise(valley - 0.004 * t, 179) +
          0.16 * noise(u + 0.011 * t, 337);
        const r = 529 + layer * 143 + (201 - 23 * layer) * t + fold * (32 + 5 * layer);
        const y = -21 + t * (ridge + fold * 9) + 3.2 * noise(valley + 0.013 * t, 193);
        verts.push(r * Math.cos(a), y, r * Math.sin(a));
        const color = new T.Color([0x435949, 0x51616c, 0x807c78][layer]);
        if (t > 0.63 + 0.09 * fold) color.lerp(new T.Color(0xb3aea0), layer === 2 ? 0.74 : 0.26);
        color.multiplyScalar(0.71 + 0.24 * fold + 0.19 * t);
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
      shader.uniforms.mist = { value: 0.048 + 0.066 * layer };
      shader.uniforms.field = { value: field };
      shader.uniforms.glint = { value: sun };
      shader.vertexShader =
        'varying vec3 slope;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n slope=position;');
      shader.fragmentShader =
        'varying vec3 slope;uniform sampler2D field;uniform float mist; uniform vec3 glint;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', ridges);
    };
    const main = new T.Mesh(geo, m);
    hills.add(main);
    if (reflected) {
      // The same ridge line, sampled at the angular resolution of a reflection.
      const indices: number[] = [];
      for (let i = 4; i <= count; i += 4)
        for (const j of [5, 10]) {
          const v = i * 11 + j;
          indices.push(v - 49, v - 5, v, v - 49, v, v - 44);
        }
      const silhouette = new T.BufferGeometry();
      for (const key of ['position', 'normal', 'color']) silhouette.setAttribute(key, geo.getAttribute(key));
      silhouette.setIndex(indices);
      const strip = new T.Mesh(silhouette, m);
      reflected.root.add(strip);
      strip.position.copy(hills.position);
      ridgelines.push(strip);
    }
  }
  street.add(hills);
  coastline(street, field);
  // The western breakwater is visible from the promenade and the old town.
  const pier = at(city.roads.AB, 0);
  const roof = roofForm(),
    distantLeaf = leaf.clone();
  const house = harbour(block, roof, pane, distantLeaf);
  for (let i = -26; i < 21; i++) {
    const base = offset(pier, i * 20, -297 + Math.sin(i * 0.24) * 28) as Sample;
    const h = 13 + rand() * 31 + (i % 7 === 0 ? 27 : 0);
    block(base, 0, -5, 34, 5, 24, 0x56514a);
    if ((i >= -16 && i <= 15) || i === 9 || Math.abs(i) % 10 <= 6 || i % 4 === 0) {
      house(base, i);
      // Keep the seed of the rest of the city independent of these frontages.
      for (let j = 0; j < h - 5; j += 3.4) for (let k = 0; k < 5; k++) rand();
      continue;
    }
    const c = [0x9c8376, 0x9f9487, 0x796d65, 0xb4a493][Math.abs(i) % 4];
    block(base, 0, h / 2 - 4, 20, h, 17, c);
    block(base, 0, h - 4, 21, 0.84, 18, 0x514a47);
    // Setbacks, roof plant, terrace parapets and a darker quay wall
    // break up the repeating apartment silhouettes across the bay.
    const variant = Math.abs(i) % 5;
    const inset = offset(base, 3 * Math.sin(i * 1.93), variant - 2) as Sample;
    block(inset, 0, h - 2.5, 8 + variant, 3, 6 + variant, 0x504e51);
    block(base, 14, -3.09, 6, 1.86, 20.25, 0x544d46);
    block(base, 16.8, -2.13, 0.52, 0.31, 20.3, 0xb7a899);
    for (const k of [-1, 1]) {
      block(base, k * 9.68, h - 3.36, 0.32, 0.94, 16.9, 0x897a68);
      block(offset(base, k * 7) as Sample, 16.89, -3.04, 0.55, 2.4, 0.51, 0x35312d);
    }
    if (variant === 2 || variant === 4) {
      block(inset, 0, h - 0.27, 8.5 + variant, 1.89, 7 + variant, 0x424f5a, 0, false, 0, pane);
      block(inset, 0, h + 0.76, 10 + variant, 0.33, 9 + variant, 0xbfae91);
    }
    if (variant === 3) {
      block(inset, -1, h + 2, 0.28, 8, 0.28, 0x454143);
      block(inset, -1, h + 6.1, 0.44, 0.45, 0.44, 0xff3622, 0, true);
    }
    if (variant % 2 === 0) {
      for (const k of [-1, 1])
        block(offset(base, k * 5.7) as Sample, 11.31, h / 2 - 3, 0.95, h - 1, 1.22, 0xc0ad96);
    } else
      for (let j = 2; j < h - 6; j += 6.8) {
        block(base, 11.38, j, 2.8, 0.24, 16.65, 0x9d8b72);
        block(base, 12.62, j + 0.68, 0.21, 1.12, 16.14, 0x344653, 0, false, 0, pane);
      }
    for (let j = 0; j < h - 5; j += 3.4) {
      block(base, 10.1, j, 1, 1.93, 16.5, 0x39454f, 0, false, 0, pane);
      block(base, 10.6, j - 1.21, 1.7, 0.29, 17, 0xb8a88d);
      for (let k = -2; k <= 2; k++) {
        const bay = offset(base, k * 3.17) as Sample;
        block(bay, 10.64, j, 0.23, 2.2, 0.31, c);
        if (rand() < 0.17)
          block(offset(bay, 1.28) as Sample, 10.61, j, 0.15, 1.6, 1.9, 0xc78c54, 0, false, 0, pane);
      }
    }
  }
  // A marina at water level on the far side of the inlet. Hull
  // cross-sections taper towards the bow and keel, shared by every berth.
  const hull = new T.BoxGeometry(1, 1, 1, 1, 1, 9);
  const pos = hull.getAttribute('position');
  for (let j = 0; j < pos.count; j++) {
    const z = pos.getZ(j),
      y = pos.getY(j);
    const taper = 1 - 0.86 * Math.pow(z + 0.5, 3.8) - 0.13 * Math.pow(0.5 - z, 3);
    pos.setXYZ(j, pos.getX(j) * taper * (0.83 + 0.34 * y), y + 0.51 * z * z, z);
  }
  hull.computeVertexNormals();
  for (let j = 0; j < 8; j++) {
    const quay = offset(pier, j * 42 - 114, -184 + Math.sin(j * 0.72) * 21) as Sample;
    block(quay, 0, -4.75, 2.2, 0.7, 36, 0x635444);
    for (const k of [-1, 1]) {
      const slip = offset(quay, k * 8, k * 6.9) as Sample;
      const boat = { ...slip, a: quay.a + 0.27 * Math.sin(j + k * 0.87) };
      const length = 11.4 + 1.9 * Math.sin(j * 1.2 + k);
      const mast = length * (1.12 + 0.2 * Math.cos(j - k));
      block(boat, 0, -4.69, 3.24, 1.19, length, (j + k) % 3 ? 0xece7da : 0x254558, 0, false, 0, hull);
      block(boat, 0, -3.92, 2.11, 0.65, 4.14, 0xe5e2d7);
      block(boat, 0, -3.73, 2.18, 0.25, 3.22, 0x1e3944);
      block(boat, 0, -3.68 + mast * 0.5, 0.135, mast, 0.135, 0xc6beb1);
      block(boat, 0, -3.68 + mast * 0.64, 2.88, 0.085, 0.12, 0xc6beb1);
      block(offset(boat, -2.14) as Sample, 0, -2.69, 0.32, 0.36, 4.56, j % 3 ? 0x2a3943 : 0x884735);
      for (const d of [-1, 1])
        block(
          offset(boat, d * length * 0.216) as Sample,
          0,
          -4.1 + mast * 0.48,
          0.067,
          mast * 1.05,
          0.067,
          0x645e55,
          0,
          false,
          d * 0.36,
        );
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
    let quayStarted = false;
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
        for (const k of [-1, 1]) {
          block(p, 4 * k, 6.71, 0.78, 0.21, 4.12, 0x363438, 0, false, grade);
          if (i % 2 === 0) {
            block(p, 4 * k, 6.58, 0.56, 0.09, 3.16, 0xffe8c7, 0, true, grade);
            if (k === 1) block(p, 0, 6.63, 15.8, 0.32, 0.21, 0x46444a);
          }
        }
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
        if (wild && !covered) {
          // A folded steel rail on posts, with a shadow gap at the base.
          block(p, x, 0.07, 0.27, 0.15, 4.24, 0x645f52, 0, false, grade);
          block(p, x + k * 0.092, 0.38, 0.14, 0.76, 0.17, 0x403f39);
          block(p, x, 0.56, 0.11, 0.286, 4.25, 0x44464a, 0, false, grade);
          for (const j of [-1, 1])
            block(
              p,
              x - k * 0.065,
              0.56 + 0.108 * j,
              0.102,
              0.069,
              4.27,
              0x757570,
              k * j * 0.26,
              false,
              grade,
            );
          if (i % 3 === 0) {
            block(p, x, 0.804, 0.105, 0.174, 0.179, 0x303335);
            for (const sign of [-1, 1])
              block(
                offset(p, sign * 0.096) as Sample,
                x,
                0.812,
                0.082,
                0.073,
                0.02,
                sign > 0 ? 0xffcc79 : 0xfff0cc,
                0,
                true,
              );
          }
        } else {
          block(p, x, 0.21, 0.32, 0.43, 4.22, 0x8f8984, 0, false, grade);
          block(p, x, 0.56, 0.16, 0.37, 0.19, steel);
          block(p, x, 0.49, 0.26, 0.063, 4.24, 0xbda789, 0, false, grade);
          if (i % 2 === 0) block(p, x - k * 0.16, 0.31, 0.08, 0.14, 0.34, 0xffc881, 0, true);
          block(p, x, 0.72, 0.39, 0.089, 4.26, steel, 0, false, grade);
          block(p, x, 0.78, 0.12, 0.069, 0.21, i % 3 ? 0xf9ebc3 : gold, 0, true);
        }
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
          if (i % 2 === 0) block(p, x, 3.83, 0.28, 5.95, 0.23, 0x453c3c);
          block(p, x + k * 0.6, 3.1, 1.04, 8, 4.45, 0x73675d, 0, false, grade);
          block(p, x, 1.3, 0.18, 0.34, 4.15, 0x323439, 0, false, grade);
          block(p, x, 4.7, 0.16, 0.21, 4.18, 0x423e3a, 0, false, grade);
          block(p, x, 1.55, 0.15, 0.09, 4.15, 0xff9734, 0, true, grade);
          // Cable runs, vents, cast joints and recessed emergency doors.
          for (const j of [0, 1])
            block(p, x - k * 0.083, 4.27 + 0.14 * j, 0.087, 0.07, 4.23, 0x353436, 0, false, grade);
          if (i % 6 === 0) {
            block(p, x - k * 0.084, 3.55, 0.09, 0.46, 1.76, 0x323234);
            for (let j = 0; j < 5; j++) block(p, x - k * 0.155, 3.39 + 0.08 * j, 0.08, 0.019, 1.61, 0x766f64);
          }
          if (i % 23 === 4) {
            block(p, x - k * 0.15, 1.98, 0.14, 2.77, 1.97, 0x34383b);
            block(p, x - k * 0.24, 1.94, 0.075, 2.52, 1.61, 0x37534f);
            block(p, x - k * 0.25, 3.57, 0.14, 0.29, 1.35, 0x98f6c6, 0, true);
            block(p, x - k * 0.29, 1.79, 0.084, 0.093, 1.16, 0xcac0a8);
          }
          continue;
        }
        if (Math.abs(curve) > 0.093 && Math.sign(curve) === -k && i % 3 === 0) {
          // Galvanised stem, rolled rim and a two-sided reflective plate.
          block(p, x, 0.853, 0.098, 1.4, 0.085, 0x787777);
          block(p, x, 1.54, 1.258, 1.238, 0.066, 0x969187);
          block(p, x, 1.54, 1.193, 1.173, 0.106, 0x121c25);
          for (const j of [-1, 1]) block(p, x - j * 0.498, 1.54, 0.034, 0.047, 0.118, 0xd4c59e);
          for (const side of [-1, 1])
            for (const sign of [-1, 1]) {
              const u = offset(p, side * 0.069) as Sample;
              block(u, x, 1.54 + sign * 0.204, 0.681, 0.169, 0.034, gold, k * sign * 0.73, true);
            }
        }
        if (!wild && i % 8 === 0 && clear(11)) {
          block(p, x + 0.38 * k, 0.68, 0.258, 1.36, 0.26, steel);
          block(p, x + 0.38 * k, 1.211, 0.269, 0.079, 0.268, 0x847e76);
          block(p, x + 0.38 * k, 4, 0.14, 8, 0.14, steel);
          block(p, x + 0.008 * k, 7.56, 0.082, 1.11, 0.1, steel, k * 0.76);
          block(p, x - k * 1.16, 7.97, 3.22, 0.13, 0.2, steel);
          block(p, x - k * 2.29, 7.912, 1.26, 0.162, 0.4, 0x474747);
          block(p, x - k * 2.3, 7.814, 0.998, 0.046, 0.287, 0xffe7ba, 0, true);
        }
        if (k === 1 || wild || (id === 'GA' && k === -1)) {
          if (!clear(14) || !clear(23)) continue;
          if (wild) cut(p, k, i);
          if (!wild && (i % 4 === 1 || (urban && i % 8 === 3))) tree(p, (10.27 + rand() * 2) * k);
          if (urban) {
            block(p, k * 9.68, 0.26, 1.44, 0.47, 4.25, 0x716251, 0, false, grade);
            for (let j = 0; j < 5; j++) {
              const bush = offset(p, j * 0.85 - 1.7, k * (9.53 + rand() * 0.4)) as Sample;
              bush.a += rand() * Math.PI;
              block(bush, 0, 0.61, 2.54, 0.91 + rand() * 0.73, 1, 0x849443, 0.17, false, 0.19, leaf);
            }
          }

          if (urban) {
            block(p, 9 * k, 0.085, 1.12, 0.16, 4.14, 0xc4b09a, 0, false, grade);
            if (i % 7 === 3) {
              for (const d of [-0.55, 0.55])
                block(offset(p, d) as Sample, k * 10.7, 0.33, 0.55, 0.64, 0.11, steel);
              for (let j = 0; j < 4; j++) block(p, k * (10.38 + j * 0.16), 0.63, 0.136, 0.08, 1.81, 0x955834);
              block(p, k * 10.98, 0.97, 0.11, 0.43, 1.87, 0x754733, -k * 0.16);
            }
            if (i % 7 === 0) kiosk(block, pane, p, k, i);
          }
          if (id === 'BC') pierWalk(block, leaf, p, i, grade);
          block(p, 16 * k, -0.75, 16, 1.41, 4.7, wild ? 0x534e32 : 0x957e6b, 0, false, grade);
          // The west quay meets the open channel at G. Carry the promenade
          // down to the water and wrap the coping around the exposed end.
          if (id === 'GA' && k < 0) {
            block(p, -16, -p.y / 2 - 1, 15.86, p.y + 1.5, 4.43, 0x625d54, 0, false, grade);
            if (!quayStarted) {
              quayStarted = true;
              const end = offset(p, -2.35) as Sample;
              block(end, -16, -0.19, 16.2, 0.33, 0.63, 0xb19e83);
              block(end, -16, -p.y + 0.33, 16.2, 1.2, 0.62, 0x3e3931);
              for (let post = 0; post < 8; post++) {
                const d = -8.78 - post * 2.05;
                block(end, d, -p.y / 2, 0.42, p.y + 0.11, 0.58, 0x837766);
                block(end, d, 0.51, 0.08, 1.14, 0.11, steel);
              }
              for (const y of [0.38, 0.71, 1.05]) block(end, -16, y, 14.7, 0.07, 0.09, steel);
            }
          }
          if (urban && i % 6 === 0 && clear(33)) {
            const floors = 3 + Math.floor(rand() ** 2 * 6),
              h = floors * 3.23 + 3.4;
            const render = [0xcdb795, 0x9b6850, 0xdecbaa, 0x968982, 0x728585][Math.floor(rand() * 5)];
            const awning = [0x763c2b, 0x3e5548, 0xbd894a][Math.floor(rand() * 3)];
            const line = 20 + rand() * 2.4;
            // On the channel side the block extends past the pavement.
            // Carry the exposed flanks down to the tide line and give the
            // end shops a terrace, with salt marks and recessed moorings.
            if (id === 'GA' && k < 0) {
              const foot = -(line + 8.44);
              block(p, foot, -p.y * 0.5 - 1, 21.1, p.y + 1.79, 24.7, 0x645d50);
              block(p, foot, -0.165, 21.6, 0.33, 24.91, 0xafa08a);
              block(p, foot, -p.y + 0.12, 21.31, 1.53, 24.78, 0x343b35);
              for (const sign of [-1, 1]) {
                const front = offset(p, sign * 12.43) as Sample;
                const fence = offset(p, sign * 12.11) as Sample;
                block(front, foot, -0.39, 21.34, 0.16, 0.29, 0x6a5541);
                block(front, foot, -p.y + 1.48, 21.15, 0.22, 0.38, 0x7d7866);
                for (let j = -5; j <= 5; j++) {
                  const x = foot + j * 1.94;
                  block(fence, x, 0.49, 0.075, 1.05, 0.092, 0x2a343a);
                  if (j % 2 === 0) {
                    block(front, x, -p.y * 0.5 - 0.17, 0.48, p.y - 0.33, 0.62, 0x756451);
                    block(front, x, -p.y + 0.27, 0.55, 1.64, 0.72, 0x414137);
                  }
                  if (j === 3 || j === -3) {
                    block(front, x, -p.y * 0.55, 1.17, 0.82, 0.22, 0x272728);
                    for (let bar = -2; bar < 3; bar++)
                      block(front, x + bar * 0.22, -p.y * 0.55, 0.061, 0.85, 0.32, steel);
                  }
                }
                for (const y of [0.34, 0.68, 1.02]) block(fence, foot, y, 19.5, 0.067, 0.078, steel);
                const deck = offset(p, sign * 11.41) as Sample;
                for (const d of [-5.81, 0, 5.81]) {
                  block(deck, foot + d, 0.21, 2.4, 0.51, 0.89, 0x76513b);
                  for (let j = -1; j < 2; j++)
                    block(
                      deck,
                      foot + d + j * 0.71,
                      0.69,
                      1.64,
                      0.97,
                      0.8,
                      0x687533,
                      j * 0.31,
                      false,
                      0,
                      leaf,
                    );
                }
              }
            }
            block(p, k * (line + 8), h / 2 - 3, 16, h + 6, 20, render);
            block(p, k * (line + 8), h + 0.18, 16.93, 0.42, 20.7, 0x6f635a);
            if (i % 24 === 0 || id === 'FG') {
              block(
                p,
                k * (line + 8),
                h + 2.18,
                17.42,
                3.98,
                21.05,
                i % 18 ? 0x924e39 : 0x68423a,
                0,
                false,
                0,
                roof,
              );
              block(p, k * (line + 8), h + 4.12, 0.51, 0.38, 16.3, 0x71412e);
              for (const dz of [-6.4, 0, 6.4]) {
                const attic = offset(p, dz) as Sample;
                block(attic, k * (line + 3), h + 1.39, 4, 2.1, 2.41, render);
                block(attic, k * (line + 0.95), h + 1.37, 0.27, 1.52, 1.71, 0x324350, 0, false, 0, pane);
                block(attic, k * (line + 2.76), h + 2.56, 4.27, 0.28, 2.94, 0x4d4641);
              }
            } else block(p, k * (line + 8), h + 1, 10, 2.4, 12, 0x877267);
            for (const d of [-6, 3.3])
              block(offset(p, d) as Sample, k * (line + 6), h + 1.1, 1, 3.7, 1.3, 0x74554a);
            for (const sign of [-1, 1]) {
              const side = offset(p, sign * 10.14) as Sample;
              if (id === 'GA') {
                block(side, k * (line + 8), 1.49, 14.29, 2.46, 0.24, 0x435563, 0, false, 0, pane);
                block(side, k * (line + 8), 2.91, 15.76, 0.24, 1.04, 0xb2997a);
                block(side, k * (line + 8), 0.14, 15.76, 0.32, 0.79, 0x605646);
                const fascia = offset(side, sign * 0.91) as Sample;
                block(fascia, k * (line + 8), 2.95, 15.1, 0.145, 1.66, awning, 0, false, -sign * 0.12);
                block(offset(side, sign * 1.72) as Sample, k * (line + 8), 2.78, 15.1, 0.26, 0.09, awning);
                for (let j = -2; j < 3; j++) {
                  const x = k * (line + 8 + j * 2.76);
                  block(side, x, 1.46, 0.082, 2.5, 0.45, steel);
                  block(side, x, 2.31, 2.42, 0.09, 0.43, steel);
                }
              }
              for (let f = 1; f <= floors; f++) {
                const y = 1.57 + f * 3.23;
                block(side, k * (line + 8), y, 13.8, 1.87, 0.27, 0x324250, 0, false, 0, pane);
                block(side, k * (line + 8), y - 1, 14.3, 0.14, 0.59, 0xbda68c);
                if (id === 'GA') {
                  const frame = offset(side, sign * 0.17) as Sample;
                  block(frame, k * (line + 8), y + 0.49, 14.06, 0.067, 0.098, 0x433e38);
                  for (let j = -2; j <= 2; j++) {
                    const x = k * (line + 8 + j * 2.76);
                    block(frame, x, y, 0.073, 1.94, 0.09, 0x493f3b);
                    if ((j + f + i) % 3 !== 0) continue;
                    const sill = offset(side, sign * 0.49) as Sample;
                    const rail = offset(side, sign * 0.97) as Sample;
                    block(sill, x, y - 0.98, 2.93, 0.19, 1.14, 0xb7a58a);
                    block(rail, x, y - 0.19, 2.75, 0.074, 0.078, steel);
                    block(rail, x, y - 0.61, 2.75, 0.064, 0.061, steel);
                    for (const d of [-1.25, 0, 1.25]) block(rail, x + d, y - 0.58, 0.052, 0.83, 0.08, steel);
                  }
                }
              }
              for (let j = 0; j <= 5; j++)
                block(side, k * (line + 1.1 + 2.76 * j), h / 2, 0.74, h, 0.54, render);
            }
            const long = rand() < 0.49;
            const arcade = i % 18 === 0;
            const trimColor = arcade ? 0xb09e87 : 0x685543;
            // A projecting band above the shopfront carries short canopies.
            block(p, k * (line - 0.45), 3.13, 1.14, 0.25, 20.33, trimColor);
            block(p, k * (line - 0.31), 0.15, 0.93, 0.31, 20.2, trimColor);
            for (let j = -2; j <= 2; j++) {
              const bay = offset(p, j * 3.94) as Sample;
              const trim = offset(bay, -1.88) as Sample;
              block(trim, (line - 0.21) * k, h / 2, 0.65, h, 0.62, render);
              block(
                bay,
                (line - 0.08) * k,
                1.49,
                0.26,
                2.78,
                3.45,
                j % 2 === 0 ? 0x405464 : 0x84654e,
                0,
                false,
                0,
                pane,
              );
              block(trim, (line - 0.42) * k, 1.56, 0.85, 3.03, 0.5, trimColor);
              block(bay, (line - 0.27) * k, 2.23, 0.22, 0.093, 3.46, 0x8c7761);
              for (const side of [-1, 1]) {
                const frame = offset(bay, side * 1.57) as Sample;
                block(frame, (line - 0.31) * k, 1.47, 0.26, 2.76, 0.12, trimColor);
                if (arcade) block(frame, (line - 2.75) * k, 1.58, 0.46, 3.15, 0.35, render);
                if (j % 2 === 0)
                  block(
                    offset(bay, side * 0.14) as Sample,
                    k * (line - 0.43),
                    1.22,
                    0.08,
                    0.56,
                    0.057,
                    0xc39c70,
                  );
              }
              if (arcade) block(bay, (line - 1.6) * k, 3, 3.17, 0.25, 4.03, render);
              else if ((j + i / 6) % 3 !== 0) {
                block(bay, (line - 0.91) * k, 2.77, 2.01, 0.16, 3.47, awning, k * 0.15);
                block(bay, (line - 1.87) * k, 2.57, 0.11, 0.28, 3.47, awning);
              } else {
                block(bay, k * (line - 0.97), 2.53, 1.9, 0.12, 0.1, 0x343537);
                block(bay, k * (line - 1.52), 2.12, 0.65, 0.77, 0.18, awning);
                block(bay, k * (line - 1.52), 2.17, 0.5, 0.13, 0.2, 0xedca8a);
              }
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
                  tint < 0.1 ? 0xe6b472 : tint < 0.47 ? 0x4d5b5c : 0x354356,
                  0,
                  false,
                  0,
                  pane,
                );
                for (const side of [-1, 1])
                  block(offset(bay, 1.29 * side) as Sample, (line - 0.28) * k, y, 0.58, 2.38, 0.19, render);
                block(bay, (line - 0.21) * k, y + 0.6, 0.17, 0.085, 2.45, 0x937a63);
                block(bay, (line - 0.21) * k, y, 0.127, 2.24, 0.104, 0xa29682);
                block(bay, (line - 0.24) * k, y + 1.14, 0.61, 0.19, 2.81, render);
                block(bay, (line - 0.22) * k, y - 1.19, 0.57, 0.22, 2.73, 0x9a8470);
                if ((j + (f % 2)) % 2 === 0 || long) {
                  block(bay, (line - 0.91) * k, y - 1.28, 2, 0.21, 3.78, 0xc5b394);
                  block(bay, (line - 1.84) * k, y - 0.89, 0.11, 0.47, 3.7, arcade ? render : 0x57666b);
                  for (const d of [-1.78, 0, 1.78])
                    block(offset(bay, d) as Sample, (line - 1.84) * k, y - 0.44, 0.072, 0.5, 0.082, 0x363b3d);
                  block(bay, (line - 1.86) * k, y - 0.17, 0.13, 0.086, 3.81, 0xbcb4a1);
                  if (rand() < 0.42) {
                    block(bay, (line - 1.93) * k, y - 0.47, 0.41, 0.42, 1.72, 0x8e4f35);
                    for (let n = -1; n <= 1; n++) {
                      const stem = offset(bay, n * 0.48) as Sample;
                      block(
                        stem,
                        (line - 2.04) * k,
                        y - 0.16,
                        0.86,
                        0.54,
                        0.79,
                        0x62743a,
                        f + j + n * 1.46,
                        false,
                        j,
                        leaf,
                      );
                      block(
                        stem,
                        (line - 2.14) * k,
                        y - 0.27,
                        0.34,
                        0.86,
                        0.73,
                        f % 2 ? 0x5e7334 : 0x737d38,
                        n * 0.26,
                        false,
                        0.37 * n,
                        leaf,
                      );
                    }
                  }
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
  for (const { g, items, glow, sections } of batches.values()) {
    const geometry = sections.length ? g.clone() : g;
    if (sections.length)
      geometry.setAttribute('section', new T.InstancedBufferAttribute(new Float32Array(sections), 4));
    const mesh = new T.InstancedMesh(
      geometry,
      sections.length
        ? lining
        : glow
          ? lit
          : g === spray
            ? needles
            : g === tuft
              ? straw
              : g === pane
                ? glass
                : g === leaf || g === distantLeaf
                  ? leaves
                  : g === rock
                    ? stone
                    : g === trunk
                      ? bark
                      : solid,
      items.length / 17,
    );
    const tint = new T.Color();
    for (let i = 0; i < mesh.count; i++) {
      mesh.setMatrixAt(i, dummy.matrix.fromArray(items, i * 17));
      mesh.setColorAt(i, tint.set(items[i * 17 + 16]));
    }
    items.length = 0;
    mesh.castShadow = mesh.receiveShadow = !glow;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    street.add(mesh);
    cells.push(mesh);
  }
  reflected?.finish();
  function move(x: number, y: number, z: number, range: number) {
    hills.position.set(x * 0.964 + 48, y * 0.25, -z * 0.964 + 18);
    reflected?.move(x, z);
    for (const m of ridgelines) m.position.copy(hills.position);
    for (const m of cells) {
      const b = m.boundingSphere!;
      const reach =
        m.geometry === tuft
          ? 88
          : m.geometry === spray || m.geometry === leaf || m.geometry === trunk
            ? 235
            : m.geometry === rock
              ? 300
              : range;
      const limit = phone
        ? Math.min(
            reach,
            m.geometry === tuft
              ? 58
              : m.geometry === leaf || m.geometry === spray
                ? 156
                : m.geometry === cube || m.geometry === pane
                  ? range
                  : 310,
          )
        : reach;
      m.visible = (x - b.center.x) ** 2 + (z + b.center.z) ** 2 < (limit + b.radius) ** 2;
    }
  }
  function reflections(active: boolean) {
    if (!reflected) return;
    reflected.root.visible = active;
    street.visible = !active;
  }
  return { move, outside, reflections };
}
