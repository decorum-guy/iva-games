import * as T from 'three';
import { noiseMap, atmosphere, finish } from './optics';
import { fleet } from './hydra';
import { district } from './city';
import { river, yaw, clamp, ease, mix, stormAt } from './race';
import type { Race, Effect, Pilot } from './race';
import { ocean } from './ocean';
import { plumes } from './plume';

export type Shot = 'garage' | 'start' | 'race' | 'result';
type View = { shot: Shot; view: number; countdown: number; angle: number; t: number; dt: number };

export function position(boat: Pilot, out: T.Vector3) {
  const a = yaw(boat.s);
  return out.set(river(boat.s) + Math.cos(a) * boat.x, boat.height, -boat.s - Math.sin(a) * boat.x);
}

export async function build(canvas: HTMLCanvasElement) {
  const { craft, mats, mark } = await fleet();
  const renderer = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    alpha: false,
    antialias: false,
  });
  const u = {
    t: { value: 0 },
    screen: { value: new T.Vector2() },
    storm: { value: 0 },
    after: { value: 0 },
    distanceRun: { value: 0 },
    randomMap: { value: noiseMap() },
    reflectedPV: { value: new T.Matrix4() },
    sun: { value: new T.Vector3(0.306, 0.186, -1).normalize() },
    orb: { value: new T.Vector2() },
    flare: { value: 0 },
    boost: { value: 0 },
    hit: { value: 0 },
    velocity: { value: 0 },
    menu: { value: 1 },
    craft: { value: craft.map(() => new T.Vector4(1e4, 0, 0, 0)) },
  };
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, 0.09, 2300);
  const output = finish(renderer, u);
  const sky = atmosphere(renderer, u);
  const water = ocean(u);
  scene.add(sky.dome, water.surface);
  const city = district(u);
  for (const piece of [...city.chunks, ...city.blocks]) {
    scene.add(piece.mesh);
    piece.mesh.visible = Math.abs(piece.s) < 670;
  }
  const sun = new T.DirectionalLight(0xffcb93, 3.54);
  const ambient = new T.HemisphereLight(0xcfe7ff, 0x443738, 1.17);
  const kick = new T.DirectionalLight(0x71bfff, 1.13);
  kick.position.set(-5, 5, 4);
  sun.position.copy(u.sun.value).multiplyScalar(110);
  scene.add(sun, sun.target, ambient, kick);
  const env = new T.WebGLCubeRenderTarget(256, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  });
  const cube = new T.CubeCamera(0.11, 1730, env);
  function environment(s: number) {
    scene.environment = null;
    craft.forEach((o) => (o.ship.visible = false));
    water.surface.visible = false;
    cube.position.set(river(s), 2, -s);
    cube.update(renderer, scene);
    scene.environment = env.texture;
    water.surface.visible = true;
  }
  environment(0);
  const fx = plumes(u);
  scene.add(fx.spray, fx.drops, fx.fragments);
  const player = craft[0];
  for (const item of craft) scene.add(item.ship);
  let w = 0,
    h = 0,
    quality = 1,
    dpr = 0;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = devicePixelRatio;
    const scale = Math.min(dpr, Math.sqrt(2190000 / (w * h))) * quality;
    const px = Math.round(w * scale),
      py = Math.round(h * scale);
    renderer.setSize(px, py, false);
    camera.aspect = w / h;
    u.screen.value.set(px, py);
    output.resize(px, py);
    water.target.setSize(Math.round(px * 0.52), Math.round(py * 0.52));
  }
  resize();
  const light = new T.Vector3(),
    spot = new T.Vector3(),
    focus = new T.Vector3(),
    aim = new T.Vector3(),
    eye = new T.Vector3();
  let envS = 0,
    slowTime = 0,
    frames = 0;
  let rise = 0,
    sprayTime = -8;
  function impact(kind: Effect) {
    fx.impact(kind, player.ship.position);
    if (kind === 'splash') sprayTime = u.t.value;
  }
  function frame(r: Race, { shot, view, countdown, angle, t, dt }: View) {
    if (w !== canvas.clientWidth || h !== canvas.clientHeight || devicePixelRatio !== dpr) resize();
    const hero = r.racers[0],
      s = hero.s;
    const garage = shot === 'garage';
    const result = shot === 'result';
    const narrow = clamp((1.32 - camera.aspect) * 1.32, 0, 1);
    const transition = shot === 'start' ? ease(1 - countdown / 2.5) : garage ? 0 : 1;
    if (shot === 'race' && dt > 0) {
      slowTime += dt;
      frames++;
      if (frames === 64) {
        if (slowTime > 2.09 && quality > 0.7) {
          quality -= 0.11;
          resize();
        }
        slowTime = frames = 0;
      }
    }
    const storm = stormAt(s);
    u.t.value = t;
    u.menu.value = garage ? 1 : 0;
    u.distanceRun.value = s;
    u.velocity.value = clamp(hero.speed / 66, 0, 1);
    u.boost.value = hero.turbo;
    u.hit.value = r.hit;
    u.storm.value = storm;
    u.after.value = ease((s - 2110) / 625);
    sun.color.setRGB(1, 0.59 - 0.28 * u.after.value, 0.31 + 0.11 * u.after.value);
    sun.intensity = 3.16 * (1 - 0.89 * storm);
    ambient.intensity = 1.18 - 0.53 * storm;
    scene.environmentIntensity = 1.13 - 0.27 * storm;
    kick.intensity = 1.07 + storm * 0.76;
    for (const p of city.chunks)
      p.mesh.visible = p.s - s < (garage ? 770 : 720) && p.s - s > (garage || result ? -710 : -213);
    for (const b of city.blocks)
      b.mesh.visible = !garage && b.s - s < 340 && b.s - s > -45 && !r.broken.includes(b.s);
    if (Math.abs(s - envS) > 351) {
      fx.drops.visible = fx.spray.visible = false;
      environment(s);
      envS = s;
    }
    for (const boat of r.racers) {
      const { ship, update } = craft[boat.id];
      const a = yaw(boat.s);
      ship.visible = !boat.id || (!garage && boat.s - s < 280 && boat.s - s > -36);
      position(boat, ship.position);
      const ripple =
        Math.sin(boat.s * 0.37 + t * 2.7 + boat.id) * 0.021 + Math.sin(boat.s * 0.087 + t * 2.06) * 0.037;
      ship.position.y += -0.062 + ripple + boat.turbo * 0.047;
      ship.rotation.set(
        boat.pitch + 0.017 * Math.sin(t * 2.16 + boat.s * 0.21),
        a - boat.vx * 0.0084,
        boat.roll + 0.009 * Math.sin(t * 3.71 + boat.id),
        'YXZ',
      );
      u.craft.value[boat.id].set(
        ship.position.x,
        ship.position.z,
        ship.rotation.y,
        ship.visible ? (garage ? 0.19 : 1 - ease(boat.height * 0.53)) : 0,
      );
      update(t, boat.turbo);
    }
    fx.update();
    fx.spray.visible = !garage;
    fx.drops.visible = fx.drops.visible && (s < 1345 || s > 1640);
    const heading = yaw(s);
    position(hero, spot);
    const close = view === 1,
      bow = view === 2;
    const shake = 0.028 * u.velocity.value + 0.076 * hero.turbo + 0.199 * r.hit;
    rise = mix(rise, hero.height, 1 - Math.exp(-7.3 * dt));
    const range = (close ? 9.13 : 11.83) + narrow * 4.82 + 0.917 * hero.turbo;
    const lateral = hero.vx * 0.059;
    const followAngle = heading + 0.024 * hero.roll - (yaw(s + 24) - heading) * 0.32;
    eye.set(
      spot.x + Math.sin(followAngle) * range - lateral,
      (close ? 2.287 : 4.15) + narrow * 1.41 + rise * 0.83,
      spot.z + Math.cos(followAngle) * range,
    );
    aim.set(spot.x - Math.sin(heading) * 13, 1.16 + rise * 0.74, spot.z - Math.cos(heading) * 13);
    if (bow && !garage) {
      eye.set(0, 1.425, -1.69).applyQuaternion(player.ship.quaternion).add(player.ship.position);
      aim.set(0, -0.331, -19).applyQuaternion(player.ship.quaternion).add(eye);
    }
    eye.y += shake * Math.sin(t * 35) + 0.227 * Math.exp(-5.4 * (t - sprayTime)) * Math.sin(23 * t);
    eye.x += shake * 0.61 * Math.sin(t * 55);
    const baseFov = (bow ? 79 : close ? 62 : 58) + u.velocity.value * 5.58 + hero.turbo * 11.54 + narrow * 8;
    if (transition < 1 || result) {
      const a = heading + (result ? 1.67 + Math.sin(t * 0.412) * 0.76 : angle + 0.34 + 0.202 * Math.sin(t * 0.27));
      const radius = 10.72 + narrow * 5.11;
      const tilt = 2.38 + narrow * 1.17 + 0.59 * Math.sin(t * 0.411 + 0.2);
      const q = result ? 0 : transition;
      eye.lerp(focus.set(spot.x + Math.sin(a) * radius, tilt, spot.z + Math.cos(a) * radius), 1 - q);
      aim.lerp(focus.set(spot.x, 0.56, spot.z), 1 - q);
      camera.fov = mix(38.1 + narrow * 24, baseFov, q);
    } else camera.fov = baseFov;
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.rotateZ(-hero.roll * (bow ? 0.68 : 0.22) - shake * 0.024 * Math.sin(t * 12));
    const off = 1 - transition;
    if (off > 0) camera.setViewOffset(w, h, -w * 0.16 * (1 - narrow) * off, -h * 0.06 * narrow * off, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    light.copy(u.sun.value).multiplyScalar(1000).add(camera.position).project(camera);
    u.orb.value.set(0.5 + 0.5 * light.x, 0.5 + 0.5 * light.y);
    u.flare.value = light.z < 1 ? (1 - storm) * (1 - ease((Math.abs(light.x) - 0.6) * 1.1)) : 0;
    water.reflect(renderer, scene, camera);
    renderer.setRenderTarget(output.sceneMap);
    renderer.render(scene, camera);
    output.draw();
  }
  return {
    frame,
    impact,
    paint(color: string) {
      player.shell.color.set(color);
    },
    dispose() {
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.LineSegments) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      mats.forEach((m) => m.dispose());
      mark.dispose();
      city.signs.dispose();
      water.target.dispose();
      sky.clouds.dispose();
      env.dispose();
      output.dispose();
      u.randomMap.value.dispose();
      renderer.dispose();
    },
  };
}
