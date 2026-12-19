import * as T from 'three';
import { equipment } from './hardware';
import { skySurface, probe } from './sky';
import { colours, control, flow, light, slot, type State } from './engine';

export type View = 'title' | 'close' | 'map';
export type CameraInput = { state: State; focus: number; view: View };
export const bearing = (i: number) => (((i + 6) % 6) * Math.PI) / 3;
export function position(i: number) {
  const a = bearing(i),
    r = i < 6 ? 0.416 : 0.233;
  return { x: 0.5 + Math.sin(a) * r, y: 0.5 - Math.cos(a) * r };
}
export function aimPoint(aim: number, wide: boolean) {
  return wide
    ? { x: 0.368 - 0.04 * Math.abs(aim), y: 0.5 + aim * 0.27 }
    : { x: 0.5 + aim * 0.32, y: 0.31 - 0.084 * Math.abs(aim) };
}
export function shot(w: number, h: number, view: View) {
  const wide = w / h > 1.3,
    aspect = w / h,
    unit = Math.min(aspect, 1);
  if (view === 'map') return { x: 0.5, y: 0.5, r: 0, sx: 0.5, sy: 0.5, sr: 0.106 * unit };
  if (view === 'close')
    return wide
      ? { x: 0.7, y: 0.49, r: Math.min(0.405, 0.235 * aspect), sx: 0.014, sy: 0.5, sr: 0.245 * aspect }
      : { x: 0.5, y: 0.658, r: Math.min(0.305, 0.4 * aspect), sx: 0.5, sy: -0.125, sr: 0.307 };
  return aspect > 1
    ? { x: 0.737, y: 0.5, r: Math.min(0.414, 0.289 * aspect), sx: 0.51, sy: 0.22, sr: 0.345 }
    : { x: 0.57, y: 0.247, r: Math.min(0.23, 0.411 * aspect), sx: 0.18, sy: 0.14, sr: 0.224 };
}
export function createScene(canvas: HTMLCanvasElement, current: () => CameraInput) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  const sky = skySurface(),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 10);
  camera.position.set(0, 0, 3);
  const star = new T.DirectionalLight(0xffe4ad, 4.7);
  star.position.set(-2, 1.3, 1.7);
  const fill = new T.DirectionalLight(0x87c9ff, 2.4);
  fill.position.set(0.66, -1, -1.3);
  const ambient = new T.HemisphereLight(0xffeacc, 0x598ac7, 1.15);
  const glint = new T.PointLight(0xffca66, 0.33);
  glint.position.set(0.2, 0.6, 0.35);
  scene.add(sky.mesh, ambient, star, fill, glint);
  const gear = equipment();
  const env = probe(renderer);
  scene.environment = env.texture;
  const hero = gear.craft(true);
  scene.add(hero.root);
  const relay = gear.craft(false);
  scene.add(relay.root);
  const map = Array.from({ length: 12 }, () => {
    const ship = gear.craft(false);
    scene.add(ship.root);
    return ship;
  });
  const ornaments = Array.from({ length: 4 }, () => {
    const ship = gear.craft(false);
    scene.add(ship.root);
    return ship;
  });
  let w = 0,
    h = 0,
    last = 0,
    frame = 0,
    dark = 0,
    azimuth = 0,
    shade = 0;
  const observer = new ResizeObserver(() => {
    w = 0;
  });
  observer.observe(canvas);
  const animate = (ms: number) => {
    frame = requestAnimationFrame(animate);
    if (document.hidden || ms - last < 1000 / 65) return;
    const dt = Math.max(0.001, Math.min(0.12, (ms - last) / 1000));
    last = ms;
    if (!w) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) {
        w = 0;
        return;
      }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio, Math.sqrt(2350000 / (w * h))));
      renderer.setSize(w, h, false);
      camera.left = -w / (2 * h);
      camera.right = w / (2 * h);
      camera.updateProjectionMatrix();
    }
    const { view, state, focus } = current(),
      s = state.sites[focus],
      t = ms * 0.001;
    const { x, y, r, sx, sy, sr } = shot(w, h, view),
      ar = w / h;
    const title = view === 'title',
      grid = view === 'map',
      sun = light(state);
    const p = flow(state, s);
    dark += ((!title && sun.eclipse ? 1 : 0) - dark) * Math.min(1, dt * 2.7);
    sky.uniforms.time.value = t;
    sky.uniforms.size.value.set(ar, 1);
    sky.uniforms.eclipse.value = dark;
    sky.uniforms.sun.value.set((sx - 0.5) * ar, 0.5 - sy, sr);
    shade += ((p.shade && !title && !grid ? 1 : 0) - shade) * Math.min(1, dt * 4.6);
    scene.environmentIntensity = 0.89 * (1 - dark * 0.84) * (1 - shade * 0.79);
    scene.environmentRotation.y = 0.36 * Math.sin(t * 0.36);
    star.intensity = 3.5 * (1 - dark * 0.84) * (1 - shade * 0.91);
    glint.intensity = 0.23 * (1 - dark * 0.8) * (1 - shade * 0.72);
    glint.position.set(
      (x - 0.5) * ar - 0.16 + Math.sin(0.36 * t) * 0.33,
      0.4 + 0.06 * Math.sin(t * 0.6),
      0.33,
    );
    hero.root.visible = !grid;
    if (!grid) {
      azimuth += ((title ? -0.1 : s.aim * 0.48) - azimuth) * Math.min(1, dt * 5.2);
      hero.root.position.set((x - 0.5) * ar, 0.5 - y + 0.008 * Math.sin(t * 0.61), 0);
      hero.root.scale.setScalar(r);
      hero.root.rotation.set(
        0.21 + 0.125 * Math.cos(t * 0.17),
        -0.48 + 0.123 * Math.sin(t * 0.21) + azimuth * 0.6,
        Math.sin(0.23 * t) * 0.1 + t * 0.035 + azimuth,
        'YXZ',
      );
      hero.pose(
        title || s.open,
        title ? 4 : s.wings,
        s.heat,
        t,
        title ? 2 : s.open ? p.rate : 0,
        colours[control(s)] || '#ffcb7a',
        dt,
      );
    }
    relay.root.visible = !title && !grid && s.relay === 1;
    if (relay.root.visible) {
      const a = t * 0.22;
      relay.root.scale.setScalar(r * 0.149);
      relay.root.position.set(
        hero.root.position.x + Math.cos(a) * r * 1.04,
        hero.root.position.y + Math.sin(a) * r * 0.77,
        Math.cos(a) * 0.24 + 0.18,
      );
      relay.root.rotation.set(0.49, -0.49, a * 2.7);
      relay.pose(true, 2, 0, t, p.shade ? 1.6 : 0.4, '#67e2ff', dt);
    }
    map.forEach((ship, i) => {
      const site = state.sites[i],
        v = position(i),
        show = grid && site.owner >= 0;
      ship.root.visible = show;
      if (!show) return;
      ship.root.scale.setScalar(0.069 * Math.min(ar, 1));
      ship.root.position.set((v.x - 0.5) * Math.min(ar, 1), (0.5 - v.y) * Math.min(ar, 1), 0);
      ship.root.rotation.set(0.18, -0.21, t * 0.08 + site.aim * 0.32);
      ship.pose(
        site.open,
        site.wings,
        site.heat,
        t,
        site.open ? flow(state, site).rate : 0,
        colours[control(site)],
        dt,
      );
    });
    ornaments.forEach((ship, i) => {
      if (!title) {
        const rival = state.sites.find((q) => q.id >= 6 && q.open && slot(q) === p.ray);
        ship.root.visible = !!(p.shade && !grid && i === 0 && rival);
        if (ship.root.visible && rival) {
          const a = aimPoint(s.aim, ar > 1.3);
          const course = 0.6 - 0.035 * Math.cos(t * 0.32);
          ship.root.position.set(
            (a.x * course + sx * (1 - course) - 0.5) * ar,
            0.5 - (a.y * course + sy * (1 - course)) + (1 - shade) * 0.25,
            -0.66,
          );
          ship.root.scale.setScalar(Math.min(sr * 0.314, 0.105));
          ship.root.rotation.set(0.77, 0.83, t * 0.22);
          ship.pose(true, rival.wings, rival.heat, t, 1.3, colours[control(rival)], dt);
        }
        return;
      }
      ship.root.visible = true;
      const a = i * 1.65 + t * 0.024;
      ship.root.position.set(
        (sx - 0.5) * ar + sr * 1.43 * Math.cos(a),
        0.5 - sy + sr * 1.28 * Math.sin(a),
        -0.66,
      );
      ship.root.scale.setScalar((i % 2 ? 0.037 : 0.077) * Math.min(ar, 1));
      ship.root.rotation.set(0.61, -0.77, a + t * 0.11);
      ship.pose(true, 3, 0, t, 0.8, '#ffb451', dt);
    });
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(animate);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    [...map, hero, relay, ...ornaments].forEach((m) => m.dispose());
    sky.dispose();
    gear.dispose();
    env.dispose();
    renderer.dispose();
  };
}
