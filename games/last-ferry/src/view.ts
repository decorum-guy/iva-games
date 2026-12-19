import * as T from 'three';
import { angle, at, clamp, city, dist, tunnel, offset, type Sample } from './roads';
import { exhaustFrame } from './exhaust';
import { specs, car, wheel, type Race } from './race';
import { coupe } from './car';
import { world } from './world';
import { shutter } from './shutter';
import { surface } from './surface';

export function view(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.12, 1450);
  const test = import.meta.env.DEV ? new URLSearchParams(location.search) : new URLSearchParams();
  const art = !test.has('flat'),
    hard = test.has('rigid');
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.32;
  scene.background = new T.Color(0xffd49c);
  scene.fog = new T.FogExp2(art ? 0xc8bfb2 : 0xbad2df, 0.00269);
  const sun = new T.DirectionalLight(art ? 0xffe2ba : 0xffffff, art ? 4.22 : 1.75);
  const fill = new T.HemisphereLight(art ? 0xd3e5ff : 0xffffff, 0x776956, art ? 1.19 : 1.72);
  scene.add(sun, sun.target, fill);
  const bounce = new T.DirectionalLight(0xffdaca, 0.24);
  bounce.position.set(-3, 5, 6);
  scene.add(bounce);
  renderer.shadowMap.enabled = art;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = art;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { near: 1, far: 190, left: -40, right: 40, top: 40, bottom: -40 });
  sun.shadow.radius = 1.37;
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00021;
  // Two rows, with a short falloff to avoid popping when a fitting
  // leaves the active set. The fixture centres follow the road grade.
  const lamps = Array.from({ length: 4 }, () => {
    const lamp = new T.PointLight(0xffe6c6, 0, 13, 2);
    scene.add(lamp);
    return lamp;
  });
  const land = surface(scene),
    terrain = world(scene);
  land.light.value = +art;
  const env = new T.WebGLCubeRenderTarget(128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const lightOffset = land.sun.clone().multiplyScalar(108);
  const lightBasis = new T.Matrix4().lookAt(lightOffset, new T.Vector3(), new T.Vector3(0, 1, 0));
  const lightInverse = lightBasis.clone().invert();
  const probe = new T.CubeCamera(0.35, 1400, env);
  let face = 0;
  // Join successive rear contact patches in world space, including during a slide.
  const rubber = new T.MeshBasicMaterial({
    color: 0x16202a,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const stripe = new T.BufferGeometry();
  const marks = new T.BufferAttribute(new Float32Array(120 * 6 * 3), 3);
  stripe.setAttribute('position', marks);
  stripe.setDrawRange(0, 0);
  const tracks = new T.Mesh(stripe, rubber);
  tracks.frustumCulled = false;
  scene.add(tracks);
  const previous = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const contact = new T.Vector3();
  let lastPos = { x: 0, z: 0 },
    previousS = -10,
    trackIndex = 0;
  const drops = new Float32Array(3 * 160),
    birth = new Float32Array(160).fill(-10);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(drops, 3));

  const circle = document.createElement('canvas');
  circle.width = circle.height = 32;
  const ctx = circle.getContext('2d')!;
  const fade = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, '#fff0');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 32, 32);
  const softness = new T.CanvasTexture(circle);
  const spray = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xd0e9f3,
      size: 0.117,
      map: softness,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  spray.frustumCulled = false;
  scene.add(spray);
  const exposure = shutter(scene);
  const fumes = exhaustFrame();
  const models = new Map<number, ReturnType<typeof coupe>>();
  const paints = [0xda4216, 0x36526b, 0xe09025, 0xc4c7bc, 0x512c58, 0x137067, 0x991728];
  function model(i: number, m: number) {
    const key = i * 3 + m;
    if (!models.has(key))
      models.set(key, coupe(scene, m, i ? paints[i] : [0xaf3b16, 0x224c81, 0xb4a98a][m], env.texture, fumes));
    return models.get(key)!;
  }
  const marker = new T.Group();
  scene.add(marker);
  const mint = new T.MeshBasicMaterial({ color: 0x59ffea }),
    ink = new T.MeshStandardMaterial({ color: 0x142236 });
  const gate = new T.Group();
  marker.add(gate);
  function box(parent: T.Group, w: number, h: number, d: number, m: T.Material, x: number, y: number, z = 0) {
    const q = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    q.position.set(x, y, z);
    parent.add(q);
    return q;
  }
  for (const sign of [-1, 1]) {
    box(gate, 0.2, 5, 0.26, ink, sign * 7.81, 2.5);
    box(gate, 0.24, 4, 0.3, mint, sign * 7.81, 3);
    box(gate, 2.25, 0.22, 0.26, mint, sign * 6.82, 5).rotation.z = sign * 0.23;
  }
  const finish = new T.Group();
  gate.add(finish);
  box(finish, 16, 0.65, 0.2, ink, 0, 5);
  const white = new T.MeshBasicMaterial({ color: 0xffffff });
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 48; i++)
      if ((j + i) % 2) box(finish, 0.333, 0.216, 0.22, white, (i - 23.5) / 3, 4.784 + j * 0.216);
  const route = Array.from({ length: 26 }, () => {
    const g = new T.Group();
    marker.add(g);
    for (const k of [-1, 1]) box(g, 0.23, 0.032, 1.51, mint, k * 0.53, 0).rotation.y = k * 0.83;
    return g;
  });
  const nitro = new T.MeshBasicMaterial({ color: 0x64dcff });
  const items = Array.from({ length: 4 }, () => {
    const g = new T.Group();
    marker.add(g);
    g.add(new T.Mesh(new T.TorusGeometry(1, 0.075, 8, 32), nitro));
    for (const j of [-1, 1])
      for (const k of [-1, 1]) box(g, 0.56, 0.162, 0.26, white, k * 0.196, j * 0.23).rotation.z = -k * 0.69;
    return g;
  });
  function place(o: T.Object3D, p: Sample, h: number) {
    o.position.set(p.x, p.y + h, -p.z);
    o.rotation.y = -p.a;
  }
  let heading = 0,
    scale = 1,
    slow = 0,
    fast = 0,
    frames = 0,
    trail = 0,
    wasGarage = false;
  const studio = car(0, 0, at(city.roads.AB, 46));
  return {
    draw(r: Race, dt: number, reduced: boolean, garage = false, orbit = 0) {
      const q = r.grid[0],
        p = garage ? studio : q;
      const reset = garage !== wasGarage || !frames || q.s < previousS - 3 || q.ghost > 1.32;
      wasGarage = garage;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (!garage && dt > 0) {
        if (dt > 0.026) {
          slow += dt;
          fast = 0;
        } else {
          slow = Math.max(0, slow - dt * 0.5);
          fast += dt;
        }
        if (slow > 1.3) {
          if (land.quality.value) land.quality.value = 0;
          else scale = Math.max(0.65, scale - 0.12);
          slow = 0;
        }
        if (fast > 3) {
          if (scale < 1) scale = Math.min(1, scale + 0.12);
          else land.quality.value = 1;
          fast = 0;
        }
      }
      const dpr = Math.min(devicePixelRatio, Math.sqrt(3600000 / (w * h))) * scale;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr))
        renderer.setSize(w * dpr, h * dpr, false);
      const narrow = clamp((1.35 - w / h) * 1.18);
      camera.aspect = w / h;
      const a = p.a;
      const forward = city.roads[p.road.id];
      const sign = Math.cos(a - p.road.a) < 0 ? -1 : 1;
      const ahead = at(forward, p.road.u + sign * 19);
      const delta = clamp(angle(ahead.a + (sign < 0 ? Math.PI : 0) - a), -0.6, 0.6);
      const dir = a + Math.atan2(p.side, Math.max(6, p.v)) * 0.38 + delta * 0.28;
      heading = hard || reset ? a : heading + angle(dir - heading) * (1 - Math.exp(-dt * 9));
      const kick = reduced ? 0 : clamp(q.boost * 2) * clamp((2.45 - q.boost) * 6);
      const range = 5.69 + narrow * 2.86 + kick * 0.29;
      const rise = 2.24 + narrow * 1.9;
      const look = hard ? a : heading + delta * 0.31;
      const grade = (ahead.y - p.y) / 19;
      const y = p.y + rise - range * grade;
      camera.fov = garage
        ? 33 + narrow * 24
        : 48 + narrow * 26 + (reduced ? 0 : Math.min(5, p.v * 0.105) + kick * 2.5);
      if (garage) {
        const spin = orbit + (reduced ? 0 : 0.15 * Math.sin(land.clock.value * 0.42));
        const theta = 0.96 + spin;
        camera.position.set(
          p.x + Math.sin(theta) * ((h < 500 ? 8.55 : 7.38) + narrow * 3),
          p.y + 1.76,
          -p.z + Math.cos(theta) * ((h < 500 ? 8.55 : 7.38) + narrow * 3),
        );
        camera.lookAt(p.x, p.y + 0.78, -p.z);
        camera.setViewOffset(w, h, 0, 0, w, h);
        camera.view!.offsetX = w * (h < 500 ? 0.211 : 0.142) * (1 - narrow);
        camera.view!.offsetY = h * ((h < 500 ? 0.081 : 0) + narrow * clamp(300 / h - 0.188, 0.17, 0.32));
      } else {
        camera.clearViewOffset();
        camera.position.set(p.x - range * Math.sin(heading), y, -p.z + range * Math.cos(heading));
        camera.lookAt(
          p.x + 10 * Math.sin(look),
          p.y - 0.71 - narrow * 2.82 + grade * 10,
          -p.z - 10 * Math.cos(look),
        );
        camera.rotateZ(reduced ? 0 : -p.roll * 0.18);
      }
      camera.updateProjectionMatrix();
      terrain.move(p.x, p.y, p.z, land.quality.value ? 490 : 350);
      for (const m of models.values()) m.group.visible = false;
      const visible = (garage ? [studio] : r.grid).filter((v) => !v.finish || v === q);
      fumes.begin();
      for (const fit of land.fittings.value) fit.set(0, 0, 0, 0);
      const cars = visible
        .filter((v) => dist(v, p) < 220)
        .map((v) => {
          const m = model(v.id, v === studio ? q.model : v.model);
          const hot = m.update(v, dist(v, p), r.time, reduced);
          const spec = specs[v === studio ? q.model : v.model];
          land.fleet.value[v.id].set(v.x, -v.z, Math.cos(v.a), Math.sin(v.a));
          land.fittings.value[v.id].set(spec.width * 0.408, spec.base * 0.5, Math.abs(m.exhausts[0][0]), hot);
          return m;
        });
      const line = r.mode === 'free' ? r.nav : r.route.line;
      const g = r.gates[q.gate] ?? (q.finish ? r.gates.at(-1) : undefined);
      gate.visible = r.mode !== 'free' && !!g;
      if (g) place(gate, g, 0.04);
      finish.visible =
        !!g && Math.abs(g.s / r.route.lap.length - Math.round(g.s / r.route.lap.length)) < 0.0001;
      route.forEach((v, i) => {
        const start = r.mode === 'free' ? 0 : Math.min(q.s, g?.s ?? 0);
        const s = Math.floor(start / 9) * 9 + 9 * (i + 1);
        v.visible = !!line && s < line.length;
        if (line && v.visible) {
          const a = at(line, s);
          place(v, a, 0.072);
          v.rotation.x = Math.atan((at(line, s + 1).y - at(line, s - 1).y) / 2);
        }
      });
      items.forEach((m, i) => {
        const item = r.items[i];
        m.visible = item.owner < 0 && dist(item, p) < 280;
        place(m, item, 1.7 + Math.sin(r.time * 3) * 0.16);
      });
      sun.target.position.set(p.x + 14 * Math.sin(a), p.y, -p.z - 14 * Math.cos(a));
      // Lock the moving shadow frustum to whole shadow texels.
      sun.target.position
        .applyMatrix4(lightInverse)
        .multiplyScalar(2048 / 80)
        .round()
        .multiplyScalar(80 / 2048)
        .applyMatrix4(lightBasis);
      sun.position.copy(sun.target.position).add(lightOffset);
      const inside = tunnel(p.road);
      const anchor = Math.floor((p.road.u - 2) / 8) * 8 + 2;
      lamps.forEach((lamp, i) => {
        lamp.intensity = 0;
        if (!inside) return;
        const s = anchor + (i >> 1) * 8;
        const v = at(forward, s, i % 2 ? 4 : -4);
        const weight = T.MathUtils.smoothstep(8 - Math.abs(s - p.road.u), 0, 5);
        lamp.position.set(v.x, v.y + 6.44, -v.z);
        lamp.intensity = inside * weight * 67;
      });
      fill.intensity = (art ? 1.12 : 1.72) + 0.16 * inside;
      renderer.toneMappingExposure = 1.18 + 0.32 * inside;
      land.clock.value = garage ? land.clock.value + dt : r.time;

      if (reset) {
        birth.fill(-10);
        stripe.setDrawRange(0, 0);
        trackIndex = 0;
        previousS = -10;
      }
      const traveled = dist(q, lastPos);
      if (dt > 0 && traveled > 0.38) {
        for (let j = 2; j < 4; j++) {
          const w = wheel(q, j);
          const prior = (j - 2) * 2;
          const first = trackIndex * 6;
          for (const side of [0, 1]) {
            const old = previous[prior + side];
            const d = side ? 0.104 : -0.104;
            const patch = offset(w, 0, d);
            contact.set(patch.x, w.y + 0.03, -patch.z);
            if (w.wet < 0.15 || traveled > 2 || reset) old.copy(contact);
            marks.setXYZ(first + side, old.x, old.y, old.z);
            marks.setXYZ(first + 2 + side, contact.x, contact.y, contact.z);
            old.copy(contact);
          }
          marks.copyAt(first + 4, marks, first + 2);
          marks.copyAt(first + 5, marks, first + 1);
          stripe.setDrawRange(0, Math.max(stripe.drawRange.count, first + 6));
          trackIndex = (trackIndex + 1) % 120;
        }
        marks.needsUpdate = true;
        previousS = q.s;
        lastPos = { x: q.x, z: q.z };
      }
      for (let j = 0; j < 4; j++)
        if (dt > 0 && q.wet[j] > 0.15 && q.v > 3 && !q.finish) {
          for (let k = 0; k < 4; k++) {
            const i = trail++ % 160,
              side = j % 2 ? 1 : -1;
            const w = wheel(q, j);
            const drop = offset(w, 0, side * (0.04 + k * 0.078));
            birth[i] = r.time;
            drops.set([drop.x, drop.y + 0.07, -drop.z], i * 3);
          }
        }
      for (let i = 0; i < 160; i++) {
        const age = r.time - birth[i];
        if (age < 0 || age > 0.52) drops[i * 3 + 1] = -10;
        else drops[i * 3 + 1] += dt * ((2.9 * (i % 7)) / 7 - 10 * age);
      }
      geo.attributes.position.needsUpdate = true;
      exposure(0);
      marker.visible = false;
      renderer.shadowMap.autoUpdate = false;
      const wet = inside < 1 || p.road.u < 562 || p.road.u > 854;
      terrain.outside.value = null;
      land.reflect(renderer, camera, p.y, wet);
      // Rolling local cube. Keep the player and HUD out of the reflection.
      probe.position.set(p.x, p.y + 1.37, -p.z);
      if (reset) probe.update(renderer, scene);
      else {
        probe.updateMatrixWorld();
        renderer.setRenderTarget(env, face);
        renderer.render(scene, probe.children[face] as T.PerspectiveCamera);
        face = (face + 1) % 6;
        renderer.setRenderTarget(null);
      }
      terrain.outside.value = env.texture;
      marker.visible = !garage;
      for (const m of cars) m.group.visible = true;
      renderer.shadowMap.needsUpdate = true;
      exposure(garage || reduced ? 0 : q.v);
      if (!frames) renderer.compile(scene, camera);
      renderer.render(scene, camera);
      frames++;
    },
    close() {
      const materials = new Set<T.Material>(),
        geometries = new Set<T.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
          if (!(o instanceof T.Sprite)) geometries.add(o.geometry);
          for (const m of [o.material].flat()) materials.add(m);
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      softness.dispose();
      sun.shadow.dispose();
      land.mirror.dispose();
      land.pool.dispose();
      env.dispose();
      fumes.dispose();
      renderer.dispose();
    },
  };
}
