import * as T from 'three';
import { type State, X, Y, colors, HZ } from './engine';
import { block } from './artPalette';
import { makeCity, makeFloor, palaceEnvironment } from './artCity';
import { floatModel, tau } from './artFloats';
import { revelers, type Shot } from './artRevelers';
import { address } from './labels';
import { outerDistrict } from './artDistrict';
import { Medallion } from './artSigns';

const { exp, cos, sin, atan2, abs, min, max } = Math;
function pdist(state: State, me: number, id: number) {
  return Math.hypot(X(id) - state.players[me].x, Y(id) - state.players[me].y);
}
function performer(id: number) {
  const float = floatModel(id, colors[id]);
  const node = new T.Group();
  node.add(float.root);
  const halo = new T.Mesh(
    new T.RingGeometry(3.42, 3.54, 64),
    new T.MeshBasicMaterial({ color: colors[id], transparent: true, opacity: 0.9 }),
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.045;
  node.add(halo);
  const ripple = new T.Mesh(
    new T.RingGeometry(1, 1.04, 72),
    new T.MeshBasicMaterial({
      color: colors[id],
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  ripple.position.y = 0.062;
  ripple.rotation.x = halo.rotation.x;
  node.add(ripple);
  return { node, float, halo, ripple, angle: 0, adjacent: 0 };
}

export class Scene {
  private renderer: T.WebGLRenderer;
  private world = new T.Scene();
  private hud = new T.Scene();
  private sky = palaceEnvironment();
  private cam = new T.PerspectiveCamera(42, 1, 0.25, 480);
  private reflected = new T.PerspectiveCamera();
  private orth = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 3);
  private image = new T.WebGLRenderTarget(1, 1);
  private floor = makeFloor(this.image.texture);
  private city = makeCity(this.world);
  private outer = outerDistrict(this.world);
  private actors: ReturnType<typeof performer>[] = [];
  private people = revelers(this.world);
  private icons = Array.from({ length: 31 }, () => new Medallion(this.hud));
  private points: { x: number; y: number; id: number; marker: boolean }[] = [];
  private goal = new T.Vector3();
  private lens = new T.Vector3();
  private ownership = new T.InstancedMesh(
    new T.RingGeometry(5.36, 5.61, 64).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.81, depthWrite: false }),
    25,
  );
  private spot = new T.PointLight(0xffbb60, 55, 14);
  private w = 1;
  private h = 1;
  private last = 0;
  private shot?: Shot;
  private tier = 1;
  private frames = 0;
  private elapsed = 0;
  private resolved = false;
  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.world.background = new T.Color('#21142d');
    this.world.fog = new T.FogExp2('#3a2854', 0.011);
    this.world.environment = this.sky;
    this.world.environmentIntensity = 1.28;
    const sun = new T.DirectionalLight('#ffe3af', 2.24);
    sun.position.set(6, 10, 5);
    const rim = new T.DirectionalLight('#789bff', 2.2);
    rim.position.set(-2, 3, -8);
    this.ownership.frustumCulled = false;
    this.world.add(
      this.ownership,
      this.floor,
      this.spot,
      sun,
      rim,
      new T.HemisphereLight('#b2c2ff', '#ff8061', 1.12),
    );
    this.orth.position.z = 1;
  }
  private fit(width: number, height: number) {
    const dpr = min(window.devicePixelRatio || 1, 2.0, Math.sqrt(2350000 / (width * height))) * this.tier;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.image.setSize(Math.ceil(width * 0.48 * this.tier), Math.ceil(height * 0.48 * this.tier));
    this.w = width;
    this.h = height;
    this.cam.aspect = width / height;
    this.orth.right = width;
    this.orth.bottom = -height;
    this.orth.updateProjectionMatrix();
  }
  private pixel(x: number, h: number, z: number) {
    const p = new T.Vector3(x, h, z).project(this.cam);
    return {
      x: (1 + p.x) * 0.5 * this.w,
      y: (1 - p.y) * 0.5 * this.h,
      visible: abs(p.x) < 1.001 && abs(p.y) < 1.001 && abs(p.z) < 1,
    };
  }
  project(x: number, y: number) {
    return this.pixel(x * block, 0, y * block);
  }
  pick(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) * this.w) / rect.width,
      y = ((clientY - rect.top) * this.h) / rect.height;
    let distance = Infinity,
      id = -1;
    for (const p of this.points) {
      const dx = x - p.x,
        dy = y - p.y;
      const d = Math.hypot(dx, dy);
      if (p.marker && (abs(dx) > (this.w < 600 ? 32 : 42) || abs(dy) > 20)) continue;
      if (d < distance) {
        distance = d;
        id = p.id;
      }
    }
    const limit =
      this.shot === 'map' ? max(33, min(this.w, this.h) * 0.14) : max(51, min(this.w, this.h) * 0.28);
    return distance < limit ? id : -1;
  }
  draw(state: State, me: number, time: number, view: Shot, focus: number) {
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight;
    if (!width || !height || !state.players[me] || this.renderer.getContext().isContextLost()) return;
    const t = time / 1000,
      dtime = min(0.12, max(0.001, t - this.last));
    const reset = view !== this.shot || width !== this.w || height !== this.h || t - this.last > 0.55;
    this.last = t;
    this.shot = view;
    if (reset || !this.resolved) {
      this.fit(width, height);
      this.resolved = true;
      this.elapsed = 0;
      this.frames = 0;
    } else if (view !== 'map' && this.tier > 0.64) {
      this.elapsed += dtime;
      // Do not penalise a single shader compile or a suspended tab.
      if (++this.frames === 75) {
        if (this.elapsed > 2.9) {
          this.tier *= 0.79;
          this.resolved = false;
        }
        this.elapsed = 0;
        this.frames = 0;
      }
    }
    const menu = view === 'menu',
      map = view === 'map',
      close = view === 'close',
      ar = width / height,
      compact = width < 610;
    const strength: number[] = [],
      positions: T.Vector3[] = [];
    for (const actor of this.actors) actor.node.visible = false;
    for (const p of state.players) {
      let a = this.actors[p.id];
      if (!a) {
        a = this.actors[p.id] = performer(p.id);
        this.world.add(a.node);
      }
      const x = menu ? 54 - p.id * 3.36 : p.x * block,
        z = menu ? 54 - p.id * 3.2 : p.y * block;
      const at = a.node.position,
        dx = x - at.x,
        dz = z - at.z;
      const snap = reset || Math.hypot(dx, dz) > block * 0.6;
      if (snap) {
        at.set(x, 0, z);
        a.angle = 0.31;
      } else at.lerp(new T.Vector3(x, 0, z), 1 - exp(-16 * dtime));
      if (!menu && !snap && Math.hypot(dx, dz) > 0.08) {
        const d = atan2(-dz, dx) - a.angle;
        a.angle += atan2(sin(d), cos(d)) * (1 - exp(-11 * dtime));
      }
      const elapsed = (state.tick - p.played) / HZ;
      const pulse = menu ? 0.9 + 0.1 * sin(1.38 * t) : max(0, 1 - elapsed / 2.5);
      const power = p.boost > state.tick;
      a.node.visible = !menu || p.id === 0 || (ar > 1 && p.id === 1);
      strength[p.id] = pulse;
      positions[p.id] = at;
      // Crossing processions share the same logical street. Separate their
      // suspended sculptures, while the actual path and range remain exact.
      const closeBy = menu ? [] : state.players.filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.27);
      const slot = closeBy.indexOf(p);
      const f = closeBy.length > 1 ? (slot * tau) / closeBy.length : 0;
      const side = closeBy.length > 1 ? (closeBy.length === 2 ? 2.75 : 3.34) : 0;
      a.adjacent = T.MathUtils.lerp(a.adjacent, side ? 1 : 0, snap ? 1 : 1 - exp(-10 * dtime));
      a.float.root.position.x = T.MathUtils.lerp(
        a.float.root.position.x,
        cos(f) * side,
        snap ? 1 : 1 - exp(-10 * dtime),
      );
      a.float.root.position.z = T.MathUtils.lerp(
        a.float.root.position.z,
        sin(f) * side,
        snap ? 1 : 1 - exp(-10 * dtime),
      );
      a.float.root.position.y =
        3.2 + (menu && p.id === 1 ? 1.02 : 0) + 0.21 * sin(t * 2.7 + p.id) + pulse * 0.29;
      a.float.root.rotation.set(
        0.035 * cos(t * 3),
        menu ? (p.id ? -1.19 : -0.34) + 0.18 * sin(t * 0.54) : a.angle,
        0.052 * sin(t * 2.7 + p.id) + (power ? 0.08 : 0),
      );
      a.float.root.scale.setScalar(
        (1 - 0.34 * a.adjacent) *
          (menu
            ? p.id
              ? 0.87
              : 1.04
            : map
              ? 1.52
              : close
                ? 1.07 + p.gear[2] * 0.078
                : (compact ? 1.68 : 1.28) + p.gear[2] * 0.078),
      );
      a.float.animate(t * (power ? 1.8 : 1), pulse);
      a.halo.visible = !menu;
      a.halo.scale.setScalar(p.id === me ? 1.22 : 1);
      a.ripple.visible = !menu && pulse > 0;
      a.ripple.scale.setScalar(2 + elapsed * 4.1);
      a.ripple.material.opacity = pulse;
    }
    const hero = positions[me];
    this.spot.position.copy(hero);
    this.spot.position.y = 1.18;
    this.spot.intensity = 29 + strength[me] * 21;
    // Keep the focus clear of input bars. At portrait widths both the first
    // theatre and the starting plaza remain visible and tappable.
    const center = 2 * block,
      vertical = ar < 0.89;
    const fullW = block * 4 + 28;
    const mapScale = map && height < 500 ? 0.64 : 1;
    const top = height < 500 ? 48 : 71,
      bottom = height < 500 ? 80 : compact ? 120 : 88;
    const tilt = menu ? (vertical ? 0.35 : 0.207) : map ? 1.563 : close ? 0.47 : 0.86;
    const aim = this.goal;
    let span: number;
    if (menu) {
      span = vertical ? 11 / ar : 15.8 / ar;
      span = max(span, 8.35);
      aim.set(center - (vertical ? 0 : span * ar * 0.208), 3.49 - (vertical ? 0.246 * span : 0), center);
    } else if (map) {
      span = max(fullW / (ar * mapScale), (fullW * height) / max(130, height - top - bottom));
      aim.set(center, 0, center + ((bottom - top) / height) * 0.5 * span);
    } else if (close) {
      span = max((vertical ? 13.5 : 21) / ar, 12.4);
      aim.set(hero.x, 2.52, hero.z + ((span * (bottom - top)) / height) * 0.52);
    } else {
      span = max((block * 2.43) / ar, block * 1.72);
      aim.set(hero.x, 0, hero.z + ((span * (bottom - top)) / height) * 0.51);
    }
    this.cam.aspect = ar * mapScale;
    this.cam.fov = map ? 14 : menu ? 37 : 38;
    this.cam.updateProjectionMatrix();
    const distance = span / (2 * Math.tan((this.cam.fov * tau) / 720));
    if (map) {
      this.cam.far = distance + 170;
      this.cam.updateProjectionMatrix();
    }
    this.lens.set(0, distance * sin(tilt), distance * cos(tilt)).add(aim);
    this.cam.position.copy(this.lens);
    this.cam.lookAt(aim);
    this.cam.updateMatrixWorld();
    this.world.fog!.color.set(map ? '#1a1730' : '#191731');
    (this.world.fog as T.FogExp2).density = map
      ? 0.00014
      : menu
        ? vertical
          ? 0.011
          : 0.022
        : 0.31 / distance;
    const radius = map ? 150 : menu ? 98 : close ? 91 : span * 0.72 * Math.hypot(1, ar);
    for (const lot of this.city.lots) {
      const ds = Math.hypot(lot.position.x - aim.x, lot.position.z - aim.z);
      lot.visible = ds < radius + 17;
      lot.scale.y = map
        ? 0.38
        : view === 'play'
          ? 0.72
          : close
            ? 1 - 0.76 * T.MathUtils.smoothstep(lot.position.z - hero.z, 3, 13)
            : 1;
    }
    this.outer.city.visible = menu || close;
    this.outer.banners.visible = menu;
    this.city.dots.visible = !map && !close;
    this.city.dots.scale.y = menu ? 1 : 0.72;
    this.city.dots.material.uniforms.f.value = this.canvas.height;
    this.people.update(state, view, t, aim.x, aim.z, radius, positions, strength);
    this.ownership.count = 0;
    for (const v of state.sites) {
      if (v.owner < 0) continue;
      this.ownership.setMatrixAt(
        this.ownership.count,
        new T.Matrix4().makeTranslation(X(v.id) * block, 0.036, Y(v.id) * block),
      );
      this.ownership.setColorAt(this.ownership.count++, new T.Color(colors[v.owner]));
    }
    this.ownership.instanceMatrix.needsUpdate = true;
    if (this.ownership.instanceColor) this.ownership.instanceColor.needsUpdate = true;
    const r = this.renderer;
    this.floor.material.uniforms.amount.value = map ? 0 : 1;
    this.floor.material.uniforms.clock.value = t;
    if (!map) {
      // Planar reflection before ribbons and badges. The reflected camera
      // looks up at the same pavement pixels in reverse vertical order.
      this.floor.visible = false;
      this.people.shadows.visible = false;
      this.reflected.copy(this.cam);
      this.reflected.position.y *= -1;
      this.reflected.lookAt(aim.x, -aim.y, aim.z);
      r.setRenderTarget(this.image);
      r.clear();
      r.render(this.world, this.reflected);
      this.floor.visible = true;
      this.people.shadows.visible = true;
    }
    r.setRenderTarget(null);
    r.clear();
    r.render(this.world, this.cam);
    this.points.length = 0;
    if (menu) return;
    for (const m of this.icons) m.sprite.visible = false;
    const widthTag = map
      ? min(88, max(44, (((block * height) / span) * 1.03) / mapScale))
      : compact
        ? 68
        : 86;
    const player = state.players[me];
    const short = height < 500;
    const occupied: { x: number; y: number }[] = [];
    const overlaps = (x: number, y: number) =>
      occupied.some((e) => abs(e.x - x) < widthTag * 0.85 && abs(e.y - y) < widthTag * 0.39);
    if (close) {
      const center = this.pixel(hero.x, 5.7, hero.z);
      occupied.push({ x: center.x, y: center.y - 18 });
    }
    for (const v of state.sites) {
      const a = this.project(X(v.id), Y(v.id));
      const selected = v.id === focus;
      let y = a.y + (map ? 8 : widthTag * 0.44),
        x = a.x;
      if (close) {
        const dx = X(v.id) - player.x,
          dy = Y(v.id) - player.y;
        if (!selected && Math.abs(dx) + Math.abs(dy) > 1.0001) continue;
        if (a.visible) this.points.push({ x: a.x, y: a.y, id: v.id, marker: false });
        // Off-screen street ends remain tappable on the corresponding edge.
        // Screen space never inverts when passing a square behind the camera.
        const edgeX = widthTag * 0.51,
          edgeY = top + 20,
          floor = height - bottom - (short ? 24 : 59);
        if (!a.visible) {
          x = width * 0.5 + dx * width;
          y = height * 0.5 + dy * height;
        }
        x = T.MathUtils.clamp(x, edgeX, width - edgeX);
        y = T.MathUtils.clamp(y, edgeY, floor);
        if (overlaps(x, y)) x += x < width * 0.5 ? widthTag : -widthTag;
        occupied.push({ x, y });
      } else {
        if (!a.visible) continue;
        this.points.push({ x: a.x, y: a.y, id: v.id, marker: false });
        if (!map && (y < top - 4 || y > height - bottom + 18)) continue;
        x = T.MathUtils.clamp(x, widthTag * 0.45, width - widthTag * 0.45);
      }
      this.icons[v.id].send(
        x,
        y,
        widthTag,
        selected ? colors[me] : v.owner < 0 ? '#ffd996' : colors[v.owner],
        v.kind,
        v.fans,
        selected,
        map || (selected && pdist(state, me, v.id) > 0.25) ? address(v) : '',
      );
      this.points.push({ x, y, id: v.id, marker: true });
    }
    for (const p of state.players) {
      const pos = positions[p.id];
      const shift = this.actors[p.id].float.root.position;
      const a = this.pixel(pos.x + shift.x, map ? 0 : 5.7, pos.z + shift.z);
      if (!a.visible) continue;
      const y = a.y - (map ? 11 : 18);
      if (!map && (y < top - 5 || y > height - bottom)) continue;
      let x = a.x;
      if (p.id !== me && overlaps(x, y)) x += x < width * 0.5 ? widthTag : -widthTag;
      if (!close || p.id !== me) occupied.push({ x, y });
      this.icons[25 + p.id].send(x, y, widthTag * 0.83, colors[p.id], 'player', p.crowd, false);
    }
    r.clearDepth();
    r.render(this.hud, this.orth);
  }
  dispose() {
    const seen = new Set<T.Material>();
    for (const scene of [this.world, this.hud])
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite)) return;
        if (o instanceof T.InstancedMesh) o.dispose();
        if (!(o instanceof T.Sprite)) o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (seen.has(m)) continue;
          seen.add(m);
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
    this.floor.material.uniforms.pave.value.dispose();
    this.image.dispose();
    this.sky.dispose();
    this.renderer.dispose();
  }
}
