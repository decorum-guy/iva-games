import * as T from 'three';
import { phoneGraphics, phoneResolution } from './mobile';
import { angle, at, clamp, city, dist, tunnel, offset, type Sample } from './roads';
import { exhaustFrame } from './exhaust';
import { specs, car, wheel, type Race } from './race';
import { coupe } from './car';
import { world } from './world';
import { spray } from './spray';
import { shutter } from './shutter';
import { surface } from './surface';

export function view(canvas: HTMLCanvasElement) {
  const phone = phoneGraphics(),
    resolution = phoneResolution();
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.12, 1450);
  if (phone) scene.matrixWorldAutoUpdate = false;
  const test = import.meta.env.DEV ? new URLSearchParams(location.search) : new URLSearchParams();
  const art = !test.has('flat'),
    hard = test.has('rigid');
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.32;
  scene.background = new T.Color(0xffd49c);
  scene.fog = new T.FogExp2(art ? 0x91a7bc : 0xbad2df, 0.00189);
  const sun = new T.DirectionalLight(art ? 0xffce9a : 0xffffff, art ? 9.32 : 1.75);
  const fill = new T.HemisphereLight(art ? 0xb6d5ff : 0xffffff, 0x827360, art ? 1.04 : 1.72);
  scene.add(sun, sun.target, fill);
  const bounce = new T.DirectionalLight(0xffdaca, 0.24);
  bounce.position.set(-3, 5, 6);
  scene.add(bounce);
  renderer.shadowMap.enabled = art;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = art;
  const shadowSize = phone ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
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
  const land = surface(scene, phone),
    terrain = world(scene, land.field, land.sun, phone);
  // Only the downward hemisphere of the paint probe needs this broad
  // asphalt tone. Wet patches still use the real road mesh and wheel data.
  const floor = phone
    ? new T.Mesh(new T.PlaneGeometry(390, 390), new T.MeshBasicMaterial({ color: 0x1d1d21 }))
    : null;
  if (floor) {
    floor.rotation.x = -Math.PI / 2;
    floor.visible = false;
    scene.add(floor);
  }
  land.light.value = +art;
  const env = new T.WebGLCubeRenderTarget(phone ? 96 : art ? 192 : 128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const lightOffset = land.sun.clone().multiplyScalar(108);
  const lightBasis = new T.Matrix4().lookAt(lightOffset, new T.Vector3(), new T.Vector3(0, 1, 0));
  const lightInverse = lightBasis.clone().invert();
  const probe = new T.CubeCamera(0.35, 1400, env);
  // Join successive rear contact patches in world space, including during a slide.
  const rubber = new T.MeshBasicMaterial({
    color: 0x121417,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  // Scuff the shoulder of each band and cut grooves across it. Use
  // world coordinates so the marks stay put as the camera moves.
  rubber.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float crossTyre; varying float across; varying vec2 ground;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n across=crossTyre;ground=position.xz;',
      );
    shader.fragmentShader =
      'varying float across; varying vec2 ground;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float pixel=max(.01,fwidth(across));
      float rib=abs(fract(across*4.+.5)-.5);
      float worn=smoothstep(.04,.17,rib);
      float fleck=fract(52.982*fract(dot(floor(ground*38.),vec2(.06711,.00584))));
      float rough=1.-smoothstep(.07,.20,length(fwidth(ground)));
      float edge=min(across,1.-across);
      diffuseColor.a*=smoothstep(.0,.13+pixel,edge+.07*(fleck-.5)*rough);
      diffuseColor.a*=mix(.9,.64+.34*worn,1.-smoothstep(.03,.15,pixel))*(.88+.43*(fleck-.5)*rough);
      `,
      );
  };
  const stripe = new T.BufferGeometry();
  const across = new Float32Array(120 * 6);
  for (let i = 0; i < 120; i++) across.set([0, 1, 0, 1, 0, 1], i * 6);
  stripe.setAttribute('crossTyre', new T.BufferAttribute(across, 1));
  const marks = new T.BufferAttribute(new Float32Array(120 * 6 * 3), 3);
  const density = new T.BufferAttribute(new Float32Array(120 * 6 * 4), 4);
  const weight = [0, 0];
  stripe.setAttribute('color', density);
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
  const wake = spray(scene);
  const exposure = shutter(scene, camera, land.sun, phone);
  const fumes = exhaustFrame();
  const models = new Map<number, ReturnType<typeof coupe>>();
  const paints = [0xda4216, 0x36526b, 0xe09025, 0xc4c7bc, 0x512c58, 0x137067, 0x991728];
  function model(i: number, m: number) {
    const key = i * 3 + m;
    if (!models.has(key))
      models.set(
        key,
        coupe(scene, m, i ? paints[i] : [0xa63819, 0x234d86, 0x9a9e97][m], env.texture, fumes, i, phone),
      );
    return models.get(key)!;
  }
  const marker = new T.Group();
  scene.add(marker);
  const amber = new T.MeshBasicMaterial({ color: 0xffc465, toneMapped: false }),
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
    box(gate, 0.08, 3.86, 0.29, amber, sign * 7.77, 3.03);
    for (let i = 0; i < 3; i++) box(gate, 0.205, 0.12, 0.27, amber, sign * 7.81, 0.32 + i * 0.27);
    box(gate, 2.25, 0.27, 0.26, ink, sign * 6.82, 5).rotation.z = sign * 0.23;
    box(gate, 2.15, 0.1, 0.29, amber, sign * 6.82, 4.97).rotation.z = sign * 0.23;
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
    for (const k of [-1, 1]) box(g, 0.18, 0.016, 1.51, amber, k * 0.53, 0).rotation.y = k * 0.83;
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
    kick = 0,
    scale = 1,
    slow = 0,
    fast = 0,
    frames = 0,
    wasGarage = false;
  const pedals = canvas.parentElement?.querySelector<HTMLElement>('.zr-pads');
  let frameW = 0,
    frameH = 0,
    clearance = 0;
  // Keep the parked car on its own wheelbase and track width.
  const garageCars = specs.map((_, model) => car(0, model, at(city.roads.AB, 46)));
  return {
    draw(r: Race, dt: number, reduced: boolean, garage = false, orbit = 0, blur = !reduced) {
      const q = r.grid[0],
        p = garage ? garageCars[q.model] : q;
      const reset = garage !== wasGarage || !frames || q.s < previousS - 3 || q.ghost > 1.32;
      wasGarage = garage;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (!phone && !garage && dt > 0) {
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
      const dpr = phone
        ? resolution(w, h, devicePixelRatio, dt)
        : Math.min(devicePixelRatio, Math.sqrt(3600000 / (w * h))) * scale;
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
      // Cutting the valve is immediate. The chase camera settles over
      // several frames even when resuming a partially used bottle.
      if (reset || reduced || garage) kick = 0;
      else kick += (clamp(q.boost * 3) - kick) * (1 - Math.exp(-dt * (q.boost ? 15 : 9)));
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
        // Keep the bumper above the pedals or two rows of key hints. The
        // framing only depends on the viewport, never on a prompt or gear.
        if (reset || frameW !== w || frameH !== h) {
          frameW = w;
          frameH = h;
          const twoRows = w <= 625 && canvas.parentElement?.dataset.touch !== 'true';
          const reserve = w > h && (twoRows || canvas.parentElement?.dataset.touch === 'true');
          const padTop = reserve && pedals ? pedals.getBoundingClientRect().top : h;
          // Include the device safe area and taper off on tall screens.
          clearance = padTop > 0 ? clamp((1 - padTop / h - 0.03) / 0.1575, 0, 1.22) : 0;
        }
        if (clearance > 0) {
          camera.fov += 8 * clearance;
          camera.setViewOffset(w, h, 0, h * 0.079 * clearance, w, h);
        }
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
      for (const m of models.values()) m.group.visible = m.reflection.visible = false;
      const visible = (garage ? [p] : r.grid).filter((v) => !v.finish || v === q);
      fumes.begin();
      for (const fit of land.fittings.value) fit.set(0, 0, 0, 0);
      const cars = visible
        .filter((v) => dist(v, p) < 220)
        .map((v) => {
          const m = model(v.id, v.model);
          const distance = dist(v, p);
          const hot = m.update(v, distance, r.time, reduced);
          // At this distance each wheel covers only a few pixels. The
          // merged shell already includes tyres and working brake lights.
          const distant = phone && distance > 54;
          const spec = specs[v.model];
          land.brakes.value[v.id] = +v.brake;
          land.fleet.value[v.id].set(v.x, -v.z, Math.cos(v.a), Math.sin(v.a));
          land.fittings.value[v.id].set(spec.width * 0.408, spec.base * 0.5, Math.abs(m.exhausts[0][0]), hot);
          return { m, distant };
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
        .multiplyScalar(shadowSize / 80)
        .round()
        .multiplyScalar(80 / shadowSize)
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
        lamp.intensity = inside * weight * 83;
      });
      fill.intensity = (art ? 1.19 : 1.72) - 0.38 * inside;
      renderer.toneMappingExposure = 1.24 + 0.16 * inside;
      land.clock.value = garage ? land.clock.value + dt : r.time;

      if (reset) {
        stripe.setDrawRange(0, 0);
        weight.fill(0);
        trackIndex = 0;
        previousS = -10;
      }
      const traveled = dist(q, lastPos);
      if (dt > 0 && traveled > 0.38) {
        for (let j = 2; j < 4; j++) {
          const w = wheel(q, j);
          const prior = (j - 2) * 2;
          const first = trackIndex * 6;
          // A locked rear tyre leaves rubber on dry asphalt but wipes a
          // dark, narrower trail on wet stretches. Fade at both ends.
          const lock = q.lock * clamp((q.v - 1) / 7);
          const strength = Math.max(0.39 * clamp(w.wet * 1.6), lock * (0.48 - 0.21 * w.wet));
          const begin = weight[j - 2];
          const seam = traveled > 2 || reset || !begin;
          for (const side of [0, 1]) {
            const old = previous[prior + side];
            const d = (side ? 1 : -1) * (0.093 + 0.027 * lock);
            const patch = offset(w, 0, d);
            contact.set(patch.x, w.y + 0.03, -patch.z);
            if (seam) old.copy(contact);
            density.setXYZW(first + side, 1, 1, 1, seam ? 0 : begin);
            density.setXYZW(first + 2 + side, 1, 1, 1, strength);
            marks.setXYZ(first + side, old.x, old.y, old.z);
            marks.setXYZ(first + 2 + side, contact.x, contact.y, contact.z);
            old.copy(contact);
          }
          weight[j - 2] = strength;
          density.copyAt(first + 4, density, first + 2);
          density.copyAt(first + 5, density, first + 1);
          marks.copyAt(first + 4, marks, first + 2);
          marks.copyAt(first + 5, marks, first + 1);
          stripe.setDrawRange(0, Math.max(stripe.drawRange.count, first + 6));
          trackIndex = (trackIndex + 1) % 120;
        }
        density.needsUpdate = marks.needsUpdate = true;
        previousS = q.s;
        lastPos = { x: q.x, z: q.z };
      }
      wake.hide();
      exposure(-1);
      marker.visible = false;
      renderer.shadowMap.autoUpdate = false;
      const wet = inside < 1 || p.road.u < 562 || p.road.u > 854;
      terrain.outside.value = null;
      for (const { m } of cars) m.reflection.visible = true;
      terrain.reflections(true);
      floor?.position.set(p.x, p.y - 0.03, -p.z);
      land.reflect(renderer, camera, p.y, wet);
      if (floor) {
        floor.visible = true;
        land.road.visible = land.bay.visible = false;
      }
      cars[0].m.reflection.visible = false;
      // Capture the same instant in every direction. A rolling face at
      // 60 Hz leaves the glass and clearcoat up to five frames behind.
      probe.position.set(p.x, p.y + 1.37, -p.z);
      probe.update(renderer, scene);
      if (floor) {
        floor.visible = false;
        land.road.visible = land.bay.visible = true;
      }
      terrain.reflections(false);
      terrain.outside.value = env.texture;
      marker.visible = !garage;
      for (const { m, distant } of cars) {
        m.reflection.visible = m.reflection.castShadow = distant;
        m.group.visible = !distant;
      }
      renderer.shadowMap.needsUpdate = true;
      wake(r, reset, !garage && !reduced, canvas.height);
      exposure(garage || !blur ? 0 : q.v);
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
      sun.shadow.dispose();
      land.mirror.dispose();
      land.pool.dispose();
      env.dispose();
      fumes.dispose();
      renderer.dispose();
    },
  };
}
