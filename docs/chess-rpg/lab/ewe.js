import {
  AnimationMixer,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  LoopOnce,
  OrthographicCamera,
  PCFSoftShadowMap,
  PlaneGeometry,
  Mesh,
  ShadowMaterial,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { contactShadow, dressYard, shadowMap } from './yard.js';
import { predatorIntents } from './board.mjs';
import eweURL from './assets/lead-ewe.glb?url';
import likaURL from './assets/lika.glb?url';
import dogURL from './assets/sheepdog.glb?url';
import wolfURL from './assets/wolf.glb?url';

const crew = [
  { name: 'lika', url: likaURL, height: 0.89, breadth: 0.83, angle: -0.67, offset: 0.09 },
  { name: 'dog', url: dogURL, height: 0.82, breadth: 0.82, angle: -0.52, offset: 0.07 },
  { name: 'flock', url: eweURL, height: 0.9, breadth: 0.96, angle: -0.6, offset: 0.06 },
];
const wolf = { url: wolfURL, height: 0.78, breadth: 0.79, angle: -0.42, offset: 0.065 };
const boardTilt = 0.36;
const upright = new Vector3(0, Math.cos(boardTilt), Math.sin(boardTilt));
function facingFor(from, to) {
  const dx = (to % 5) - (from % 5);
  const dy = Math.floor(to / 5) - Math.floor(from / 5);
  if (dx < 0) return -2.15;
  if (dx > 0) return 0.12;
  return dy < 0 ? -0.95 : 1.72;
}
function modelPose(model, spec, maxWidth = spec.breadth) {
  const pose = new Group();
  pose.add(model);
  pose.rotation.set(boardTilt, spec.angle, 0);
  const box = new Box3().setFromObject(pose, true),
    size = box.getSize(new Vector3()),
    center = box.getCenter(new Vector3());
  const scale = Math.min(maxWidth / size.x, spec.height / size.y);
  pose.scale.setScalar(scale);
  pose.position.copy(center.multiplyScalar(-scale));
  return { pose, height: size.y * scale };
}
function free(root) {
  const geometries = new Set(),
    materials = new Set();
  root.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) for (const m of [].concat(o.material)) materials.add(m);
  });
  for (const geo of geometries) geo.dispose();
  for (const m of materials) m.dispose();
}
export function mountYard(host, board, state, onVisible) {
  let renderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    return null;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0, 0);
  host.append(renderer.domElement);
  const world = new Scene(),
    camera = new OrthographicCamera(0, 5, 5, 0, 0.1, 30);
  camera.position.z = 10;
  world.add(new HemisphereLight(0xfff0ce, 0x615d50, 1.72));
  const sun = new DirectionalLight(0xffe6bb, 2.65);
  sun.position.set(-1.8, 7.3, 7);
  sun.target.position.set(2.5, 2.5, 0);
  world.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -5,
    right: 5,
    top: 5,
    bottom: -5,
    near: 0.5,
    far: 22,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  const ground = new Mesh(
    new PlaneGeometry(5, 5),
    new ShadowMaterial({ opacity: 0.23, depthWrite: false }),
  );
  ground.position.set(2.5, 2.5, -0.06);
  ground.receiveShadow = true;
  world.add(ground);
  const rim = new DirectionalLight(0xb6d2e1, 1.2);
  rim.position.set(4, 3, -2);
  world.add(rim);
  const shade = shadowMap(),
    open = dressYard(world, shade, board);
  world.traverse((o) => {
    if (o.isMesh && o !== ground) o.castShadow = true;
  });
  let gateOpened = state.phase === 1;
  const showGate = (cell) => {
    gateOpened ||= cell === board.latch;
    open(cell, gateOpened);
  };
  showGate(state.pieces[0]);
  const specs = [...crew, ...board.predators.map(({ hunter }, index) => ({
    ...wolf, name: 'wolf' + (index + 1), hunter,
    height: hunter ? 0.91 : wolf.height, breadth: hunter ? 0.94 : wolf.breadth,
  }))];
  const cells = [state.pieces[0], state.pieces[1], state.caught ? -1 : state.flock,
    ...state.predators.map(enemy => enemy.cell)];
  const threats = predatorIntents(board, state);
  const items = specs.map((spec, i) => {
    const root = new Group(),
      figures = new Group();
    root.add(figures);
    world.add(root);
    const cell = cells[i];
    root.visible = cell >= 0;
    root.position.set((cell % 5) + 0.5, Math.floor(cell / 5) + 0.5, 0.4);
    const target = threats[i - 3]?.path[0];
    const heading = target === undefined ? 0 : facingFor(cell, target);
    return { root, figures, motions: [], journey: null, heading, cell, spec };
  });
  let destroyed = false,
    frame = 0,
    loaded = 0;
  function render(now) {
    frame = 0;
    let busy = false;
    for (const [id, item] of items.entries()) {
      const j = item.journey;
      if (!j) continue;
      const dt = (now - j.start) / 1000,
        t = Math.min(1, dt / j.seconds),
        blend = t * t * (3 - 2 * t);
      item.root.position.x = j.x + ((j.to % 5) + 0.5 - j.x) * blend;
      item.root.position.y = j.y + (Math.floor(j.to / 5) + 0.5 - j.y) * blend;
      item.heading = j.yawFrom + (j.yawTo - j.yawFrom) * Math.min(1, t * 2.6);
      for (const { facing } of item.motions)
        facing.quaternion.setFromAxisAngle(upright, item.heading);
      item.figures.position.y = id === 1 ? Math.sin(Math.PI * t) * 0.16 : 0;
      for (const { mixer, clip } of item.motions)
        mixer.setTime(
          Math.min(clip.duration, (dt / j.seconds) * clip.duration),
        );
      if (t === 1) {
        item.journey = null;
        if (id === 0) showGate(j.to);
      } else busy = true;
    }
    renderer.render(world, camera);
    if (busy && !destroyed) frame = requestAnimationFrame(render);
  }
  function wake() {
    if (!destroyed && !frame) frame = requestAnimationFrame(render);
  }
  const observer = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    wake();
  });
  observer.observe(host);
  const lost = () => onVisible(false);
  const restored = () => {
    if (loaded === specs.length) onVisible(true);
    wake();
  };
  renderer.domElement.addEventListener('webglcontextlost', lost);
  renderer.domElement.addEventListener('webglcontextrestored', restored);
  const loader = new GLTFLoader();
  specs.forEach((spec, id) =>
    loader.load(
      spec.url,
      (g) => {
        if (destroyed) {
          free(g.scene);
          return;
        }
        const item = items[id],
          isFlock = id === 2;
        // A leading ewe and two shorter followers leave the edge and the destination visible.
        const placements = isFlock
          ? [
              [0.14, 0.1, 0.59],
              [-0.22, -0.13, 0.46],
              [0.18, -0.21, 0.42],
            ]
          : [[0, spec.offset, spec.breadth]];
        for (const [x, y, width] of placements) {
          const model = clone(g.scene),
            { pose, height } = modelPose(model, spec, width);
          const figure = new Group(),
            facing = new Group();
          figure.position.set(x, y, isFlock ? -y * 0.5 : 0);
          model.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              if (spec.hunter) for (const material of [].concat(o.material)) {
                if (material.name.includes('guard fur')) material.color.set(0xa3a6a0);
                if (material.name.includes('wolf back')) material.color.set(0x585f61);
              }
            }
          });
          facing.add(pose);
          facing.quaternion.setFromAxisAngle(upright, item.heading);
          figure.add(facing);
          item.figures.add(figure);
          contactShadow(
            item.root,
            shade,
            x + 0.025,
            y - height * 0.47,
            width * 0.88,
            0.14,
          );
          if (g.animations.length) {
            const mixer = new AnimationMixer(model),
              clip = g.animations[0],
              action = mixer.clipAction(clip);
            action.setLoop(LoopOnce, 1);
            action.clampWhenFinished = true;
            action.play();
            mixer.setTime(0);
            item.motions.push({ mixer, clip, facing });
          }
        }
        if (isFlock) {
          host.dataset.clip = g.animations[0].name;
          host.dataset.seconds = String(g.animations[0].duration);
        }
        host.dataset[spec.name] = g.animations[0]?.name || 'static';
        loaded++;
        if (loaded === specs.length && !renderer.getContext().isContextLost())
          onVisible(true);
        wake();
      },
      undefined,
      () => {
        host.dataset.fallback = 'true';
        wake();
      },
    ),
  );
  return {
    move(id, to, seconds) {
      const item = items[id];
      item.root.visible = to >= 0;
      if (to < 0) {
        wake();
        return;
      }
      const motion =
        seconds > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Keep the face visible during a change of rank while allowing a turn on the file.
      const yawFrom = item.heading;
      const targetYaw = facingFor(item.cell, to);
      const yawTo =
        yawFrom +
        Math.atan2(
          Math.sin(targetYaw - yawFrom),
          Math.cos(targetYaw - yawFrom),
        );
      if (motion) {
        item.journey = {
          start: performance.now(),
          seconds,
          x: item.root.position.x,
          y: item.root.position.y,
          to,
          yawFrom,
          yawTo,
        };
      } else {
        item.journey = null;
        item.root.position.set((to % 5) + 0.5, Math.floor(to / 5) + 0.5, 0.4);
        item.figures.position.y = 0;
        item.heading = yawTo;
        for (const { facing } of item.motions)
          facing.quaternion.setFromAxisAngle(upright, yawTo);
        if (id === 0) showGate(to);
      }
      item.cell = to;
      wake();
    },
    dispose() {
      destroyed = true;
      renderer.domElement.removeEventListener('webglcontextlost', lost);
      renderer.domElement.removeEventListener('webglcontextrestored', restored);
      observer.disconnect();
      cancelAnimationFrame(frame);
      free(world);
      shade.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
