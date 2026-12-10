import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { asset } from "./asset.js";
import { ENEMY_INFO, ACTION_NAMES } from "./engine.js";
import "./board.css";

const SVG = "http://www.w3.org/2000/svg";
const models = {
  lida: "lida",
  dora: "dora",
  ilya: "ilya",
  rook: "watcher",
  bishop: "shear",
  knight: "hook",
  boss: "ice",
};
const labels = {
  lida: ["Лида", "Lida"],
  rook: ["Сваебой", "Pile driver"],
  bishop: ["Косой разлом", "Ice shear"],
  knight: ["Подъёмный крюк", "Swing hook"],
  boss: ["Ледяной колокол", "Ice bell"],
  clear: ["Лёд", "Ice"],
  water: ["Полынья", "Open water"],
  exit: ["Выход", "Exit"],
  dark: ["Погасший фонарь", "Unlit lamp"],
  lit: ["Зажжённый фонарь", "Lit lamp"],
  move: ["Ход", "Move"],
  pass: ["Переправа", "Cross"],
  ring: ["Звон", "Ring"],
  strike: ["Удар", "Strike"],
  wait: ["Ждать", "Wait"],
  stunned: ["Заглушён", "Silenced"],
  threat1: ["Удар после вашего хода", "Strikes after your move"],
  threat2: ["Удар через два хода", "Strikes in two moves"],
  threat3: ["Удар через три хода", "Strikes in three moves"],
  blocked: ["Остановлен", "Stopped"],
  board: ["Ледовая переправа", "Ice crossing"],
  relay: ["Передать сигнал", "Relay signal"],
  extra: ["Береговая страховка", "Shore line"],
  dora: ["Дора", "Dora"],
  ilya: ["Илья", "Ilya"],
};
const tr = (k, lang) => (labels[k] || [k, k])[lang === "en" ? 1 : 0];
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const key = (p) => `${p[0]},${p[1]}`;
const notation = (p, size) => `${String.fromCharCode(65 + p[0])}${size - p[1]}`;
// The shore crew stands on a moored float in an already impassable edge cell.
// This keeps the supporting figure visible without inventing a movable blocker.
function shoreCrew(state) {
  if (state.index < 4 || !state.ally) return null;
  const pos = state.walls
    .filter(
      ([x, y]) =>
        x === 0 || y === 0 || x === state.size - 1 || y === state.size - 1,
    )
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return pos
    ? { id: "shore", kind: state.ally === "cloth" ? "dora" : "ilya", pos }
    : null;
}
function figures(state) {
  const shore = shoreCrew(state);
  return [
    { id: "hero", kind: "lida", pos: state.hero },
    ...state.enemies,
    ...(shore ? [shore] : []),
  ];
}
function el(tag, cls, parent) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (parent) parent.append(node);
  return node;
}
function svg(tag, attrs, parent) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.append(node);
  return node;
}
function dice(seed) {
  let value = seed;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

// A separate engraved plate stays fixed as the tactical overlays change. Its marks
// distinguish the black water from traversable ice even in a grayscale capture.
function engrave(plate, state) {
  const n = state.size;
  const walls = new Set(state.walls.map(key));
  const rand = dice((state.index + 1) * 1973);
  plate.replaceChildren();
  plate.setAttribute("viewBox", `0 0 ${n * 100} ${n * 100}`);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const group = svg(
        "g",
        { transform: `translate(${x * 100} ${y * 100})` },
        plate,
      );
      const water = walls.has(key([x, y]));
      const pale = (x + y) % 2 === 0;
      svg(
        "rect",
        {
          width: 100,
          height: 100,
          fill: water ? "#182e3b" : pale ? "#73908e" : "#587678",
        },
        group,
      );
      const strokes = [];
      if (water) {
        for (let j = 0; j < 10; j++) {
          const sy = Math.round(6 + j * 9 + rand() * 2),
            start = Math.round(rand() * 20);
          strokes.push(`M${start} ${sy} q12 -4 23 -1 t26 -1 m5 0 q10 -3 20 -1`);
        }
        if (rand() > 0.36)
          svg(
            "path",
            {
              d: "M11 68 23 62 37 63 32 67 19 70z M68 26 74 21 86 22 80 25z",
              fill: "#8aa29a",
              opacity: ".6",
            },
            group,
          );
      } else {
        for (let j = 0; j < 27; j++) {
          const sx = 2 + rand() * 93,
            sy = 4 + rand() * 92;
          const len = Math.min(5 + rand() * 17, 97 - sx);
          strokes.push(
            `M${sx.toFixed(1)} ${sy.toFixed(1)} l${len.toFixed(1)} ${(-len * 0.34).toFixed(1)}`,
          );
        }
        if (rand() > 0.6) {
          const a = 20 + rand() * 55;
          svg(
            "path",
            {
              d: `M0 ${a} l18 -4 9 2 11 -7 -8 8 -11 -1z`,
              fill: "#c1d0b8",
              opacity: ".47",
            },
            group,
          );
        }
      }
      svg(
        "path",
        {
          d: strokes.join(" "),
          fill: "none",
          stroke: water ? "#668384" : "#cfdbc4",
          "stroke-width": water ? 1.45 : 0.72,
          opacity: water ? 0.53 : 0.4,
        },
        group,
      );
      svg(
        "path",
        {
          d: "M0 100V0H100",
          fill: "none",
          stroke: "#c3cfb5",
          "stroke-width": 1.4,
          opacity: ".5",
        },
        group,
      );
      svg(
        "path",
        {
          d: "M100 0V100H0",
          fill: "none",
          stroke: "#243f44",
          "stroke-width": 1.8,
          opacity: ".82",
        },
        group,
      );
    }
}

const iconPaths = {
  // Lamp brass and glazing, gate ladder, and an open water channel are separate signs.
  lamp: "M-8 -8 L-5 -12 H5 L8 -8 Z M-6 -6 H6 L5 5 H-5 Z M-7 7 H7 M-3 -13 Q-3 -18 0 -18 Q3 -18 3 -13",
  exit: "M-9 12 V-14 L12 -11 0 -3 -9 -5 M-15 13 H-2 M-18 17 H2",
  brake:
    "M-18 9 L-14 3 H13 L18 9 Z M-12 0 L6 -12 9 -9 -6 0 M-7 12 L-3 9 M1 12 L5 9 M9 12 L13 9",
  move: "M0 -4 4 0 0 4 -4 0Z",
  pass: "M-7 1 Q-2 -7 2 -1 T8 -3 M-7 6 Q-2 -2 2 4 T8 2",
  ring: "M-4 5 L-3 -3 Q-2 -9 2 -7 Q5 -6 5 -2 L7 4 Z M0 7 Q2 9 4 6",
  strike: "M-8 7 L3 -5 M-1 -8 L7 -1 10 -4 2 -11Z",
  wait: "M-4 -5 v11 M3 -5 v11",
  lida: "M-8 11 Q-7 1 -3 -1 Q-8 -7 -4 -13 Q2 -19 6 -12 Q9 -7 4 -2 L9 10 Z M10 7V0 H16 V7Z",
  rook: "M-12 10 H12 M-8 9V-10 H7V7 M-9 -10V-15 H-4 V-11 H0V-15H5V-10",
  bishop: "M-10 10 H10 M-5 7 Q-9 -1 0 -15 Q9 -6 6 1 L0 7Z M0 -5L5 -12",
  knight: "M-11 11 H10 M1 5 L4 -3 -4 0 -10 -4 -3 -12 4 -14 11 -8 9 5Z",
  boss: "M-13 7 Q-8 3 -8 -4 Q-8 -12 0 -13 Q8 -12 8 -4 Q8 3 13 7 Z M-4 10Q0 15 4 10 M0 -19 V-14",
};
function inkIcon(parent, kind, x, y, cls, scale = 1) {
  return svg(
    "path",
    {
      d: iconPaths[kind],
      transform: `translate(${x} ${y}) scale(${scale})`,
      class: cls,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
    parent,
  );
}
function chart(markings, state, intents) {
  const size = state.size;
  markings.setAttribute("viewBox", `0 0 ${size * 100} ${size * 100}`);
  markings.replaceChildren();
  const treated = new Map();
  const shore = shoreCrew(state);
  if (shore) {
    const [x, y] = shore.pos;
    const dock = svg(
      "g",
      {
        transform: `translate(${x * 100 + 50} ${y * 100 + 62})`,
        class: "bb-mooring",
      },
      markings,
    );
    svg(
      "path",
      {
        d: "M-40 7 Q-43 0 -35 -8 Q-9 -18 23 -10 Q34 -7 42 0 Q28 13 0 15 Q-28 15 -40 7Z",
      },
      dock,
    );
    svg(
      "path",
      { d: "M-35 0 Q0 -11 32 -3 M-32 6 Q-2 -2 29 1", fill: "none" },
      dock,
    );
  }
  for (const intent of intents) {
    if (intent.stunned) continue;
    // Draw rays only between consecutive cells of one direction; the hook uses
    // a suspended curve between its endpoints. Never join two cells on opposite sides of its source.
    const rays = new Map();
    const [sx, sy] = intent.from;
    for (const cell of intent.cells) {
      const dx = cell[0] - sx,
        dy = cell[1] - sy;
      if (!dx && !dy) continue;
      const dir = `${Math.sign(dx)},${Math.sign(dy)},${Math.abs(dx) === Math.abs(dy) ? "d" : dx && dy ? key(cell) : "a"}`;
      if (!rays.has(dir) || Math.hypot(dx, dy) > rays.get(dir).length)
        rays.set(dir, { cell, length: Math.hypot(dx, dy) });
      if (!treated.has(key(cell)) || treated.get(key(cell)) > intent.in)
        treated.set(key(cell), intent.in);
    }
    const ox = sx * 100 + 50,
      oy = sy * 100 + 50;
    for (const { cell } of rays.values()) {
      const ex = cell[0] * 100 + 50,
        ey = cell[1] * 100 + 50;
      const dx = ex - ox,
        dy = ey - oy;
      const jump = intent.kind === "knight" && dx && dy;
      const d = jump
        ? `M${ox} ${oy} Q${ox + dx * 0.7 + dy * 0.1} ${oy + dy * 0.4 - dx * 0.1} ${ex} ${ey}`
        : `M${ox} ${oy} L${ex} ${ey}`;
      svg(
        "path",
        {
          d,
          class: `bb-ray bb-ray-${intent.in}${jump ? " bb-jump" : ""}`,
          fill: "none",
        },
        markings,
      );
      if (!jump) {
        const distance = Math.hypot(dx, dy),
          ux = dx / distance,
          uy = dy / distance;
        const tipX = ex - ux * 12,
          tipY = ey - uy * 12;
        svg(
          "path",
          {
            d: `M${tipX - ux * 6 + uy * 3} ${tipY - uy * 6 - ux * 3} L${tipX} ${tipY} L${tipX - ux * 6 - uy * 3} ${tipY - uy * 6 + ux * 3}`,
            class: "bb-ray-tip",
            fill: "none",
          },
          markings,
        );
      }
    }
    svg(
      "circle",
      { cx: ox, cy: oy, r: 8, class: `bb-origin bb-origin-${intent.in}` },
      markings,
    );
  }
  for (const [cell, when] of treated) {
    const [x, y] = cell.split(",").map(Number);
    const group = svg(
      "g",
      {
        transform: `translate(${x * 100 + 83} ${y * 100 + 82})`,
        class: `bb-danger bb-danger-${when}`,
      },
      markings,
    );
    svg("path", { d: "M-10 8 -5 -9 H5 L10 8 Z" }, group);
    svg(
      "text",
      { x: 0, y: 5.3, class: "bb-strike-count", "text-anchor": "middle" },
      group,
    ).textContent = String(when);
  }
  for (const sig of state.signals) {
    const [x, y] = sig.pos,
      cx = x * 100 + 50,
      cy = y * 100 + 50;
    svg(
      "circle",
      {
        cx,
        cy,
        r: sig.active ? 21 : 18,
        class: sig.lit ? "bb-lamp-ground lit" : "bb-lamp-ground",
      },
      markings,
    );
    inkIcon(
      markings,
      "lamp",
      cx,
      cy + 3,
      sig.lit ? "bb-lamp lit" : "bb-lamp",
      sig.active ? 1.12 : 0.9,
    );
  }
  if (state.plate) {
    const [x, y] = state.plate;
    inkIcon(
      markings,
      "brake",
      x * 100 + 50,
      y * 100 + 50,
      state.held ? "bb-brake held" : "bb-brake",
      1.45,
    );
  }
  if (state.exit) {
    const [x, y] = state.exit,
      cx = x * 100 + 50,
      cy = y * 100 + 50;
    inkIcon(markings, "exit", cx, cy, "bb-portal", 1.22);
  }
}
const pieceCache = new Map();
const loader = new GLTFLoader();
function pieceScene(filename) {
  if (!pieceCache.has(filename)) {
    const promise = loader.loadAsync(asset(`pieces/${filename}.glb`));
    pieceCache.set(filename, promise);
  }
  return pieceCache.get(filename);
}
function miniatureScene(surface, onReady) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
  } catch {
    return null;
  }
  const canvas = renderer.domElement;
  canvas.className = "bb-canvas";
  canvas.setAttribute("aria-hidden", "true");
  surface.append(canvas);
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.21;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 80);
  camera.position.set(0, 14, 13);
  camera.lookAt(0, 0, 0);
  const sine = 14 / Math.hypot(14, 13);
  scene.add(new THREE.HemisphereLight(0xffeed3, 0x6993a3, 1.85));
  const sun = new THREE.DirectionalLight(0xffdeb1, 3.2);
  sun.position.set(-5, 9, 7);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbde9ef, 1.7);
  rim.position.set(4, 4, -5);
  scene.add(rim);
  const actors = new Map();
  let frame = 0,
    dead = false,
    contextLost = false,
    n = 6,
    ratio = 0.9,
    view = null,
    forceFinish = false,
    previousFrame = 0;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const floorShadow = document.createElement("canvas");
  floorShadow.width = floorShadow.height = 64;
  const paint = floorShadow.getContext("2d");
  const shade = paint.createRadialGradient(32, 32, 1, 32, 32, 32);
  shade.addColorStop(0, "rgba(8,21,24,0.82)");
  shade.addColorStop(0.47, "rgba(8,24,28,.50)");
  shade.addColorStop(1, "rgba(8,24,28,0)");
  paint.fillStyle = shade;
  paint.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(floorShadow);
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 2,
  });
  function world(p) {
    return [p[0] + 0.5 - n / 2, ((p[1] + 0.5 - n / 2 + 0.24) * ratio) / sine];
  }
  function draw(now) {
    frame = 0;
    if (dead || contextLost) return;
    const dt = Math.min(0.09, Math.max(0, (now - previousFrame) / 1000));
    previousFrame = now;
    let moving = false;
    for (const actor of actors.values()) {
      const span = actor.animation === "move" ? 410 : 500;
      const t =
        forceFinish || reduce ? 1 : Math.min(1, (now - actor.start) / span);
      const ease = t * t * (3 - 2 * t),
        pulse = Math.sin(Math.PI * t),
        [ax, az] = world(actor.from),
        [bx, bz] = world(actor.to);
      actor.group.position.set(ax + (bx - ax) * ease, 0, az + (bz - az) * ease);
      const body = actor.body;
      if (actor.mixer && !reduce) actor.mixer.update(dt);
      if (body) {
        const stepping = actor.animation === "move";
        const edgeClearance =
          actor.from[1] === 0 || actor.to[1] === 0 ? 0.045 : 0.085;
        body.position.y = stepping ? edgeClearance * pulse : 0;
        body.rotation.z =
          actor.animation === "hit"
            ? Math.sin(t * 5 * Math.PI) * pulse * 0.18
            : stepping
              ? Math.sin(t * 2 * Math.PI) * pulse * 0.075
              : 0;
        body.rotation.x = actor.animation === "ring" ? -0.17 * pulse : 0;
        body.rotation.y = actor.heading;
      }
      if (t < 1 || actor.clip?.isRunning()) moving = true;
    }
    renderer.render(scene, camera);
    if (moving) frame = requestAnimationFrame(draw);
  }
  function redraw() {
    if (!dead && !frame && !contextLost) frame = requestAnimationFrame(draw);
  }
  function resize() {
    if (dead) return;
    const w = surface.clientWidth,
      h = surface.clientHeight;
    if (!w || !h) return;
    ratio = h / w;
    camera.left = -n / 2;
    camera.right = n / 2;
    camera.top = (n * ratio) / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    redraw();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(surface);
  function add(id, kind, pos) {
    const group = new THREE.Group(),
      shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.z = 0.02;
    shadow.scale.set(0.78, 0.68, 1);
    group.add(shadow);
    shadow.visible = false;
    scene.add(group);
    const actor = {
      id,
      kind,
      group,
      body: null,
      from: pos,
      to: pos,
      start: 0,
      heading: -0.21,
      animation: "rest",
    };
    actors.set(id, actor);
    pieceScene(models[kind] || kind)
      .then(({ scene: source, animations }) => {
        if (dead || actors.get(id) !== actor) return;
        const model = source.clone(true);
        const rect = new THREE.Box3().setFromObject(model),
          bounds = rect.getSize(new THREE.Vector3()),
          center = rect.getCenter(new THREE.Vector3());
        const scale = Math.min(
          0.8 / Math.max(bounds.x, bounds.z, 0.01),
          0.91 / Math.max(bounds.y, 0.01),
        );
        const holder = new THREE.Group();
        model.scale.multiplyScalar(scale);
        model.position.set(
          -center.x * scale,
          -rect.min.y * scale,
          -center.z * scale,
        );
        holder.add(model);
        group.add(holder);
        actor.body = holder;
        shadow.visible = true;
        actor.mixer = new THREE.AnimationMixer(model);
        actor.clips = Object.fromEntries(
          animations.map((clip) => [clip.name, clip]),
        );
        playClip(actor, "idle");
        onReady(id, true);
        redraw();
      })
      .catch(() => {
        if (!dead) onReady(id, false);
      });
    return actor;
  }
  function playClip(a, name) {
    if (!a.clips?.[name] || reduce) return;
    a.clip?.stop();
    a.clip = a.mixer.clipAction(a.clips[name]);
    a.clip.reset().setLoop(THREE.LoopOnce, 1).play();
  }
  function update(next) {
    const last = view;
    view = next;
    n = view.state.size;
    const s = view.state;
    const pieces = figures(s);
    const keep = new Set(pieces.map((p) => p.id));
    for (const [id, a] of actors)
      if (!keep.has(id)) {
        scene.remove(a.group);
        actors.delete(id);
      }
    for (const { id, kind, pos } of pieces) {
      const a = actors.get(id) || add(id, kind, pos);
      if (!same(a.to, pos)) {
        const dx = pos[0] - a.to[0],
          dy = pos[1] - a.to[1];
        a.heading = dx ? Math.sign(dx) * 0.68 : dy < 0 ? -0.32 : 0.18;
        a.from = a.to;
        a.to = pos;
        a.start = performance.now();
        a.animation = "move";
        playClip(a, "stride");
      } else if (
        last &&
        s.turn !== last.state.turn &&
        (id === "hero" ||
          (id === "shore" && view.lastAction?.kind === "pass") ||
          same(pos, view.lastAction?.to))
      ) {
        a.from = a.to;
        a.start = performance.now();
        a.animation =
          (id === "hero" && s.hp >= last.state.hp) || id === "shore"
            ? "ring"
            : "hit";
        playClip(a, a.animation === "hit" ? "flinch" : "signal");
      }
    }
    forceFinish = false;
    resize();
  }
  const lost = (e) => {
    e.preventDefault();
    contextLost = true;
    for (const id of actors.keys()) onReady(id, false);
  };
  const restored = () => {
    contextLost = false;
    for (const [id, a] of actors) onReady(id, !!a.body);
    resize();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  return {
    update,
    finish() {
      forceFinish = true;
      redraw();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      actors.clear();
      scene.clear();
      shadowTex.dispose();
      shadowMat.dispose();
      shadowGeo.dispose();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

function impact(surface, cell, kind, size) {
  const mark = el("span", `bb-impact ${kind}`, surface);
  mark.style.left = `${((cell[0] + 0.5) * 100) / size}%`;
  mark.style.top = `${((cell[1] + 0.5) * 100) / size}%`;
  mark.addEventListener("animationend", () => mark.remove(), { once: true });
  setTimeout(() => mark.remove(), 850);
}

export function mountBoard(container, onCell) {
  const wrap = el("div", "bb-frame");
  container.replaceChildren(wrap);
  const files = el("div", "bb-files", wrap),
    ranks = el("div", "bb-ranks", wrap);
  const surface = el("div", "bb-field", wrap);
  const plate = svg(
    "svg",
    { "aria-hidden": "true", class: "bb-plate", preserveAspectRatio: "none" },
    surface,
  );
  const markings = svg(
    "svg",
    { "aria-hidden": "true", class: "bb-chart", preserveAspectRatio: "none" },
    surface,
  );
  const targets = svg(
    "svg",
    { "aria-hidden": "true", class: "bb-targets", preserveAspectRatio: "none" },
    surface,
  );
  const grid = el("div", "bb-grid", surface);
  grid.setAttribute("role", "grid");
  const sprites = el("div", "bb-sprites", surface);
  sprites.setAttribute("aria-hidden", "true");
  const captions = el("div", "bb-captions", surface);
  captions.setAttribute("aria-hidden", "true");
  const detail = el("div", "bb-detail", wrap);
  const where = el("b", "bb-detail-coord", detail),
    what = el("span", "bb-detail-text", detail);
  const companion = el("div", "bb-companion", wrap);
  const allyPic = el("img", "", companion),
    allyName = el("span", "", companion);
  allyPic.alt = "";
  const ready = new Set(),
    spriteNodes = new Map(),
    buttons = [];
  let view = null,
    oldPlate = "",
    focusPos = null,
    pointer = null;
  const figureRoom = miniatureScene(surface, (id, loaded) => {
    if (loaded) ready.add(id);
    else ready.delete(id);
    spriteNodes.get(id)?.classList.toggle("bb-real", loaded);
  });
  function dataAt(pos) {
    const { state, intents, actions, mode, lang } = view;
    const enemy = state.enemies.find((e) => same(pos, e.pos));
    const mine = state.signals.findIndex((sig) => same(sig.pos, pos));
    const threat = intents
      .filter((i) => !i.stunned && i.cells.some((p) => same(pos, p)))
      .sort((a, b) => a.in - b.in)[0];
    const source = intents.find((i) => enemy && i.id === enemy.id);
    const parts = [];
    if (same(pos, state.hero)) parts.push(tr("lida", lang));
    if (enemy) parts.push(ENEMY_INFO[enemy.kind].name[lang]);
    const shore = shoreCrew(state);
    if (shore && same(shore.pos, pos))
      parts.push(
        `${tr(shore.kind, lang)} · ${tr("extra", lang).toLocaleLowerCase()}`,
      );
    if (source)
      parts.push(
        source.stunned ? tr("stunned", lang) : tr("threat" + source.in, lang),
      );
    if (mine >= 0) {
      const sig = state.signals[mine];
      parts.push(`${tr(sig.lit ? "lit" : "dark", lang)} ${mine + 1}`);
    }
    if (same(pos, state.plate))
      parts.push(lang === "en" ? "Brake plate" : "Тормозная плита");
    if (same(pos, state.exit)) parts.push(tr("exit", lang));
    if (state.walls.some((p) => same(pos, p))) parts.push(tr("water", lang));
    if (threat && threat.id !== source?.id)
      parts.push(
        `${ENEMY_INFO[threat.kind].name[lang]} · ${tr("threat" + threat.in, lang).toLocaleLowerCase()}`,
      );
    if (!parts.length) parts.push(tr("clear", lang));
    if (actions.some((a) => a.kind === mode && same(a.to, pos)))
      parts.push(ACTION_NAMES[mode]?.[lang] || tr(mode, lang));
    return parts.join(" · ");
  }
  function showDetails() {
    if (!view) return;
    const pos = pointer || focusPos || view.reveal || view.state.hero;
    where.textContent = notation(pos, view.state.size);
    what.textContent = dataAt(pos);
  }
  function cells(n) {
    grid.replaceChildren();
    ranks.replaceChildren();
    files.replaceChildren();
    buttons.length = 0;
    for (let i = 0; i < n; i++) {
      el("span", "", files).textContent = String.fromCharCode(65 + i);
      el("span", "", ranks).textContent = n - i;
    }
    grid.style.setProperty("--board-size", n);
    for (let y = 0; y < n; y++) {
      const row = el("div", "bb-row", grid);
      row.setAttribute("role", "row");
      for (let x = 0; x < n; x++) {
        const pos = [x, y],
          b = el("button", "bb-cell", row);
        b.type = "button";
        b.dataset.cell = notation(pos, n).toLowerCase();
        b.dataset.x = x;
        b.dataset.y = y;
        b.tabIndex = -1;
        b.setAttribute("role", "gridcell");
        buttons.push(b);
        b.addEventListener("click", () => onCell(x, y));
        b.addEventListener("pointerenter", () => {
          pointer = pos;
          showDetails();
        });
        b.addEventListener("focus", () => {
          focusPos = pos;
          for (const btn of buttons) btn.tabIndex = btn === b ? 0 : -1;
          showDetails();
        });
        b.addEventListener("keydown", (evt) => {
          const offset = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }[evt.key];
          if (!offset) return;
          evt.preventDefault();
          pointer = null;
          const tx = Math.max(0, Math.min(n - 1, x + offset[0])),
            ty = Math.max(0, Math.min(n - 1, y + offset[1]));
          buttons[ty * n + tx].focus();
        });
      }
    }
  }
  surface.addEventListener("pointerleave", () => {
    pointer = null;
    showDetails();
  });
  function positions() {
    const { state, mode, actions, lang, intents } = view,
      n = state.size;
    const active = new Set(
      actions.filter((a) => a.kind === mode).map((a) => key(a.to)),
    );
    targets.replaceChildren();
    targets.setAttribute("viewBox", `0 0 ${n * 100} ${n * 100}`);
    captions.replaceChildren();
    for (const action of actions) {
      if (action.kind !== mode) continue;
      const [x, y] = action.to,
        cx = x * 100 + 50,
        cy = y * 100 + 50;
      const group = svg(
        "g",
        {
          transform: `translate(${cx} ${cy})`,
          class: `bb-choice bb-action-${mode}`,
        },
        targets,
      );
      svg(
        "path",
        {
          d: "M-40 -26 V-40 H-26 M26 -40 H40 V-26 M40 26 V40 H26 M-26 40 H-40 V26",
          class: "bb-corner",
        },
        group,
      );
      // Offset the operable marker from lamps, figures, flag and danger ticks.
      svg("circle", { cx: -30, cy: 29, r: 9.2, class: "bb-choice-dot" }, group);
      inkIcon(
        group,
        mode,
        -30,
        29,
        "bb-choice-ink",
        mode === "move" ? 1.1 : 0.7,
      );
    }
    function tag(text, pos, cls) {
      const span = el("span", `bb-tag ${cls}`, captions);
      span.textContent = text;
      span.style.left = `${(pos[0] * 100) / n}%`;
      span.style.top = `${(pos[1] * 100) / n}%`;
    }
    state.signals.forEach((s, i) =>
      tag(
        s.lit ? "✓" : `${i + 1}`,
        s.pos,
        `bb-lamp-number ${s.lit ? "burning" : s.active ? "next" : "locked"}`,
      ),
    );
    for (const enemy of state.enemies) {
      const it = intents.find((i) => i.id === enemy.id);
      if (it)
        tag(
          it.stunned ? "Ⅱ" : `${it.in}`,
          enemy.pos,
          `bb-clock ${it.stunned ? "muted" : it.in === 1 ? "urgent" : "soon"}`,
        );
    }
    const living = figures(state);
    const ids = new Set(living.map((o) => o.id));
    for (const [id, node] of spriteNodes)
      if (!ids.has(id)) {
        node.remove();
        spriteNodes.delete(id);
        ready.delete(id);
      }
    for (const { id, kind, pos } of living) {
      let spr = spriteNodes.get(id);
      if (!spr) {
        spr = el("div", "bb-sprite", sprites);
        spriteNodes.set(id, spr);
        const silhouette = svg(
          "svg",
          { viewBox: "-21 -23 42 46", class: "bb-symbol" },
          spr,
        );
        inkIcon(
          silhouette,
          iconPaths[kind] ? kind : "lida",
          0,
          0,
          "bb-symbol-ink",
        );
        const stamp = el("img", "bb-stamp", spr);
        stamp.alt = "";
        stamp.hidden = true;
        stamp.onload = () => {
          stamp.hidden = false;
          silhouette.style.display = "none";
        };
        stamp.src = asset(`pieces/${models[kind]}.png`);
      }
      spr.style.left = `${(pos[0] * 100) / n}%`;
      spr.style.top = `${(pos[1] * 100) / n}%`;
      spr.classList.toggle("bb-real", ready.has(id));
    }
    buttons.forEach((b, i) => {
      const pos = [i % n, Math.floor(i / n)],
        title = `${notation(pos, n)} · ${dataAt(pos)}`;
      b.setAttribute("aria-label", title);
      b.title = title;
      b.dataset.legal = String(active.has(key(pos)));
      b.dataset.hero = String(same(pos, state.hero));
      b.tabIndex = same(pos, focusPos || state.hero) ? 0 : -1;
    });
    const available = state.index >= 4 && !!state.ally;
    companion.hidden = !available;
    if (available) {
      const who = state.ally === "cloth" ? "dora" : "ilya";
      if (allyPic.dataset.who !== who) {
        allyPic.dataset.who = who;
        allyPic.src = asset(`pieces/${who}.png`);
      }
      allyName.textContent = `${tr(who, lang)} · ${tr("extra", lang).toLocaleLowerCase()}`;
    }
  }
  function update(next) {
    const prev = view;
    view = next;
    const s = view.state,
      n = s.size;
    if (!buttons.length || buttons.length !== n * n) cells(n);
    if (prev?.state.index !== s.index) {
      focusPos = null;
      pointer = null;
    }
    grid.setAttribute("aria-label", tr("board", view.lang));
    surface.style.setProperty("--bb-n", n);
    const signature = `${s.index}:${s.walls.map(key).join("|")}`;
    if (signature !== oldPlate) {
      engrave(plate, s);
      oldPlate = signature;
    }
    chart(markings, s, view.intents);
    positions();
    showDetails();
    figureRoom?.update(view);
    if (prev && prev.state.index === s.index && prev.state.turn !== s.turn) {
      const action = view.lastAction;
      if (action?.to && ["ring", "pass", "strike"].includes(action.kind))
        impact(surface, action.to, action.kind, n);
      if (s.hp < prev.state.hp) impact(surface, s.hero, "hit", n);
      const newLamp = s.signals.find(
        (lamp, i) => lamp.lit && !prev.state.signals[i]?.lit,
      );
      if (newLamp) impact(surface, newLamp.pos, "light", n);
    }
  }
  return {
    update,
    destroy() {
      figureRoom?.destroy();
      wrap.remove();
    },
  };
}
