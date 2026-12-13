import * as T from 'three';
import { noiseMap, atmosphere, finish } from './optics';
import { fleet } from './hydra';
import { district } from './city';
import { marshal } from './marshal';
import { collectibles, showroom } from './collectibles';
import { arcade } from './arcade';
import { size } from './powers';
import { LENGTH, LAP, river, yaw, clamp, ease, mix, stormAt } from './race';
import type { Race, Effect, Pilot } from './race';
import { ocean } from './ocean';
import { cockpit } from './cabin';
import { leviathan } from './leviathan';
import { plumes } from './plume';
import { waterContact } from './landing';

export type Shot = 'garage' | 'start' | 'race' | 'pass' | 'result';
type View = { shot: Shot; view: number; countdown: number; angle: number; t: number; dt: number };

export function position(boat: Pilot, out: T.Vector3, track = 0) {
  const a = yaw(boat.s, track);
  return out.set(river(boat.s, track) + Math.cos(a) * boat.x, boat.height, -boat.s - Math.sin(a) * boat.x);
}

export async function build(canvas: HTMLCanvasElement) {
  const { craft, mats, decals } = await fleet();
  const landings = craft.map(() => waterContact());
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
    course: { value: 0 },
    surge: { value: 0 },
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

    craft: { value: craft.map(() => new T.Vector4(1e4, 0, 0, 0)) },
    touch: { value: craft.map(() => new T.Vector4(0, 0, 10, 0)) },
    slip: { value: craft.map(() => new T.Vector3()) },
  };
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, 0.09, 2300);
  const output = finish(renderer, u);
  const sky = atmosphere(renderer, u);
  const water = ocean(u);
  scene.add(sky.dome, water.surface);
  let city = district(u);
  const gate = marshal(city.material);
  gate.root.visible = false;
  scene.add(gate.root);
  const maps = [city];
  function select(track: number) {
    for (const p of [...city.chunks, ...city.blocks]) scene.remove(p.mesh);
    // Retain the original material for the finish gate and at most one visiting district.
    if (city !== maps[0]) {
      city.material.dispose();
      city.signs.dispose();
      for (const p of [...city.chunks, ...city.blocks]) p.mesh.geometry.dispose();
      delete maps[u.course.value];
    }
    u.course.value = track;
    city = maps[track] ??= district(u, track);
    for (const p of [...city.chunks, ...city.blocks]) scene.add(p.mesh);
    const dir = track === 0 ? [0.306, 0.186, -1] : track === 1 ? [-0.236, 0.473, -1] : [0.367, 0.233, -1];
    u.sun.value.set(dir[0], dir[1], dir[2]).normalize();
    sun.position.copy(u.sun.value).multiplyScalar(110);
    envS = -1e6;
  }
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
    cube.position.set(river(s, u.course.value), 2, -s);
    // Transient debris belongs in the live planar reflection, never in the
    // long-lived lighting probe (or its unlit shader variant).
    const debris = fx.fragments.visible;
    fx.fragments.visible = false;
    cube.update(renderer, scene);
    fx.fragments.visible = debris;
    scene.environment = env.texture;
    water.surface.visible = true;
  }
  const model = await collectibles();
  const goodies = arcade(model);
  const display = showroom(model, env.texture);
  scene.add(goodies.root);
  const fx = plumes(u);
  environment(0);
  scene.add(fx.spray, fx.drops, fx.fragments);
  const cabin = cockpit();
  const cabinPass = new T.Scene();
  cabinPass.add(cabin.shell);
  const fill = ambient.clone(),
    key = sun.clone(),
    back = kick.clone();
  cabinPass.add(fill, key, back);
  const whale = leviathan(u);
  scene.add(whale.mesh);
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
    if (!w || !h) {
      w = 1;
      h = 1;
    }
    const scale =
      Math.min(dpr, Math.sqrt(5200000 / (w * h)), renderer.capabilities.maxTextureSize / Math.max(w, h)) *
      quality;
    const px = Math.round(w * scale),
      py = Math.round(h * scale);
    renderer.setSize(px, py, false);
    camera.aspect = w / h;
    u.screen.value.set(px, py);
    output.resize(px, py);
    water.target.setSize(Math.round(px * 0.52 * water.guard), Math.round(py * 0.52 * water.guard));
  }
  resize();
  // Compile hidden materials too (first barrier, whale, rain, finish).
  // Use the same lighting and HDR target as the race.
  renderer.setRenderTarget(output.sceneMap);
  await renderer.compileAsync(scene, camera);
  await renderer.compileAsync(display.scene, display.camera);
  renderer.setRenderTarget(null);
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
    cabin.shell.visible = false;
    const track = r.track;
    if (track !== u.course.value) select(track);
    const garage = shot === 'garage';
    const pass = shot === 'pass' ? countdown : 0;
    const result = shot === 'result';
    // The classification is frozen at the stripe. The podium shot has its own
    // clear stretch of water, so no pier can pass between camera and pilot.
    const hero = result
      ? { ...r.racers[0], s: LENGTH + 49, x: 0, speed: 0, turbo: 0, height: 0, vx: 0, roll: 0, pitch: 0 }
      : pass
        ? { ...r.racers[0], s: r.racers[0].s + pass * 5.7, speed: 36, roll: 0, vx: 0, turbo: 0 }
        : r.racers[0];
    const s = hero.s,
      local = s % LAP;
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
    const storm = stormAt(s, track);
    u.t.value = t;
    u.distanceRun.value = s;
    u.velocity.value = clamp(hero.speed / 66, 0, 1);
    u.boost.value = hero.turbo;
    u.surge.value = garage || result || pass ? 0 : ease(hero.surge * 5.5);
    u.hit.value = result ? 0 : r.hit;
    u.storm.value = storm;
    u.after.value = ease((local - 2110) / 625) * (1 - ease((local - 3600) / 850));
    sun.color.setRGB(1, 0.59 - 0.28 * u.after.value, 0.31 + 0.11 * u.after.value);
    sun.intensity = 3.16 * (1 - 0.89 * storm);
    ambient.intensity = 1.18 - 0.53 * storm;
    scene.environmentIntensity = 1.13 - 0.27 * storm;
    kick.intensity = 1.07 + storm * 0.76;
    if (track === 3) {
      sun.color.setRGB(1, 0.32, 0.1);
      ambient.intensity = 1.6;
    } else if (track === 1 || track === 4) {
      sun.color.setRGB(1, 0.907, 0.74);
      sun.intensity = 3.63;
      ambient.intensity = 1.53;
    } else if (track === 2 || track === 5) {
      sun.color.setRGB(0.39, 0.66, 1);
      sun.intensity = 2.1;
      ambient.intensity = 0.93;
      kick.intensity = 1.53;
      scene.environmentIntensity = 1.33;
    }
    gate.update(track, s, hero.x, t, pass);
    for (const p of city.chunks) {
      const offset = Math.round((s - p.s) / LAP) * LAP;
      p.mesh.position.z = -offset;
      const gap = p.s + offset - s;
      p.mesh.visible = gap < (garage ? 770 : 720) && gap > (garage || result ? -710 : -213);
    }
    for (const b of city.blocks) {
      const offset = Math.round((s - b.s) / LAP) * LAP;
      b.mesh.position.z = -offset;
      const at = b.s + offset;
      b.mesh.visible =
        at < LENGTH && !garage && !result && at - s < 340 && at - s > -45 && !r.broken.includes(at);
    }
    if (track !== 0) whale.mesh.visible = false;
    goodies.root.visible = false;
    if (Math.abs(s - envS) > 351 || (result && envS !== s)) {
      fx.drops.visible = fx.spray.visible = false;
      environment(s);
      envS = s;
    }
    if (track === 0) {
      whale.update(local, t);
      if (whale.mesh.visible) whale.mesh.position.z -= s - local;
    }
    city.animate(s, t);
    if (shot === 'race') goodies.update(r, t, view >= 2);
    for (let i = r.racers.length; i < craft.length; i++) {
      craft[i].ship.visible = false;
      u.craft.value[i].w = 0;
    }
    for (const pilot of r.racers) {
      const boat = !pilot.id ? hero : pass ? { ...pilot, s: pilot.s + pass * 5.7 } : pilot;
      const { ship, update } = craft[boat.id];
      const a = yaw(boat.s, track);
      ship.visible = !boat.id || (!garage && !result && boat.s - s < 280 && boat.s - s > -36);
      position(boat, ship.position, track);
      const landing = landings[boat.id](t, boat.height, boat.vy, shot === 'race' && ship.visible);
      const touch = u.touch.value[boat.id];
      if (landing.landed) {
        touch.x = ship.position.x;
        touch.y = ship.position.z;
      }
      touch.z = landing.age;
      touch.w = landing.impulse;
      u.slip.value[boat.id].set(clamp(boat.speed / 66, 0, 1), clamp(boat.vx / 15, -1, 1), boat.turbo);
      const ripple =
        Math.sin(boat.s * 0.37 + t * 2.7 + boat.id) * 0.021 + Math.sin(boat.s * 0.087 + t * 2.06) * 0.037;
      ship.position.y += -0.062 + ripple + boat.turbo * 0.047 - landing.heave * 0.27;
      ship.scale.setScalar(result || garage ? 1 : size(boat));
      ship.rotation.set(
        boat.pitch + 0.017 * Math.sin(t * 2.16 + boat.s * 0.21) - landing.heave * 0.089,
        a -
          boat.vx * 0.0084 +
          (boat.spin > 0 && !result && (view < 2 || boat.id) ? Math.PI * 2 * ease(boat.spin / 0.64) : 0),
        boat.roll + 0.009 * Math.sin(t * 3.71 + boat.id),
        'YXZ',
      );
      u.craft.value[boat.id].set(
        ship.position.x,
        ship.position.z,
        ship.rotation.y,
        ship.visible ? (garage ? 0.19 : 1 - ease(boat.height * 0.53)) : 0,
      );
      const model = boat.id ? (boat.model ?? boat.id % 6) : r.hull;
      if (boat.paint && boat.id) craft[boat.id].rigs[model].shell.color.set(boat.paint);
      update(t, boat.turbo, model, boat.id ? ease(boat.surge * 5.5) : u.surge.value);
    }
    fx.update();
    fx.spray.visible = !garage && !result;
    fx.drops.visible = fx.drops.visible && (local < 1345 || local > 1640);
    const heading = yaw(s, track);
    position(hero, spot, track);
    const close = view === 1,
      bow = view >= 2;
    const shake = (0.023 * u.velocity.value + 0.049 * hero.turbo + 0.173 * u.hit.value) * (bow ? 0.4 : 1);
    rise = mix(rise, hero.height, 1 - Math.exp(-7.3 * dt));
    const range = (close ? 9.13 : 11.83) + narrow * 4.82 + 0.917 * hero.turbo + (size(hero) - 1) * 6;
    // Give the player a little more profile at the apex, with enough
    // clearance for bridge supports even on an outside line.
    const bank = ease((hero.height - 1.42) / 6) * clamp((14.6 - Math.abs(hero.x)) * 0.17, 0, 1);
    const lateral = hero.vx * 0.059 + bank * 2.85 * Math.tanh(hero.x * 0.163);
    const followAngle = heading + 0.024 * hero.roll - (yaw(s + 24, track) - heading) * 0.32;
    eye.set(
      spot.x + Math.sin(followAngle) * range - lateral,
      (close ? 2.287 : 4.15) + narrow * 1.41 + rise * 0.83 + (size(hero) - 1) * 2.8,
      spot.z + Math.cos(followAngle) * range,
    );
    aim.set(spot.x - Math.sin(heading) * 13, 1.16 + rise * 0.74, spot.z - Math.cos(heading) * 13);
    // On a portrait screen bias the line of sight toward the centre
    // of the gate while keeping the hull in the lower third.
    if (!garage && !result && !bow && !pass) aim.x -= hero.x * narrow * 0.29 * ease((s - LENGTH + 170) / 117);
    if (bow && !garage && !pass) {
      // TITAN's raised canopy extends through HYDRA's eye point.
      // Anchor the lens outside each windscreen even at full roll.
      if (r.hull % 3 === 2) eye.set(0, 1.79, -2.015);
      else eye.set(0, 1.425, -1.69);
      eye.multiplyScalar(size(hero)).applyQuaternion(player.ship.quaternion).add(player.ship.position);
      aim.set(0, -0.331, -19).applyQuaternion(player.ship.quaternion).add(eye);
    }
    eye.y += shake * Math.sin(t * 35) + 0.227 * Math.exp(-5.4 * (t - sprayTime)) * Math.sin(23 * (t - sprayTime));
    eye.x += shake * 0.61 * Math.sin(t * 55);
    const baseFov =
      (bow ? 79 : close ? 62 : 58) +
      u.velocity.value * 5.58 +
      hero.turbo * 11.54 +
      narrow * 8 +
      u.surge.value * 3.1 +
      (!bow ? 6 * narrow * ease((s - LENGTH + 170) / 117) : 0);
    const compactPreview = garage && !!hero.paint && camera.aspect <= 1 && h <= 680;
    if (transition < 1 || result) {
      const turn = angle + 0.34 + 0.202 * Math.sin(t * 0.27);
      const shortArc = Math.atan2(Math.sin(turn), Math.cos(turn));
      const a = heading + (result ? -2.57 + Math.sin(t * 0.35) * 0.41 : shortArc * (1 - transition));
      const ratio = camera.aspect;
      const widthFactor = mix(1.74, 0.52, ease((narrow - 0.18) * 1.37));
      const radius =
        (11.25 + narrow * 5.14 + (result ? 1.51 : 0) + (compactPreview ? 4.5 : 0)) *
        clamp(widthFactor / ratio, 1, 1.3);
      const tilt = 2.38 + narrow * 1.17 + 0.59 * Math.sin(t * 0.411 + 0.2);
      const q = result ? 0 : transition;
      eye.lerp(focus.set(spot.x + Math.sin(a) * radius, tilt, spot.z + Math.cos(a) * radius), 1 - q);
      aim.lerp(focus.set(spot.x, 0.56, spot.z), 1 - q);
      camera.fov = mix(38.1 + narrow * 24, baseFov, q);
    } else camera.fov = baseFov;
    if (pass) {
      // Hold the true finish order while a trackside shot follows the coast.
      const dir = hero.x > 3 ? -1 : 1;
      eye.set(
        spot.x + dir * (4.4 + pass * 4.25) * (1 - narrow * 0.5),
        2.28 + pass * 1.52,
        spot.z + 15.2 - pass * 1.32 + 4.8 * narrow,
      );
      aim.set(
        spot.x + narrow * 0.64 * (clamp(hero.x + 3.28, -14.5, 16.7) - 2.35 - hero.x),
        3.8 + 0.28 * pass,
        spot.z - 1.15,
      );
      camera.fov = 59 + narrow * 25;
    }
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.rotateZ(-hero.roll * (bow ? 0.68 : 0.22) - shake * 0.024 * Math.sin(t * 12));
    const off = result ? 1 : 1 - transition;
    // Leave room under the hull for the online line-up in portrait.
    const portraitOffset = compactPreview ? 0.31 : hero.paint && camera.aspect <= 1 ? 0.233 : -0.06;
    if (off > 0)
      camera.setViewOffset(w, h, -w * 0.16 * (1 - narrow) * off, h * portraitOffset * narrow * off, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    light.copy(u.sun.value).multiplyScalar(1000).add(camera.position).project(camera);
    u.orb.value.set(0.5 + 0.5 * light.x, 0.5 + 0.5 * light.y);
    u.flare.value = light.z < 1 ? (1 - storm) * (1 - ease((Math.abs(light.x) - 0.6) * 1.1)) : 0;
    water.reflect(renderer, scene, camera);

    renderer.setRenderTarget(output.sceneMap);
    renderer.render(scene, camera);
    if (view === 2 && transition === 1 && !result && !pass) {
      fill.intensity = ambient.intensity;
      key.color.copy(sun.color);
      key.intensity = sun.intensity;
      back.intensity = kick.intensity;
      cabinPass.environment = env.texture;
      cabin.update(camera, r, t);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(cabinPass, camera);
      renderer.autoClear = true;
    }
    output.draw();
  }
  return {
    frame,
    inspect(index: number, angle: number, tilt: number, t: number) {
      if (w !== canvas.clientWidth || h !== canvas.clientHeight || devicePixelRatio !== dpr) resize();
      u.boost.value = u.storm.value = u.velocity.value = u.flare.value = u.hit.value = 0;
      u.t.value = t;
      display.show(index, angle, tilt, t, w, h);
      renderer.setRenderTarget(output.sceneMap);
      renderer.render(display.scene, display.camera);
      output.draw();
    },
    impact,
    paint(color: string) {
      for (const rig of player.rigs) rig.shell.color.set(color);
      cabin.paint(color);
    },
    dispose() {
      for (const root of [scene, cabinPass])
        root.traverse((o) => {
          if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.LineSegments) {
            o.geometry.dispose();
            o.material.dispose();
          }
        });
      mats.forEach((m) => m.dispose());
      cabin.dispose();
      decals.forEach((m) => m.dispose());
      display.dispose();
      goodies.dispose();
      gate.dispose();
      for (const map of maps)
        if (map) {
          map.signs.dispose();
          map.material.dispose();
          for (const piece of [...map.chunks, ...map.blocks]) piece.mesh.geometry.dispose();
        }
      fx.fragments.dispose();
      water.target.dispose();
      sky.clouds.dispose();
      env.dispose();
      output.dispose();
      u.randomMap.value.dispose();
      renderer.dispose();
    },
  };
}
