import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import mole from '../art/mole.glb?url';
import alps from '../art/alps.jpg';
import { W, X, Y, cell, paints, hues, air, lake, random, type Rig, type Mine } from './mine';
import { terrain } from './rock';

const daylight = 0xffecd4;
function buildSurface(scene: T.Scene, wear: T.Texture) {
  const steel = new T.MeshStandardMaterial({ color: 0x36404b, metalness: 0.73, roughness: 0.43 });
  const iron = new T.MeshStandardMaterial({ color: 0xab562f, metalness: 0.5, roughness: 0.63 });
  const glass = new T.MeshStandardMaterial({
    color: 0xbb8861,
    emissive: 0xff9b54,
    emissiveIntensity: 0.94,
    emissiveMap: wear,
    roughness: 0.28,
  });
  const roof = new T.MeshStandardMaterial({ color: 0x9ca5a3, metalness: 0.68, roughness: 0.48 });
  for (const mat of [steel, iron, roof]) {
    mat.map = wear;
    mat.bumpMap = wear;
    mat.bumpScale = 0.046;
    mat.color.multiplyScalar(2.42);
  }
  // Sunlit and unlit window panes share the same steel and grime textures.
  const unlit = new T.MeshStandardMaterial({
    color: 0x294059,
    metalness: 0.59,
    roughness: 0.27,
    envMapIntensity: 1.55,
  });
  const enamel = new T.MeshStandardMaterial({ color: 0xffae35, metalness: 0.12, map: wear, roughness: 0.5 });
  const group = new T.Group();
  const sets = new Map<T.Material, T.BufferGeometry[]>();
  function beam(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: T.Material,
    angle = 0,
  ) {
    const g = new T.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z);
    if (!sets.has(mat)) sets.set(mat, []);
    sets.get(mat)!.push(g);
  }
  for (let s = -1; s <= 1; s += 2) {
    beam(s * 0.545, 1.21, -0.54, 0.092, 2.52, 0.17, steel, s * 0.12);
    beam(s * 0.446, 1.21, -0.23, 0.045, 2.52, 0.06, iron);
    for (let i = 0; i < 5; i++) {
      beam(0, 0.27 + i * 0.47, -0.61, 1.11 - i * 0.052, 0.05, 0.05, steel);
      beam(0, 0.29 + i * 0.47, -0.615, 1.05 - i * 0.052, 0.043, 0.054, steel, s * 0.45);
    }
    beam(s * 0.61, 1.85, -0.46, 0.035, 1.04, 0.04, steel);
  }
  beam(0, 2.36, -0.46, 1.41, 0.11, 0.64, iron);
  beam(0, 2.67, -0.49, 1.13, 0.53, 0.6, steel);
  for (let i = 0; i < 7; i++)
    beam(-0.453 + i * 0.15, 2.67, -0.174, 0.115, 0.244, 0.04, i === 3 || i === 5 ? unlit : glass);
  beam(0, 2.96, -0.48, 1.32, 0.08, 0.72, roof);
  beam(-0.34, 3.21, -0.5, 0.04, 0.5, 0.04, steel);
  beam(-0.34, 3.48, -0.5, 0.062, 0.1, 0.062, glass);
  // Walkway, safety rail, signal box and suspended cage.
  for (const side of [-1, 1]) {
    beam(side * 0.394, 1.22, -0.32, 0.014, 2.14, 0.022, roof);
    beam(side * 0.15, 1.62, -0.43, 0.018, 1.48, 0.022, steel);
    beam(side * 0.21, 1.01, -0.32, 0.042, 0.46, 0.045, iron);
    beam(0, 1.01 + side * 0.22, -0.32, 0.445, 0.051, 0.041, roof);
    beam(0, 1, -0.38, 0.516, 0.024, 0.027, steel, side * 0.77);
    beam(side * 0.52, 2.401, -0.19, 0.088, 0.26, 0.09, roof);
    beam(side * 0.58, 0.64, -0.395, 0.12, 0.17, 0.12, enamel);
    beam(side * 1.62, 0.251, -0.21, 1.36, 0.017, 0.02, roof);
    beam(side * 1.62, 0.106, -0.21, 1.36, 0.031, 0.02, iron);
    for (let i = 0; i < 8; i++) beam(side * (1.015 + i * 0.18), 0.15, -0.21, 0.018, 0.29, 0.02, steel);
  }
  for (const z of [-0.134, -0.16]) beam(0, 2.467 + (-0.134 - z) * 3.4, z, 1.4, 0.017, 0.02, enamel);
  for (let i = 0; i < 8; i++) beam(-0.672 + i * 0.192, 2.48, -0.162, 0.018, 0.177, 0.019, steel);
  beam(0, 0.04, -0.24, 2.46, 0.115, 1.37, enamel);
  for (let i = 0; i < 13; i++) beam(-1.07 + i * 0.175, 0.052, 0.455, 0.072, 0.126, 0.034, steel, -0.48);
  for (let i = 0; i < 25; i++) beam(-0.565, 0.1 + i * 0.086, -0.14, 0.135, 0.014, 0.028, roof);
  for (const x of [-1.6, 1.58]) {
    const side = Math.sign(x);
    beam(x, 0.51, -1, 1.45, 0.95, 0.93, iron);
    beam(x, 0.67, -0.516, 1.124, 0.346, 0.069, steel);
    beam(x, 0.49, -0.438, 1.185, 0.043, 0.15, roof);
    beam(x, 0.844, -0.46, 1.14, 0.028, 0.159, steel);
    beam(x + 0.36 * side, 0.24, -0.488, 0.32, 0.425, 0.076, steel);
    beam(x + 0.36 * side, 0.25, -0.438, 0.267, 0.346, 0.05, unlit);
    beam(x + 0.36 * side, 0.354, -0.397, 0.189, 0.078, 0.018, glass);
    beam(x - 0.352 * side, 0.184, -0.417, 0.122, 0.144, 0.171, roof);
    for (let j = 0; j < 4; j++) beam(x - side * (0.07 + j * 0.043), 0.25, -0.446, 0.018, 0.312, 0.023, steel);
    for (const edge of [-1, 1]) {
      beam(x + edge * 0.681, 0.48, -0.446, 0.041, 0.957, 0.069, steel);
      beam(x + edge * 0.628, 0.48, -0.458, 0.026, 0.87, 0.045, roof);
    }
    for (let k = 0; k < 6; k++) beam(x - 0.611 + k * 0.246, 0.432, -0.447, 0.05, 0.075, 0.08, iron, 0.4);
    beam(x + side * 0.41, 1.234, -0.658, 0.129, 0.428, 0.12, roof);
    for (const dy of [1.13, 1.28, 1.437]) beam(x + side * 0.41, dy, -0.658, 0.164, 0.039, 0.159, steel);
    beam(x - side * 0.23, 1.16, -0.79, 0.681, 0.037, 0.103, steel);
    beam(x - side * 0.48, 1.181, -0.68, 0.125, 0.211, 0.12, iron);
    beam(x - side * 0.48, 1.27, -0.68, 0.17, 0.033, 0.16, glass);
    for (const h of [0.11, 0.32, 0.926]) beam(x, h, -0.5, 1.44, 0.022, 0.053, steel);
    beam(x, 0.058, -0.442, 1.384, 0.125, 0.09, unlit);
    beam(x, -0.025, -1, 1.52, 0.23, 1.66, steel);
    beam(x, 1.0, -0.4, 1.56, 0.04, 0.06, iron);
    for (let a = 0; a < 5; a++) beam(x + 0.25 * a - 0.488, 0.67, -0.44, 0.026, 0.29, 0.097, steel);
    beam(x, 0.67, -0.423, 1.01, 0.026, 0.08, steel);
    beam(x, 1, -1, 1.65, 0.07, 1.12, steel);
    for (let i = 0; i < 20; i++) beam(x - 0.7 + i * 0.072, 0.51, -0.526, 0.018, 0.92, 0.032, roof);
    for (let i = 0; i < 4; i++)
      beam(x + 0.25 * i - 0.37, 0.68, -0.447, 0.209, 0.24, 0.051, i === 2 ? unlit : glass);
    beam(x * 1.1, 1.51, -1, 0.094, 1.31, 0.1, steel);
    beam(x * 0.54, 1.14, -1, 0.064, 2.36, 0.097, steel, -Math.sign(x) * 0.68);
    beam(x * 1.1, 2.13, -1, 0.19, 0.09, 0.19, iron);
    beam(x * 1.1, 2.085, -1, 0.21, 0.03, 0.21, glass);
    beam(x, 1.24, -0.87, 0.21, 0.55, 0.18, steel);
    for (let j = 0; j < 5; j++) beam(x + 0.248, 1.05 + j * 0.05, -0.97, 0.31, 0.025, 0.26, steel);
    for (let j = 0; j < 6; j++) {
      const z = -0.43 - j * 0.18;
      beam(x, 1.08, z, 1.69, 0.048, 0.045, roof);
    }
    beam(x * 1.88, 0.8, -1, 0.056, 1.66, 0.074, steel);
    beam(x * 1.88, 1.54, -1, 0.32, 0.045, 0.086, steel);
    beam(x * 1.88, 1.63, -1, 0.066, 0.113, 0.066, iron);
    for (let j = 0; j < 8; j++) {
      const t = (j + 0.5) / 8;
      beam(
        x * (0.28 + 1.6 * t),
        2.96 - 1.38 * t - 0.24 * Math.sin(t * Math.PI),
        -1,
        0.38,
        0.015,
        0.022,
        steel,
        -Math.sign(x) * (0.52 + 0.223 * Math.cos(t * Math.PI)),
      );
    }
  }
  for (const [mat, geos] of sets) {
    group.add(new T.Mesh(mergeGeometries(geos), mat));
    geos.forEach((g) => g.dispose());
  }
  scene.add(group);
  return group;
}

export function rigPoint(p: Rig, m: Mine) {
  let x = X(p.pos),
    y = Y(p.pos);
  if (p.next >= 0) {
    const d = m.tiles[p.next];
    const k = d === air || d === lake ? p.progress : 0.22 * p.progress + Math.max(0, p.progress - 0.8) * 3.9;
    x += (X(p.next) - x) * k;
    y += (Y(p.next) - y) * k;
  }
  return { x, y };
}
export async function makeView(canvas: HTMLCanvasElement) {
  const r = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.16;
  const wear = new T.TextureLoader().load(
    new URL('../art/quarry_wall_02_diff_1k.webp', import.meta.url).href,
  );
  wear.wrapS = wear.wrapT = T.RepeatWrapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(22, 1, 0.03, 160);
  const [model, env] = await Promise.all([
    new GLTFLoader().loadAsync(mole),
    new T.TextureLoader().loadAsync(alps),
  ]);
  env.colorSpace = T.SRGBColorSpace;
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.62;
  const sky = env.clone();
  sky.mapping = T.UVMapping;
  sky.wrapS = T.RepeatWrapping;
  sky.needsUpdate = true;
  const back = new T.Mesh(
    new T.PlaneGeometry(200, 100),
    new T.MeshBasicMaterial({ map: sky, toneMapped: false }),
  );
  scene.add(back);
  const light = new T.DirectionalLight(daylight, 1.75);
  light.position.set(-4, 7, 3);
  const rim = new T.DirectionalLight(0xbde9ff, 2.1);
  rim.position.set(1, 1, -1);
  const lamp = new T.PointLight(0xffb950, 2.2, 3.6),
    shine = new T.PointLight(0x87ceff, 2, 4);
  scene.add(light, rim, lamp, shine, new T.HemisphereLight(0xc9dfff, 0xfcc494, 0.72));
  const mine = terrain(scene);
  const lift = buildSurface(scene, wear);
  const baseGroups: T.Group[] = [lift],
    assets: T.Group[] = [];
  const wheels: T.Object3D[] = [];
  const markers = new T.Group();
  scene.add(markers);
  const radial = document.createElement('canvas');
  radial.width = radial.height = 96;
  const paint = radial.getContext('2d')!;
  const halo = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [t, a] of [
    [0, 1],
    [0.13, 0.7],
    [0.37, 0.28],
    [0.75, 0.045],
    [1, 0],
  ])
    halo.addColorStop(t, 'rgba(255,255,255,' + a + ')');
  paint.fillStyle = halo;
  paint.fillRect(0, 0, 96, 96);
  const gradient = new T.CanvasTexture(radial);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: gradient,
      transparent: true,
      opacity: 0.91,
      color: 0x010409,
      depthWrite: false,
    }),
  );
  scene.add(shadow);
  const dust = new T.InstancedMesh(
    new T.PlaneGeometry(0.31, 0.31),
    new T.MeshBasicMaterial({
      map: gradient,
      transparent: true,
      color: 0xd9b080,
      opacity: 0.17,
      depthWrite: false,
    }),
    80,
  );
  const floater = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.018, 0),
    new T.MeshStandardMaterial({ color: 0xb8a080, roughness: 0.65 }),
    120,
  );
  const haze = new T.Sprite(
    new T.SpriteMaterial({
      map: gradient,
      blending: T.AdditiveBlending,
      color: 0xff9f40,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  haze.scale.set(0.73, 0.73, 1);
  scene.add(haze);
  const amber = new T.SpriteMaterial({
    map: gradient,
    color: 0xff9a42,
    blending: T.AdditiveBlending,
    opacity: 0.32,
    transparent: true,
    depthWrite: false,
  });
  for (const side of [-1, 1]) {
    const glow = new T.Sprite(amber);
    glow.position.set(side * 1.58, 0.68, -0.355);
    glow.scale.set(1.9, 0.86, 1);
    lift.add(glow);
    const bulb = new T.Sprite(amber);
    bulb.position.set(side * 1.74, 2.05, -0.86);
    bulb.scale.set(0.73, 0.65, 1);
    lift.add(bulb);
  }
  const o = new T.Object3D();
  const oreCarts = new T.InstancedMesh(
    new T.BoxGeometry(0.64, 0.39, 0.62),
    new T.MeshStandardMaterial({ color: 0x78838b, metalness: 0.84, roughness: 0.37 }),
    800,
  );
  const rollers = new T.InstancedMesh(
    new T.CylinderGeometry(0.104, 0.104, 0.18, 12).rotateX(Math.PI * 0.5),
    new T.MeshStandardMaterial({ map: wear, metalness: 0.48, roughness: 0.43 }),
    600,
  );
  const stones = new T.InstancedMesh(
    new T.DodecahedronGeometry(0.15),
    new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.33, roughness: 0.27 }),
    700,
  );
  const beams = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({
      map: wear,
      color: 0xb58762,
      roughness: 0.84,
      bumpMap: wear,
      bumpScale: 0.043,
    }),
    2000,
  );
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0xffbd4a, toneMapped: false }),
    100,
  );
  for (const inst of [oreCarts, rollers, stones, beams, sparks, dust, floater]) {
    inst.frustumCulled = false;
    markers.add(inst);
  }
  // Keep the abrasion parallel to the long axis of each beam.
  const timber = beams.material as T.MeshStandardMaterial;
  timber.color.set(0xdcac78);
  timber.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vec2 grain=mat2(1.,.04,-.061,1.)*uv;
      if(length(instanceMatrix[1].xyz)<length(instanceMatrix[0].xyz))grain=grain.yx;
      vMapUv=grain*vec2(.57,.1)+fract(instanceMatrix[3].xy*.64);
      vBumpMapUv=vMapUv;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float mark=texture2D(map,vMapUv*vec2(4.,.25)).g;
      float ridges=sin(dot(vMapUv,vec2(132.,3.))+6.*mark);
      diffuseColor.rgb*=.145+1.84*mark+.057*ridges;
      diffuseColor.rgb*=.87+.185*step(.22,mark);`,
    );
  };
  function add(
    inst: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    color?: string,
  ) {
    if (inst.count >= inst.instanceMatrix.count) return;
    o.position.set(x, y, z);
    o.rotation.set(0, 0, angle);
    o.scale.set(w, h, d);
    o.updateMatrix();
    inst.setMatrixAt(inst.count, o.matrix);
    if (color || inst === oreCarts || inst === beams)
      inst.setColorAt(inst.count, new T.Color(color ?? '#ffffff'));
    inst.count++;
  }
  function ensure(n: number) {
    while (assets.length < n) {
      const g = model.scene.clone(),
        index = assets.length;
      g.scale.setScalar(0.234);
      g.traverse((a) => {
        if (a instanceof T.Mesh) {
          const mat = a.material as T.MeshStandardMaterial;
          if (!mat.bumpMap) {
            mat.bumpMap = wear;
            mat.bumpScale = 0.012;
            mat.roughnessMap = wear;
            mat.roughness = 0.83;
          }
          if (mat.name === 'Ochre') {
            const shell = mat.clone();
            a.material = shell;
            shell.color.set(paints[index % paints.length]);
            shell.metalness = 0.47;
            shell.onBeforeCompile = (shader) => {
              shader.vertexShader =
                'varying vec3 vBody;\n' +
                shader.vertexShader.replace(
                  '#include <begin_vertex>',
                  '#include <begin_vertex>\n vBody=position;',
                );
              shader.fragmentShader =
                'varying vec3 vBody;\n' +
                shader.fragmentShader.replace(
                  '#include <color_fragment>',
                  `#include <color_fragment>
 float grime=texture2D(bumpMap,vBody.xy*.64+vBody.z*.14).r;
 float grit=texture2D(bumpMap,vBody.xy*3.1).b;
 float scar=1.-smoothstep(.235,.455,grit*.45+grime*.55);
 diffuseColor.rgb=mix(diffuseColor.rgb*(.54+.8*grime),vec3(.11,.091,.076),scar*.75);
 `,
                );
            };
          }
          if (mat.name === 'Glazing') {
            mat.envMapIntensity = 4;
            mat.roughness = 0.29;
            mat.bumpScale = 0.0003;
          }

          if (mat.name === 'Lamp' || mat.name === 'Tail') {
            mat.emissive.copy(mat.color);
            mat.emissiveIntensity = 4;
          }
        }
      });
      assets.push(g);
      wheels.push(g.getObjectByName('Cutter')!);
      scene.add(g);
      const bulb = new T.Sprite(
        new T.SpriteMaterial({
          map: gradient,
          color: 0xfff0cc,
          blending: T.AdditiveBlending,
          opacity: 0.74,
          transparent: true,
          depthWrite: false,
        }),
      );
      bulb.position.set(0.785, 0.83, 0.62);
      bulb.scale.set(1.22, 1.22, 1);
      g.add(bulb);
      if (index > 0) {
        const bg = lift.clone();
        baseGroups.push(bg);
        scene.add(bg);
      }
    }
  }
  let px = 0,
    py = 0,
    width = 0,
    height = 0,
    oldMenu = false,
    prev: Rig | undefined,
    scale = 1;
  const vec = new T.Vector3(),
    ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 0, 1), -0.14);
  function screen(x: number, y: number, z = 0.14) {
    vec.set(x, -y, z).project(camera);
    return [((1 + vec.x) * width) / 2, ((1 - vec.y) * height) / 2];
  }
  function pick(x: number, y: number) {
    ray.setFromCamera(new T.Vector2((2 * x) / width - 1, 1 - (2 * y) / height), camera);
    ray.ray.intersectPlane(plane, vec);
    return cell(Math.round(vec.x), Math.round(-vec.y));
  }
  function draw(m: Mine, id: number, time: number, dt: number, menu: boolean, zoom: number) {
    const p = m.rigs[id],
      pt = rigPoint(p, m);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      r.setPixelRatio(Math.min(window.devicePixelRatio, 1.8, Math.sqrt(2350000 / (w * h))));
      r.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const portrait = w / h < 0.85;
    const wide = menu ? (portrait ? 3.7 : 4.7) : Math.min(17, Math.max(6.6, (7.35 * w) / h)) * zoom;
    const high = (wide * h) / w,
      dist = high / (2 * Math.tan((camera.fov * Math.PI) / 360));
    scale = w / wide;
    const x = pt.x - (menu && !portrait ? wide * 0.183 : 0),
      y = menu ? pt.y + (portrait ? 0.95 : 0) : Math.max(pt.y, 1 + high * (portrait ? 0.15 : 0.19));
    const snap = !prev || oldMenu !== menu || Math.abs(px - x) + Math.abs(py - y) > 5;
    prev = p;
    oldMenu = menu;
    const smooth = snap ? 1 : 1 - Math.exp(-dt * 9);
    px += (x - px) * smooth;
    py += (y - py) * smooth;
    const yaw = menu ? 0.395 + 0.032 * Math.sin(time * 0.25) : 0.025;
    camera.position.set(px + dist * yaw, -py + dist * (menu ? 0.19 : 0.075), dist);
    camera.lookAt(px, -py, 0);
    camera.updateMatrixWorld();
    back.visible = py < high * 0.65 + 1;
    scene.background = new T.Color(0x07080b);
    back.position.set(px - 0.25, -2.36, -10);
    const factor = (dist + 10) / dist;
    sky.repeat.set(5 / factor, 5 / factor);
    sky.offset.set(0.437 - 0.5 * sky.repeat.x + px * 0.002, 0.542 - 0.5 * sky.repeat.y);
    ensure(m.rigs.length);
    for (const inst of [oreCarts, rollers, stones, beams, sparks, dust, floater]) inst.count = 0;
    for (let i = 0; i < assets.length; i++) {
      const q = m.rigs[i],
        g = assets[i],
        bg = baseGroups[i];
      bg.visible = !!q && py < high * 0.65 + 1.6 && !menu;
      if (q) bg.position.set(X(q.base), -1.47, 0);
      g.visible =
        !!q &&
        q.pos >= 0 &&
        (i === id || !menu) &&
        Math.abs(X(q.pos) - px) < wide * 0.7 + 2 &&
        Math.abs(Y(q.pos) - py) < high * 0.7 + 2;
      if (!g.visible) continue;
      const a = rigPoint(q, m),
        target = q.face === W ? -Math.PI / 2 : q.face === -W ? Math.PI / 2 : q.face === -1 ? Math.PI : 0;
      const diff = target - g.rotation.z;

      g.rotation.z += Math.atan2(Math.sin(diff), Math.cos(diff)) * (snap ? 1 : 1 - Math.exp(-dt * 22));
      const drilling = q.next >= 0 && m.tiles[q.next] !== air && m.tiles[q.next] !== lake;
      const f =
        snap || Math.abs(g.position.x - a.x) + Math.abs(g.position.y + a.y) > 2 ? 1 : 1 - Math.exp(-dt * 32);
      g.position.x += (a.x - g.position.x) * f;
      g.position.y += (-a.y - g.position.y - (menu ? 0.012 : q.face === 1 || q.face === -1 ? 0.187 : 0)) * f;
      g.position.z = 0.04 + (i === id ? 0.09 : 0);
      g.rotation.x = menu ? 0.085 : 0.12;
      g.rotation.y = menu ? -0.18 : -0.08;
      g.scale.setScalar(menu ? 0.391 : 0.24);
      if (q.face === -1) g.scale.y *= -1;
      wheels[i].rotation.x += (menu ? 2 : drilling ? 18 : q.next !== -1 ? 6 : 0.38) * dt;
      wheels[i].scale.set(1 + 0.045 * q.gear[0], 1 + 0.09 * q.gear[0], 1 + 0.09 * q.gear[0]);
      if (i === id) {
        const dx = Math.cos(g.rotation.z),
          dy = Math.sin(g.rotation.z);
        mine.draw(m, px, py, wide, high, dx, dy, time, g.position.x, -g.position.y);
        mineLamp(g, dx, dy);
        const mag = menu ? 1.64 : 1;
        shadow.scale.set(1.87 * mag, 0.47 * mag, 1);
        shadow.rotation.z = g.rotation.z;
        shadow.position.set(g.position.x + dy * 0.253 * mag, g.position.y - Math.abs(dx) * 0.253 * mag, 0.32);
        haze.position.set(g.position.x + 0.55 * mag * dx, g.position.y + 0.55 * mag * dy, 0.52);
        haze.material.opacity = drilling ? 0.54 + 0.19 * Math.sin(time * 49) : 0.17;
        const noise = random(9856);
        for (let k = 0; k < 52; k++) {
          const b = (noise() + time * (drilling ? 1.33 : 0.15)) % 1;
          const drift = noise() - 0.5;
          if (drilling) {
            const tx = g.position.x + dx * 0.53 - (dx * 0.57 - dy * drift * 1.3) * b;
            const ty = g.position.y + dy * 0.53 - (dy * 0.57 + dx * drift * 1.3) * b - b * b * 0.35;
            const s = 0.26 + b * 1.55;
            add(dust, tx, ty, 0.51, s, s, 1);
            add(floater, tx, ty, 0.59, 1.38 - b, 1 - b, 1, b * 11);
          } else if (menu) {
            add(floater, g.position.x + drift * 5, g.position.y + b * 3 - 1.5, 0.9, 0.09, 0.09, 0.09);
          }
        }
        if (drilling || m.tick - m.flash < 9) {
          const explosion = m.tick - m.flash < 9 && m.pulse >= 0;
          const sx = explosion ? X(m.pulse) : g.position.x + dx * 0.53,
            sy = explosion ? -Y(m.pulse) : g.position.y + dy * 0.53;
          const rand = random(6772);
          for (let k = 0; k < 52; k++) {
            const angle = rand() * 6.28,
              age = explosion ? (m.tick - m.flash) / 9 : (rand() + time * 3) % 1;
            const radius = age * (explosion ? 1.32 : 0.46) * rand();
            add(
              sparks,
              sx + Math.cos(angle) * radius,
              sy + Math.sin(angle) * radius - age * age * 0.19,
              0.39,
              0.08 * (1 - age) + 0.006,
              0.013,
              0.012,
              angle,
              rand() < 0.45 ? '#ff8b16' : '#ffffde',
            );
          }
        }
      }
      if (!menu)
        for (let k = 0; k < q.ore.length && k < q.trail.length; k++) {
          const j = q.trail[k],
            next = k ? q.trail[k - 1] : q.pos;
          if (m.tiles[j] !== air && m.tiles[j] !== lake) continue;
          const ratio = q.next === -1 ? 0 : m.tiles[q.next] === air ? q.progress : Math.pow(q.progress, 5);
          const xx = X(j) + (X(next) - X(j)) * ratio,
            yy = -Y(j) - (Y(next) - Y(j)) * ratio;
          add(oreCarts, xx, yy - 0.125, 0.04, 1, 0.83, 1);
          for (const s of [-1, 1]) {
            add(rollers, xx + s * 0.205, yy - 0.31, 0.26, 1, 1, 1, 0, '#55525a');
            add(rollers, xx + s * 0.205, yy - 0.31, 0.33, 0.62, 0.62, 0.48, 0, '#c4b8aa');
            add(rollers, xx + s * 0.205, yy - 0.31, 0.38, 0.28, 0.28, 0.18, 0, '#746858');
            add(oreCarts, xx + s * 0.219, yy - 0.118, 0.37, 0.075, 0.78, 0.062, 0, paints[i % 6]);
          }
          add(oreCarts, xx, yy + 0.023, 0.37, 1.12, 0.14, 0.12, 0, '#ffb35a');
          add(oreCarts, xx, yy - 0.265, 0.37, 1.02, 0.08, 0.08);
          const dest = k
            ? new T.Vector2(
                X(next) + (X(k > 1 ? q.trail[k - 2] : q.pos) - X(next)) * ratio,
                -Y(next) - (Y(k > 1 ? q.trail[k - 2] : q.pos) - Y(next)) * ratio,
              )
            : new T.Vector2(g.position.x, g.position.y);
          add(
            oreCarts,
            (xx + dest.x) * 0.5,
            (yy + dest.y) * 0.5,
            -0.2,
            Math.hypot(dest.x - xx, dest.y - yy) / 0.64,
            0.125,
            0.11,
            Math.atan2(dest.y - yy, dest.x - xx),
          );
          for (let a = 0; a < 3; a++)
            add(
              stones,
              xx + (a - 1) * 0.172,
              yy + 0.058 + 0.032 * (a % 2),
              0.12,
              0.91,
              0.92,
              1,
              a * 2,
              hues[q.ore[k]],
            );
        }
    }
    for (const j of Object.keys(m.braces).map(Number)) {
      if (Math.abs(X(j) - px) > wide || Math.abs(Y(j) - py) > high) continue;
      for (const s of [-1, 1]) {
        add(beams, X(j) + s * 0.405, -Y(j), -0.13, 0.084, 0.945, 0.145, s * 0.1);
        for (const dy of [-0.35, 0.24, 0.31])
          add(beams, X(j) + s * (0.405 - dy * 0.1), -Y(j) + dy, -0.13, 0.1, 0.041, 0.217, s * 0.1, '#928675');
        add(beams, X(j) + s * 0.292, -Y(j) + 0.275, -0.085, 0.054, 0.31, 0.076, s * 0.77, '#bab4b3');
      }
      add(beams, X(j), -Y(j) + 0.39, -0.12, 1.02, 0.087, 0.164);
      for (const side of [-1, 1]) {
        add(beams, X(j) + side * 0.37, -Y(j) + 0.39, -0.119, 0.053, 0.104, 0.179, 0, '#57595c');
        add(rollers, X(j) + side * 0.37, -Y(j) + 0.39, -0.019, 0.112, 0.112, 0.09, 0, '#b3b0a7');
      }
    }
    for (const inst of [oreCarts, rollers, stones, beams, sparks, dust, floater]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
    r.render(scene, camera);
    function mineLamp(g: T.Group, dx: number, dy: number) {
      lamp.position.set(g.position.x + dx * 0.63, g.position.y + dy * 0.63, 0.9);
      lamp.intensity = (menu ? 2.45 : 1.3) * (m.tick - m.flash < 8 ? 1.84 : 1);
      shine.position.set(g.position.x - 0.64, g.position.y + 0.83, 0.38);
    }
  }
  function dispose() {
    gradient.dispose();
    mine.dispose();
    scene.traverse((o) => {
      if (o instanceof T.Sprite) o.material.dispose();
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      }
    });
    wear.dispose();
    env.dispose();
    sky.dispose();
    r.dispose();
  }
  return { draw, screen, pick, dispose, scale: () => scale };
}
export type View = Awaited<ReturnType<typeof makeView>>;
