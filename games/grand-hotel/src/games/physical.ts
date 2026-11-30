import type { Arena, GameId, GameModule, GamePlayer, HotelInput } from '../types';
import {
  baseArena,
  clamp,
  COLORS,
  dist,
  eliminate,
  emit,
  entity,
  move,
  publicArena,
  random,
  spreadPlayers,
} from '../game-utils';

const TAU = Math.PI * 2;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const living = (a: Arena, id: string) =>
  a.complete || a.elapsed >= a.duration ? undefined : a.players.find((p) => p.id === id && p.alive);
const data = <T>(a: Arena): T => a.data as unknown as T;
const install = <T extends object>(a: Arena, value: T) => {
  a.data = value as unknown as Record<string, unknown>;
};
const playerData = <T>(p: GamePlayer): T => p.data as unknown as T;
function boundedInput(i?: HotelInput) {
  return {
    moveX: clamp(finite(i?.moveX) ? i.moveX : 0, -1, 1),
    moveZ: clamp(finite(i?.moveZ) ? i.moveZ : 0, -1, 1),
    held: i?.held === true,
    aimX: clamp(finite(i?.aimX) ? i.aimX : 0, -20, 20),
    aimZ: clamp(finite(i?.aimZ) ? i.aimZ : 0, -20, 20),
  };
}
function segmentDistance(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az,
    t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

// RICOCHET — continuous movement, swept bullets, mirrors and ammunition stations.
interface Bullet {
  id: string;
  owner: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  bounce: number;
}
interface Gun {
  ammo: number;
  reload: number;
  cooldown: number;
  kills: number;
  survived: number;
}
interface RicochetData {
  bullets: Bullet[];
  shot: number;
  coverOpen: boolean;
  winnerAwarded: boolean;
}
const covers = [
  { x: -1.55, z: -0.7, r: 0.65 },
  { x: 1.55, z: 0.7, r: 0.65 },
];
const ammoStations = [
  { x: 0, z: 3.8 },
  { x: 0, z: -3.8 },
];
const ricochetPlayerRadius = 0.3;
function pushFromSquare(p: GamePlayer, c: { x: number; z: number; r: number }) {
  const nearestX = clamp(p.x, c.x - c.r, c.x + c.r);
  const nearestZ = clamp(p.z, c.z - c.r, c.z + c.r);
  const dx = p.x - nearestX, dz = p.z - nearestZ, distance = Math.hypot(dx, dz);
  if (distance >= ricochetPlayerRadius) return;
  if (distance > 1e-9) {
    p.x = nearestX + dx * ricochetPlayerRadius / distance;
    p.z = nearestZ + dz * ricochetPlayerRadius / distance;
  } else if (Math.abs(p.x - c.x) > Math.abs(p.z - c.z)) {
    p.x = c.x + (p.x < c.x ? -1 : 1) * (c.r + ricochetPlayerRadius);
  } else {
    p.z = c.z + (p.z < c.z ? -1 : 1) * (c.r + ricochetPlayerRadius);
  }
}
function ricochetSolids(coverOpen: boolean) {
  return [...(coverOpen ? [] : covers), ...ammoStations.map((s) => ({ ...s, r: 0.325 }))];
}
function resolveRicochetContacts(a: Arena, coverOpen: boolean) {
  const guests = a.players.filter((p) => p.alive).sort((a, b) => a.seat - b.seat);
  const solids = ricochetSolids(coverOpen);
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < guests.length; i++) for (let j = i + 1; j < guests.length; j++) {
      const a = guests[i], b = guests[j], dx = b.x - a.x, dz = b.z - a.z;
      const distance = Math.hypot(dx, dz), overlap = ricochetPlayerRadius * 2 - distance;
      if (overlap <= 0) continue;
      const nx = distance > 1e-9 ? dx / distance : 1;
      const nz = distance > 1e-9 ? dz / distance : 0;
      a.x -= nx * overlap / 2; a.z -= nz * overlap / 2;
      b.x += nx * overlap / 2; b.z += nz * overlap / 2;
    }
    for (const p of guests) {
      for (const solid of solids) pushFromSquare(p, solid);
      p.x = clamp(p.x, -4.45, 4.45);
      p.z = clamp(p.z, -4.45, 4.45);
    }
  }
}
function segmentHitsSquare(ax: number, az: number, bx: number, bz: number, c: { x: number; z: number; r: number }) {
  let enter = 0, exit = 1;
  for (const [start, end, centre] of [[ax, bx, c.x], [az, bz, c.z]]) {
    const direction = end - start;
    if (Math.abs(direction) < 1e-9) {
      if (start < centre - c.r || start > centre + c.r) return false;
    } else {
      const a = (centre - c.r - start) / direction, b = (centre + c.r - start) / direction;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter > exit) return false;
    }
  }
  return true;
}
function spawnRicochetPlayers(a: Arena) {
  // Equal angular spacing keeps opponents separated. The offset avoids both
  // ammunition pedestals even with six seats, including their full footprint.
  const slots = a.players.map((_, i) => i);
  const rand = random(a.seed ^ Math.imul(a.variant + 1, 0x9e3779b9));
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  for (const [i, p] of a.players.entries()) {
    const angle = Math.PI / (2 * a.players.length) + (slots[i] / a.players.length) * TAU;
    p.x = Math.sin(angle) * 3.2;
    p.z = Math.cos(angle) * 3.2;
    p.angle = Math.atan2(-p.x, -p.z);
  }
}
function gunFire(a: Arena, p: GamePlayer, x: number, z: number) {
  const g = playerData<Gun>(p),
    d = data<RicochetData>(a);
  if (g.ammo <= 0 || g.cooldown > 0 || g.reload > 0 || !finite(x) || !finite(z)) return false;
  const length = Math.hypot(x - p.x, z - p.z);
  if (length < 0.1) return false;
  const vx = ((x - p.x) / length) * 11,
    vz = ((z - p.z) / length) * 11;
  d.bullets.push({
    id: `shot-${++d.shot}`,
    owner: p.id,
    x: p.x + vx / 22,
    z: p.z + vz / 22,
    vx,
    vz,
    age: 0,
    bounce: 0,
  });
  g.ammo--;
  g.cooldown = 0.48;
  p.angle = Math.atan2(vx, vz);
  emit(a, 'shot', p.id);
  return true;
}
function reloadGun(a: Arena, p: GamePlayer) {
  const g = playerData<Gun>(p);
  if (g.ammo >= 3 || g.reload > 0 || !ammoStations.some((s) => dist(p, s) < 1.05)) return false;
  g.reload = 1.25;
  emit(a, 'reload', p.id);
  return true;
}
function renderRicochet(a: Arena) {
  const d = data<RicochetData>(a);
  a.entities = [
    entity('mirror-left', 'mirror', -4.8, 1.3, 0, {
      sy: 2.6,
      sz: 8.8,
      angle: Math.PI / 2,
    }),
    entity('mirror-right', 'mirror', 4.8, 1.3, 0, {
      sy: 2.6,
      sz: 8.8,
      angle: Math.PI / 2,
    }),
    ...ammoStations.map((s, i) =>
      entity(`ammo-${i}`, 'pedestal', s.x, 0.45, s.z, {
        sx: 0.65,
        sz: 0.65,
        interactive: true,
        label: '3',
        color: '#d6ac62',
      }),
    ),
    ...covers.map((s, i) =>
      entity(`cover-${i}`, 'cover', s.x, d.coverOpen ? -0.6 : 0.75, s.z, {
        sx: s.r * 2,
        sy: 1.5,
        sz: s.r * 2,
        data: { warning: a.elapsed > 18 && a.elapsed < 21 },
      }),
    ),
    ...d.bullets.map((b) =>
      entity(b.id, 'bullet', b.x, 0.85, b.z, {
        sx: 0.16,
        sy: 0.16,
        sz: 0.35,
        angle: Math.atan2(b.vx, b.vz),
        owner: b.owner,
        color: b.bounce ? '#ff7e62' : '#fff4ca',
        data: { vx: b.vx, vz: b.vz },
      }),
    ),
  ];
}
const ricochet: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('ricochet', seed, players, variant, 40);
    spawnRicochetPlayers(a);
    install<RicochetData>(a, {
      bullets: [],
      shot: 0,
      coverOpen: false,
      winnerAwarded: false,
    });
    for (const p of a.players) {
      p.health = 1;
      p.data = { ammo: 3, reload: 0, cooldown: 0, kills: 0, survived: 0 };
    }
    renderRicochet(a);
    return a;
  },
  step(a, dt, inputs) {
    const d = data<RicochetData>(a);
    d.coverOpen = a.elapsed >= 21;
    for (const p of a.players) {
      const g = playerData<Gun>(p);
      g.cooldown = Math.max(0, g.cooldown - dt);
      if (!p.alive) continue;
      const i = boundedInput(inputs[p.id]);
      if (g.reload > 0) {
        g.reload = Math.max(0, g.reload - dt);
        if (g.reload === 0) g.ammo = 3;
      } else {
        move(p, { ...inputs[p.id], ...i, phaseId: '', secondary: false }, dt, 3.3, 4.45);
      }
      g.survived += dt;
      p.score = g.survived + g.kills * 15;
    }
    resolveRicochetContacts(a, d.coverOpen);
    for (const p of a.players) {
      const i = boundedInput(inputs[p.id]);
      if (p.alive && i.held) gunFire(a, p, i.aimX, i.aimZ);
    }
    const solids = ricochetSolids(d.coverOpen);
    const survivors: Bullet[] = [];
    for (const b of d.bullets) {
      let removed = false;
      const count = Math.ceil(dt / 0.0125);
      for (let j = 0; j < count && !removed; j++) {
        const h = dt / count,
          ox = b.x,
          oz = b.z;
        b.x += b.vx * h;
        b.z += b.vz * h;
        b.age += h;
        if (Math.abs(b.x) > 4.65) {
          if (b.bounce === 0 && Math.abs(b.z) < 4.5) {
            b.x = Math.sign(b.x) * (9.3 - Math.abs(b.x));
            b.vx = -b.vx;
            b.bounce++;
            emit(a, 'ricochet');
          } else removed = true;
        }
        if (Math.abs(b.z) > 4.8 || b.age > 3) removed = true;
        if (solids.some((c) => segmentHitsSquare(ox, oz, b.x, b.z, c))) removed = true;
        if (!removed)
          for (const p of a.players) {
            if (!p.alive || (p.id === b.owner && b.bounce === 0)) continue;
            if (segmentDistance(p.x, p.z, ox, oz, b.x, b.z) < 0.29) {
              eliminate(a, p, 'hit');
              const owner = a.players.find((q) => q.id === b.owner);
              if (owner && owner.id !== p.id) {
                playerData<Gun>(owner).kills++;
                owner.score += 15;
              }
              removed = true;
              break;
            }
          }
      }
      if (!removed) survivors.push(b);
    }
    d.bullets = survivors;
    const alive = a.players.filter((p) => p.alive);
    if (alive.length <= 1 && a.elapsed > 2 && !d.winnerAwarded) {
      if (alive[0]) {
        alive[0].score += 40 - a.elapsed;
        playerData<Gun>(alive[0]).survived = 40;
      }
      d.winnerAwarded = true;
      a.complete = true;
    }
    renderRicochet(a);
  },
  act(a, id, action) {
    const p = living(a, id);
    if (!p) return false;
    if (action.kind === 'fire' && finite(action.x) && finite(action.z))
      return gunFire(a, p, action.x, action.z);
    if (action.kind === 'reload') return reloadGun(a, p);
    return false;
  },
  bot(a, id) {
    const p = living(a, id);
    if (!p) return {};
    const g = playerData<Gun>(p),
      enemies = a.players
        .filter((q) => q.alive && q.id !== id)
        .sort((q, r) => dist(q, p) - dist(r, p));
    const target = enemies[0];
    if (!target) return {};
    if (g.ammo === 0) {
      const station = [...ammoStations].sort((q, r) => dist(q, p) - dist(r, p))[0];
      return {
        input: {
          moveX: clamp(station.x - p.x, -1, 1),
          moveZ: clamp(station.z - p.z, -1, 1),
          held: false,
        },
        action: dist(p, station) < 1 ? { kind: 'reload' } : undefined,
      };
    }
    const side = Math.sin(a.elapsed * 0.85 + p.seat) > 0 ? 1 : -1;
    return {
      input: {
        moveX: clamp((target.z - p.z) * 0.3 * side, -1, 1),
        moveZ: clamp(-(target.x - p.x) * 0.3 * side, -1, 1),
        aimX: target.x + target.vx * 0.12,
        aimZ: target.z + target.vz * 0.12,
        // Give a first-time guest a few seconds to read the room and fire.
        held: a.elapsed > 5,
      },
    };
  },
};

// FULL HOUSE — three independently commanded squads and control-point time.
interface Squad {
  id: string;
  owner: string;
  x: number;
  z: number;
  tx: number;
  tz: number;
  hp: number;
  attack: number;
}
interface ControlPoint {
  id: string;
  x: number;
  z: number;
  owner: string | null;
  capture: number;
  claimant: string | null;
}
interface FullHouseData {
  squads: Squad[];
  points: ControlPoint[];
  hazard: { x: number; z: number; phase: number; cycle: number };
  selected: Record<string, string>;
}
function renderFullHouse(a: Arena) {
  const d = data<FullHouseData>(a);
  a.entities = [
    ...d.points.map((p) =>
      entity(p.id, 'control-point', p.x, 0.06, p.z, {
        sx: 1.6,
        sz: 1.6,
        interactive: true,
        owner: p.owner ?? undefined,
        color: COLORS[a.players.find((q) => q.id === p.owner)?.seat ?? 0],
        data: { capture: p.capture, neutral: p.owner === null },
      }),
    ),
    ...d.squads
      .filter((s) => s.hp > 0)
      .map((s) =>
        entity(s.id, 'squad', s.x, 0.05, s.z, {
          owner: s.owner,
          color: COLORS[a.players.find((p) => p.id === s.owner)!.seat],
          sx: 0.65,
          sy: 0.65,
          sz: 0.65,
          interactive: true,
          data: {
            health: s.hp / 100,
            selected: d.selected[s.owner] === s.id,
            tx: s.tx,
            tz: s.tz,
          },
        }),
      ),
    entity(
      'falling-scenery',
      'scenery',
      d.hazard.x,
      d.hazard.phase < 6 ? 6 : Math.max(0.15, 6 - (d.hazard.phase - 6) * 16),
      d.hazard.z,
      {
        sx: 2.25,
        sy: 0.5,
        sz: 2.25,
        data: {
          warning: d.hazard.phase >= 4 && d.hazard.phase < 6,
          hidden: d.hazard.phase < 4,
        },
      },
    ),
  ];
}
const fullHouse: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('full-house', seed, players, variant, 60);
    spreadPlayers(a.players, 4.5);
    const squads: Squad[] = [];
    for (const p of a.players) {
      p.pose = 'command';
      for (let j = 0; j < 3; j++) {
        const t = (p.seat / players.length) * TAU;
        const x = Math.sin(t) * 3.6 + (j - 1) * 0.5,
          z = Math.cos(t) * 3.6;
        squads.push({
          id: `squad-${p.seat}-${j}`,
          owner: p.id,
          x,
          z,
          tx: x,
          tz: z,
          hp: 100,
          attack: 0,
        });
      }
    }
    install<FullHouseData>(a, {
      squads,
      points: [
        {
          id: 'point-0',
          x: -2.8,
          z: -0.8,
          owner: null,
          capture: 0,
          claimant: null,
        },
        {
          id: 'point-1',
          x: 0,
          z: 1.4,
          owner: null,
          capture: 0,
          claimant: null,
        },
        {
          id: 'point-2',
          x: 2.8,
          z: -0.8,
          owner: null,
          capture: 0,
          claimant: null,
        },
      ],
      hazard: { x: 0, z: 0, phase: 0, cycle: -1 },
      selected: Object.fromEntries(a.players.map((p) => [p.id, `squad-${p.seat}-0`])),
    });
    renderFullHouse(a);
    return a;
  },
  step(a, dt) {
    const d = data<FullHouseData>(a);
    for (const s of d.squads) {
      if (s.hp <= 0) continue;
      const l = Math.hypot(s.tx - s.x, s.tz - s.z),
        v = Math.min(l, dt * 1.25);
      if (l > 0.01) {
        s.x += ((s.tx - s.x) / l) * v;
        s.z += ((s.tz - s.z) / l) * v;
      }
      s.attack = Math.max(0, s.attack - dt);
    }
    for (let i = 0; i < d.squads.length; i++)
      for (let j = i + 1; j < d.squads.length; j++) {
        const x = d.squads[i],
          y = d.squads[j];
        if (x.hp <= 0 || y.hp <= 0) continue;
        const dd = dist(x, y);
        if (dd < 0.65) {
          if (x.owner !== y.owner) {
            x.hp = Math.max(0, x.hp - 20 * dt);
            y.hp = Math.max(0, y.hp - 20 * dt);
            x.attack = y.attack = 0.2;
          }
          const dx = (x.x - y.x) / (dd || 1),
            dz = (x.z - y.z) / (dd || 1);
          x.x += dx * dt * 0.15;
          y.x -= dx * dt * 0.15;
          x.z += dz * dt * 0.15;
          y.z -= dz * dt * 0.15;
        }
      }
    for (const point of d.points) {
      const teams = [
        ...new Set(d.squads.filter((s) => s.hp > 0 && dist(s, point) < 1.15).map((s) => s.owner)),
      ];
      if (teams.length === 1) {
        if (point.claimant !== teams[0]) {
          point.claimant = teams[0];
          point.capture = 0;
        }
        point.capture = Math.min(1, point.capture + dt / 1.8);
        if (point.capture >= 1) point.owner = teams[0];
      } else if (teams.length > 1) point.capture = Math.max(0, point.capture - dt * 0.5);
      if (point.owner && teams.length < 2) {
        const p = a.players.find((q) => q.id === point.owner);
        if (p) p.score += dt;
      }
    }
    const cycle = Math.floor(a.elapsed / 8),
      phase = a.elapsed % 8;
    if (cycle !== d.hazard.cycle) {
      const r = random(a.seed + cycle * 7919);
      const center = d.points[(cycle + a.variant) % d.points.length];
      d.hazard = {
        x: center.x + (r() - 0.5) * 1.3,
        z: center.z + (r() - 0.5) * 1.3,
        phase,
        cycle,
      };
    }
    const old = d.hazard.phase;
    d.hazard.phase = phase;
    if (old < 6.25 && phase >= 6.25) {
      for (const s of d.squads)
        if (s.hp > 0 && Math.abs(s.x - d.hazard.x) < 1.2 && Math.abs(s.z - d.hazard.z) < 1.2) {
          s.hp = 0;
          emit(a, 'crush', s.owner);
        }
      emit(a, 'impact');
    }
    for (const p of a.players) {
      p.progress = d.squads.filter((s) => s.owner === p.id && s.hp > 0).length;
      if (p.progress === 0 && p.alive) eliminate(a, p, 'defeat');
    }
    renderFullHouse(a);
  },
  act(a, id, action) {
    if (!living(a, id)) return false;
    const d = data<FullHouseData>(a);
    if (action.kind === 'select') {
      const s = d.squads.find((s) => s.id === action.target && s.owner === id && s.hp > 0);
      if (!s) return false;
      d.selected[id] = s.id;
      return true;
    }
    if (action.kind === 'command' && finite(action.x) && finite(action.z)) {
      const target = action.target ?? d.selected[id];
      const squads = d.squads.filter(
        (s) => s.owner === id && s.hp > 0 && (target === 'all' || s.id === target),
      );
      if (!squads.length) return false;
      let changed = false;
      for (const [i, s] of squads.entries()) {
        const tx = clamp(action.x + (squads.length > 1 ? (i - 1) * 0.45 : 0), -4.5, 4.5),
          tz = clamp(action.z, -4.5, 4.5);
        changed ||= Math.hypot(tx - s.tx, tz - s.tz) > 0.1;
        s.tx = tx;
        s.tz = tz;
      }
      if (changed) emit(a, 'command', id);
      return true;
    }
    return false;
  },
  bot(a, id) {
    const d = data<FullHouseData>(a),
      own = d.squads.filter((s) => s.owner === id && s.hp > 0);
    if (!own.length) return {};
    const s = own[Math.floor(a.elapsed * 1.6) % own.length];
    if (
      d.hazard.phase > 4 &&
      d.hazard.phase < 6.5 &&
      Math.abs(s.x - d.hazard.x) < 1.5 &&
      Math.abs(s.z - d.hazard.z) < 1.5
    )
      return {
        action: {
          kind: 'command',
          target: s.id,
          x: s.x,
          z: clamp(s.z + 2.5, -4.4, 4.4),
        },
      };
    const target = [...d.points].sort(
      (x, y) => (x.owner === id ? 3 : 0) + dist(s, x) - (y.owner === id ? 3 : 0) - dist(s, y),
    )[0];
    return {
      action: {
        kind: 'command',
        target: s.id,
        x: target.x + (own.indexOf(s) - 1) * 0.3,
        z: target.z,
      },
    };
  },
};

// CHANDELIERS — constrained rope physics, shared anchor load, ordered gates.
interface Anchor {
  id: string;
  x: number;
  y: number;
  z: number;
  strength: number;
  load: number;
  broken: boolean;
}
interface Swing {
  anchor: string | null;
  length: number;
  gate: number;
  finished: boolean;
  finishTime: number;
  grappleCooldown: number;
}
interface ChandelierData {
  anchors: Anchor[];
  gates: number[];
  handHeight?: number;
}
// The rope meets the raised palms, not the guest's waist. Keep this exported
// attachment shared with the presentation pose; feet remain the player origin.
export const CHANDELIER_HAND_HEIGHT = 1.48;
const LEGACY_SWING_HAND_HEIGHT = 0.65;
const SWING_ANCHOR_HEIGHT = 4.6 + CHANDELIER_HAND_HEIGHT - LEGACY_SWING_HAND_HEIGHT;
const SWING_GRAPPLE_REACH = 3.4;
const SWING_MAX_SPEED = 2.6;
const SWING_PUMP_ACCELERATION = 1.8;
const SWING_AIR_ACCELERATION = 2.4;
const SWING_DRAG = 0.65;
const BALCONY_TOP = -0.1;
// Upright capsules cover the guest's torso, head and feet. They are part of the
// authoritative simulation: shared ropes do not make people pass through people.
const SWING_BODY_RADIUS = 0.34;
const SWING_BODY_BOTTOM = 0.34;
const SWING_BODY_TOP = 1.24;
function chandelierData(a: Arena): ChandelierData {
  const d = data<ChandelierData>(a);
  // Old local/server checkpoints store the lower suspension points. Translating
  // both ends equally preserves their saved positions, lengths and momentum.
  if (d.handHeight !== CHANDELIER_HAND_HEIGHT) {
    const offset = CHANDELIER_HAND_HEIGHT - (d.handHeight ?? LEGACY_SWING_HAND_HEIGHT);
    for (const anchor of d.anchors) anchor.y += offset;
    d.handHeight = CHANDELIER_HAND_HEIGHT;
  }
  return d;
}
function constrainSwingRope(p: GamePlayer, anchors: Anchor[]) {
  const s = playerData<Swing>(p);
  const q = anchors.find((anchor) => anchor.id === s.anchor && !anchor.broken);
  if (!q) return;
  const dx = p.x - q.x, dy = p.y + CHANDELIER_HAND_HEIGHT - q.y, dz = p.z - q.z;
  const length = Math.hypot(dx, dy, dz) || 1;
  if (length <= s.length) return;
  const nx = dx / length, ny = dy / length, nz = dz / length;
  p.x = q.x + nx * s.length;
  p.y = q.y + ny * s.length - CHANDELIER_HAND_HEIGHT;
  p.z = q.z + nz * s.length;
  const outward = Math.max(0, p.vx * nx + p.vy * ny + p.vz * nz);
  p.vx -= outward * nx;
  p.vy -= outward * ny;
  p.vz -= outward * nz;
}
function resolveSwingContacts(
  players: GamePlayer[], anchors: Anchor[],
  previous: Map<string, { x: number; y: number; z: number }>, dt: number,
) {
  const guests = players.filter((p) => p.alive).sort((a, b) => a.seat - b.seat);
  // Alternate body and unilateral rope constraints for all guests in the same
  // substep, before evaluating gates or landings. Contact cannot stretch a rope;
  // stable seat ordering keeps restored and live simulations deterministic.
  for (let pass = 0; pass < 24; pass++) {
    for (let i = 0; i < guests.length; i++) for (let j = i + 1; j < guests.length; j++) {
      const a = guests[i], b = guests[j];
      const ma = playerData<Swing>(a).finished ? 0 : 1;
      const mb = playerData<Swing>(b).finished ? 0 : 1;
      if (!ma && !mb) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      // Closest points on the capsules' vertical centre segments.
      const dy = b.y > a.y
        ? Math.max(0, b.y + SWING_BODY_BOTTOM - a.y - SWING_BODY_TOP)
        : Math.min(0, b.y + SWING_BODY_TOP - a.y - SWING_BODY_BOTTOM);
      const distance = Math.hypot(dx, dy, dz);
      const overlap = SWING_BODY_RADIUS * 2 - distance;
      if (overlap <= 0) continue;
      const nx = distance > 1e-9 ? dx / distance : 1;
      const ny = distance > 1e-9 ? dy / distance : 0;
      const nz = distance > 1e-9 ? dz / distance : 0;
      const correction = overlap / (ma + mb);
      a.x -= nx * correction * ma; a.y -= ny * correction * ma; a.z -= nz * correction * ma;
      b.x += nx * correction * mb; b.y += ny * correction * mb; b.z += nz * correction * mb;
      // Inelastic contact transfers closing momentum; it never adds a jump or
      // bounce impulse that could be farmed with repeated grapples.
      const closing = Math.min(0, (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz);
      const impulse = closing / (ma + mb);
      a.vx += nx * impulse * ma; a.vy += ny * impulse * ma; a.vz += nz * impulse * ma;
      b.vx -= nx * impulse * mb; b.vy -= ny * impulse * mb; b.vz -= nz * impulse * mb;
    }
    for (const p of guests) if (!playerData<Swing>(p).finished) {
      constrainSwingRope(p, anchors);
      // A contact correction also obeys the speed budget. In particular, a
      // crowd cannot push another guest through a hoop in a single tick.
      const start = previous.get(p.id)!;
      if (start.y >= BALCONY_TOP && p.y < BALCONY_TOP && Math.abs(p.x) < 4.5
        && ((p.z >= -5.15 && p.z <= -4.15) || (p.z >= 3.75 && p.z <= 5.05))) {
        p.y = BALCONY_TOP;
        p.vy = Math.max(0, p.vy);
      }
      const dx = p.x - start.x, dy = p.y - start.y, dz = p.z - start.z;
      const travel = Math.hypot(dx, dy, dz), maximum = SWING_MAX_SPEED * dt;
      if (travel > maximum) {
        p.x = start.x + dx * maximum / travel;
        p.y = start.y + dy * maximum / travel;
        p.z = start.z + dz * maximum / travel;
      }
      const speed = Math.hypot(p.vx, p.vy, p.vz);
      if (speed > SWING_MAX_SPEED) {
        p.vx *= SWING_MAX_SPEED / speed;
        p.vy *= SWING_MAX_SPEED / speed;
        p.vz *= SWING_MAX_SPEED / speed;
      }
    }
  }
}
function anchorDistance(p: GamePlayer, q: Anchor) {
  return Math.hypot(p.x - q.x, p.y + CHANDELIER_HAND_HEIGHT - q.y, p.z - q.z);
}
function grapple(a: Arena, p: GamePlayer, target: string) {
  const s = playerData<Swing>(p),
    d = chandelierData(a),
    anchor = d.anchors.find((q) => q.id === target && !q.broken);
  if (
    !anchor ||
    s.grappleCooldown > 0 ||
    anchor.id === s.anchor ||
    anchorDistance(p, anchor) > SWING_GRAPPLE_REACH ||
    anchorDistance(p, anchor) < 0.35
  )
    return false;
  s.anchor = anchor.id;
  // A hook captures the existing distance; it cannot reel the guest through a
  // gate in one tick. Only future outward motion is constrained by the rope.
  s.length = anchorDistance(p, anchor);
  s.grappleCooldown = 0.28;
  emit(a, 'grapple', p.id);
  return true;
}
function renderChandeliers(a: Arena) {
  const d = chandelierData(a);
  a.entities = [
    entity('start-platform', 'platform', 0, -0.1, 4.4, {
      sx: 9,
      sy: 0.3,
      sz: 1.3,
    }),
    entity('finish-platform', 'platform', 0, -0.1, -4.65, {
      sx: 9,
      sy: 0.3,
      sz: 1,
    }),
    ...d.anchors.map((q) =>
      entity(q.id, 'chandelier', q.x, q.broken ? -3 : q.y, q.z, {
        interactive: !q.broken,
        data: { load: q.load, strength: q.strength, broken: q.broken },
        color: q.strength < 0.3 ? '#ed6a76' : '#d5ae65',
      }),
    ),
    ...d.gates.map((z, i) =>
      entity(`gate-${i}`, 'hoop', 0, 2.6, z, {
        sx: 3.65,
        sy: 2.6,
        sz: 0.1,
        label: String(i + 1),
        color: '#d9b467',
      }),
    ),
    ...a.players.flatMap((p) => {
      const s = playerData<Swing>(p),
        q = d.anchors.find((q) => q.id === s.anchor);
      return p.alive && q && !s.finished
        ? [
            entity(`rope-${p.id}`, 'rope', q.x, q.y, q.z, {
              owner: p.id,
              data: { toX: p.x, toY: p.y + CHANDELIER_HAND_HEIGHT, toZ: p.z },
            }),
          ]
        : [];
    }),
  ];
}
const chandeliers: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('chandeliers', seed, players, variant, 40);
    const anchors: Anchor[] = [];
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 2; col++)
        anchors.push({
          id: `anchor-${row}-${col}`,
          x: col ? 2 : -2,
          y: SWING_ANCHOR_HEIGHT,
          z: 3 - row * 3,
          strength: 1,
          load: 0,
          broken: false,
        });
    install<ChandelierData>(a, { anchors, gates: [1.5, -1.5, -4.1], handHeight: CHANDELIER_HAND_HEIGHT });
    for (const p of a.players) {
      const laneGuests = a.players.filter((q) => q.seat % 2 === p.seat % 2);
      const laneIndex = laneGuests.findIndex((q) => q.id === p.id);
      p.x = (p.seat % 2 ? 2 : -2) + (laneIndex - (laneGuests.length - 1) / 2) * 0.82;
      p.z = 3.5;
      p.y = 1.7;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.data = {
        anchor: `anchor-0-${p.seat % 2}`,
        length: anchorDistance(p, anchors[p.seat % 2]),
        gate: 0,
        finished: false,
        finishTime: 0,
        grappleCooldown: 0,
      };
    }
    renderChandeliers(a);
    return a;
  },
  step(a, dt, inputs) {
    const d = chandelierData(a);
    for (const q of d.anchors) {
      q.load = a.players.filter((p) => p.alive && playerData<Swing>(p).anchor === q.id).length;
      if (!q.broken && q.load) {
        q.strength -= dt * (0.012 + Math.max(0, q.load - 1) * 0.065);
        if (q.strength <= 0) {
          q.broken = true;
          emit(a, 'chain-break');
        }
      }
    }
    for (const p of a.players) {
      const s = playerData<Swing>(p);
      s.grappleCooldown = Math.max(0, s.grappleCooldown - dt);
    }
    const count = Math.ceil(dt / 0.016);
    for (let k = 0; k < count; k++) {
      const h = dt / count;
      const before = new Map(a.players.map((p) => [p.id, { x: p.x, y: p.y, z: p.z }]));
      for (const p of a.players) {
        const s = playerData<Swing>(p);
        if (!p.alive || s.finished) continue;
        const i = boundedInput(inputs[p.id]);
        const q = d.anchors.find((q) => q.id === s.anchor && !q.broken);
        if (!q) s.anchor = null;
        const acceleration = q ? SWING_PUMP_ACCELERATION : SWING_AIR_ACCELERATION;
        p.vx += i.moveX * h * acceleration;
        p.vz += i.moveZ * h * acceleration;
        p.vy -= h * 8;
        p.vx *= Math.exp(-SWING_DRAG * h);
        p.vz *= Math.exp(-SWING_DRAG * h);
        const speed = Math.hypot(p.vx, p.vy, p.vz);
        if (speed > SWING_MAX_SPEED) {
          p.vx *= SWING_MAX_SPEED / speed;
          p.vy *= SWING_MAX_SPEED / speed;
          p.vz *= SWING_MAX_SPEED / speed;
        }
        p.x += p.vx * h;
        p.y += p.vy * h;
        p.z += p.vz * h;
        constrainSwingRope(p, d.anchors);
      }
      resolveSwingContacts(a.players, d.anchors, before, h);
      for (const p of a.players) {
        const s = playerData<Swing>(p);
        if (!p.alive || s.finished) continue;
        const previous = before.get(p.id)!;
        const gate = d.gates[s.gate];
        if (gate !== undefined && previous.z >= gate && p.z < gate) {
          // Interpolate the crossing point of the actual swept trajectory.
          // The ellipse reserves room for the guest's body inside the hoop.
          const fraction = (previous.z - gate) / (previous.z - p.z);
          const x = previous.x + (p.x - previous.x) * fraction;
          const bodyY = previous.y + (p.y - previous.y) * fraction + 0.85;
          if ((x / 3.35) ** 2 + ((bodyY - 2.6) / 1.75) ** 2 < 1) {
            s.gate++;
            p.progress = s.gate;
            emit(a, 'checkpoint', p.id);
          }
        }
        const onFinishBalcony = p.z >= -5.15 && p.z <= -4.15;
        const onStartBalcony = p.z >= 3.75 && p.z <= 5.05;
        if (
          p.vy <= 0 &&
          previous.y >= BALCONY_TOP &&
          p.y <= BALCONY_TOP &&
          Math.abs(p.x) < 4.5 &&
          (onStartBalcony || onFinishBalcony)
        ) {
          p.y = BALCONY_TOP;
          p.vy = 0;
          if (onFinishBalcony && s.gate === d.gates.length) {
            s.finished = true;
            s.finishTime = a.elapsed - dt + (k + 1) * h;
            s.anchor = null;
            p.vx = p.vz = 0;
            p.pose = 'celebrate';
            // A finish outranks every partial route (at most 3*100 + 9),
            // while the displayed score remains on the same human scale.
            p.score = 400 + (40 - s.finishTime);
            emit(a, 'finish', p.id);
          }
        }
      }
    }
    for (const p of a.players) {
      const s = playerData<Swing>(p);
      if (!p.alive) continue;
      p.angle = Math.atan2(p.vx, p.vz);
      if (!s.finished) {
        p.pose = s.anchor ? 'swing' : 'jump';
        p.score = s.gate * 100 + clamp(3.5 - p.z, 0, 9);
      }
      if ((p.y < -0.8 || Math.abs(p.x) > 6 || p.z > 6 || p.z < -6) && !s.finished)
        eliminate(a, p, 'fall');
    }
    if (a.players.every((p) => !p.alive || playerData<Swing>(p).finished)) a.complete = true;
    renderChandeliers(a);
  },
  act(a, id, action) {
    const p = living(a, id);
    if (!p) return false;
    const s = playerData<Swing>(p);
    if (s.finished) return false;
    if (action.kind === 'grapple' && typeof action.target === 'string')
      return grapple(a, p, action.target);
    if (action.kind === 'release' && s.anchor) {
      s.anchor = null;
      s.grappleCooldown = 0.15;
      emit(a, 'release', id);
      return true;
    }
    return false;
  },
  bot(a, id) {
    const p = living(a, id);
    if (!p) return {};
    const s = playerData<Swing>(p),
      d = chandelierData(a);
    if (s.finished) return {};
    if (s.gate === d.gates.length) {
      return {
        input: {
          moveX: clamp(-p.vx * 0.8, -1, 1),
          moveZ: clamp((-4.65 - p.z) * 2 - p.vz * 1.3, -1, 1),
        },
        action: s.anchor ? { kind: 'release' } : undefined,
      };
    }
    const candidates = d.anchors
      .filter(
        (q) =>
          !q.broken &&
          q.id !== s.anchor &&
          q.z < p.z - 0.3 &&
          anchorDistance(p, q) < SWING_GRAPPLE_REACH - 0.1,
      )
      .sort((x, y) => x.z - y.z);
    if (candidates[0])
      return {
        input: {
          moveX: clamp((candidates[0].x - p.x) * 0.4, -1, 1),
          moveZ: -1,
        },
        action: { kind: 'grapple', target: candidates[0].id },
      };
    const targetX = p.seat % 2 ? 2 : -2;
    const attached = d.anchors.find((q) => q.id === s.anchor);
    return {
      input: { moveX: clamp((targetX - p.x) * 0.5, -1, 1), moveZ: -1 },
      action: attached && p.z < attached.z - 1.4 && p.vz < -0.3 ? { kind: 'release' } : undefined,
    };
  },
  view(a) {
    const view = publicArena(a);
    // Results and finished saves do not advance the simulation. Present their
    // legacy suspension correctly on the first snapshot without mutating the
    // durable authoritative arena or exposing its private store.
    if (view.data.handHeight !== CHANDELIER_HAND_HEIGHT) renderChandeliers(view);
    return view;
  },
};

// LIFT — inertial cabins, shared passenger claims, loading and route control.
interface Passenger {
  id: string;
  floor: number;
  destination: number;
  weight: number;
  fare: number;
  owner: string | null;
  delivered: boolean;
}
interface Cabin {
  floor: number;
  target: number;
  cargo: string[];
  weight: number;
  dwell: number;
  damage: number;
  delivered: number;
  lastCrash: number;
}
interface LiftData {
  passengers: Passenger[];
  spawn: number;
  nextSpawn: number;
}
const floors = [0, 1.6, 3.2, 4.8, 6.4];
function makePassenger(a: Arena, d: LiftData, floor?: number) {
  const r = random(a.seed + d.spawn * 7919 + 41);
  const f = floor ?? Math.floor(r() * 5);
  let destination = Math.floor(r() * 4);
  if (destination >= f) destination++;
  d.passengers.push({
    id: `passenger-${d.spawn++}`,
    floor: f,
    destination,
    weight: 1 + Math.floor(r() * 3),
    fare: 8 + Math.abs(destination - f) * 4,
    owner: null,
    delivered: false,
  });
}
function renderLift(a: Arena) {
  const d = data<LiftData>(a);
  a.entities = [
    ...floors.map((y, i) =>
      entity(`floor-${i}`, 'floor', 0, y - 0.1, 0, {
        sx: 10,
        sy: 0.12,
        sz: 2.3,
        label: String(i),
        interactive: true,
      }),
    ),
    ...a.players.flatMap((p) => {
      const c = playerData<Cabin>(p);
      return [
        entity(`rail-${p.id}`, 'rail', p.x, 3.3, 0, {
          sx: 0.08,
          sy: 7,
          sz: 0.08,
        }),
        entity(`cabin-${p.id}`, 'cabin', p.x, p.y, 0, {
          owner: p.id,
          sx: 1.12,
          sy: 1.6,
          sz: 1.15,
          color: COLORS[p.seat],
          data: {
            weight: c.weight,
            target: c.target,
            damage: c.damage,
            delivered: c.delivered,
          },
        }),
      ];
    }),
    ...d.passengers
      .filter((q) => !q.delivered)
      .map((q, i) => {
        const owner = a.players.find((p) => p.id === q.owner);
        return entity(
          q.id,
          'passenger',
          owner ? owner.x + (i % 2 ? -0.22 : 0.22) : -4.3 + (i % 10) * 0.8,
          owner ? owner.y + 0.15 : floors[q.floor] + 0.1,
          owner ? 0.45 : -0.75,
          {
            sx: 0.4,
            sy: 0.4,
            sz: 0.4,
            owner: q.owner ?? undefined,
            color: COLORS[q.destination % 6],
            label: `${q.destination}`,
            data: { destination: q.destination, weight: q.weight },
          },
        );
      }),
  ];
}
const lift: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('lift', seed, players, variant, 55);
    const d: LiftData = { passengers: [], spawn: 0, nextSpawn: 5 };
    install(a, d);
    for (let f = 0; f < 5; f++)
      for (let k = 0; k < (f === 0 ? players.length : 2); k++) makePassenger(a, d, f);
    for (const p of a.players) {
      p.x = -4 + ((p.seat + 0.5) * 8) / players.length;
      p.y = 0;
      p.z = 0.45;
      p.vy = 0;
      p.health = 3;
      p.data = {
        floor: 0,
        target: 0,
        cargo: [],
        weight: 0,
        dwell: 0,
        damage: 0,
        delivered: 0,
        lastCrash: -10,
      };
    }
    renderLift(a);
    return a;
  },
  step(a, dt, inputs) {
    const d = data<LiftData>(a);
    if (
      a.elapsed >= d.nextSpawn &&
      d.passengers.filter((q) => !q.owner && !q.delivered).length < 22
    ) {
      makePassenger(a, d);
      d.nextSpawn += 4.5;
    }
    for (const p of a.players) {
      if (!p.alive) continue;
      const c = playerData<Cabin>(p),
        i = boundedInput(inputs[p.id]);
      const target = floors[c.target],
        distance = target - p.y,
        mass = 1 + c.weight * 0.17;
      const manual = Math.abs(i.moveZ) > 0.1;
      let force = manual ? -i.moveZ * 4 : clamp(distance * 3 - p.vy * 2, -3.5, 3.5);
      if (i.held) force = -p.vy * 10;
      p.vy += (force / mass) * dt;
      p.vy = clamp(p.vy, -4, 4);
      p.y += p.vy * dt;
      if (p.y < 0 || p.y > 6.4) {
        const impact = Math.abs(p.vy);
        p.y = clamp(p.y, 0, 6.4);
        p.vy = 0;
        if (impact > 2 && a.elapsed - c.lastCrash > 0.75) {
          c.damage++;
          p.health = 3 - c.damage;
          c.lastCrash = a.elapsed;
          emit(a, 'crash', p.id);
          for (const q of d.passengers)
            if (q.owner === p.id && !q.delivered) {
              q.owner = null;
              q.floor = Math.round(p.y / 1.6);
            }
          c.cargo = [];
          c.weight = 0;
          if (c.damage >= 3) eliminate(a, p, 'crush');
        }
      }
      const f = Math.round(p.y / 1.6);
      c.floor = f;
      if (Math.abs(p.y - floors[f]) < 0.13 && Math.abs(p.vy) < 0.28 && p.alive) {
        c.dwell += dt;
        if (c.dwell >= 0.8) {
          for (const q of d.passengers)
            if (q.owner === p.id && !q.delivered && q.destination === f) {
              q.delivered = true;
              c.cargo = c.cargo.filter((id) => id !== q.id);
              c.weight -= q.weight;
              c.delivered++;
              p.score += q.fare;
              emit(a, 'delivery', p.id);
            }
          // Server order is deterministic; each shared passenger is assigned once.
          const waiting = d.passengers.find(
            (q) => q.owner === null && !q.delivered && q.floor === f && c.weight + q.weight <= 6,
          );
          if (waiting) {
            waiting.owner = p.id;
            c.cargo.push(waiting.id);
            c.weight += waiting.weight;
            emit(a, 'board', p.id);
          }
          c.dwell = 0;
        }
      } else c.dwell = 0;
      p.progress = c.delivered;
      p.pose = Math.abs(p.vy) > 1 ? 'balance' : 'idle';
    }
    renderLift(a);
  },
  act(a, id, action) {
    const p = living(a, id);
    if (!p) return false;
    const c = playerData<Cabin>(p);
    let f = action.value;
    if (action.target?.startsWith('floor-')) f = Number(action.target.slice(6));
    if (action.kind === 'floor' && finite(f) && Number.isInteger(f) && f >= 0 && f < 5) {
      if (c.target !== f) emit(a, 'bell', id);
      c.target = f;
      return true;
    }
    return false;
  },
  bot(a, id) {
    const p = living(a, id);
    if (!p) return {};
    const d = data<LiftData>(a),
      cargo = d.passengers.filter((q) => q.owner === id && !q.delivered);
    const possible = [
      ...new Set(
        cargo.length
          ? cargo.map((q) => q.destination)
          : d.passengers.filter((q) => !q.owner && !q.delivered).map((q) => q.floor),
      ),
    ];
    const cost = (f: number) =>
      Math.abs(floors[f] - p.y) +
      (cargo.length
        ? 0
        : a.players.filter((q) => q.id !== id && q.alive && playerData<Cabin>(q).target === f)
            .length * 2) +
      (cargo.length ? 0 : Math.abs(f - (p.seat % 5)) * 0.15);
    const destination = possible.sort((x, y) => cost(x) - cost(y))[0];
    return {
      input: { moveZ: 0, held: false },
      action: destination !== undefined ? { kind: 'floor', value: destination } : undefined,
    };
  },
};

// BILLIARDS — radial paddles, charged release and genuinely colliding balls.
const BILLIARDS_FIRST_SERVE_AT = 3;
interface BilliardBall {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  lastTouch: string | null;
  cooldown: number;
}
interface Paddle {
  center: number;
  offset: number;
  charge: number;
  boost: number;
  wasHeld: boolean;
  blocks: number;
  conceded: number;
  survived: number;
}
interface BilliardData {
  balls: BilliardBall[];
  radius: number;
}
function renderBilliards(a: Arena) {
  const d = data<BilliardData>(a),
    sector = TAU / a.players.length;
  a.entities = [
    ...a.players.flatMap((p) => {
      const s = playerData<Paddle>(p),
        t = s.center + s.offset;
      return [
        entity(`goal-${p.id}`, 'goal', Math.sin(s.center) * 4.75, 0, Math.cos(s.center) * 4.75, {
          owner: p.id,
          color: COLORS[p.seat],
          angle: s.center,
          sx: Math.min(4, sector * 4.5),
          data: { closed: !p.alive, health: p.health, sectorAngle: sector },
        }),
        ...(p.alive
          ? [
              entity(`paddle-${p.id}`, 'paddle', Math.sin(t) * 4.1, 0.28, Math.cos(t) * 4.1, {
                owner: p.id,
                angle: t,
                sx: 1.55,
                sy: 0.45,
                sz: 0.3,
                color: COLORS[p.seat],
                data: { charge: s.charge / 1.5, boost: s.boost },
              }),
            ]
          : []),
      ];
    }),
    ...d.balls.map((b) =>
      entity(b.id, 'ball', b.x, 0.28, b.z, {
        sx: 0.35,
        sy: 0.35,
        sz: 0.35,
        color: '#fff4c7',
        data: { vx: b.vx, vz: b.vz },
      }),
    ),
  ];
}
function bounceBall(b: BilliardBall, nx: number, nz: number, multiplier = 1) {
  const dot = b.vx * nx + b.vz * nz;
  b.vx = (b.vx - 2 * dot * nx) * multiplier;
  b.vz = (b.vz - 2 * dot * nz) * multiplier;
  const speed = Math.hypot(b.vx, b.vz);
  if (speed > 9) {
    b.vx = (b.vx / speed) * 9;
    b.vz = (b.vz / speed) * 9;
  }
}
const billiards: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('billiards', seed, players, variant, 40);
    const r = random(seed);
    const balls: BilliardBall[] = Array.from({ length: variant % 3 === 2 ? 2 : 1 }, (_, i) => {
      const t = r() * TAU;
      return {
        id: `ball-${i}`,
        x: i * 0.6,
        z: 0,
        vx: Math.sin(t) * 3.6,
        vz: Math.cos(t) * 3.6,
        lastTouch: null,
        cooldown: 0,
      };
    });
    install<BilliardData>(a, { balls, radius: 4.65 });
    for (const p of a.players) {
      const t = (p.seat / players.length) * TAU;
      p.x = Math.sin(t) * 5.2;
      p.z = Math.cos(t) * 5.2;
      p.y = 0.1;
      p.angle = t + Math.PI;
      p.health = 2;
      p.data = {
        center: t,
        offset: 0,
        charge: 0,
        boost: 0,
        wasHeld: false,
        blocks: 0,
        conceded: 0,
        survived: 0,
      };
    }
    renderBilliards(a);
    return a;
  },
  step(a, dt, inputs) {
    const d = data<BilliardData>(a),
      sector = TAU / a.players.length;
    for (const p of a.players) {
      const s = playerData<Paddle>(p);
      if (!p.alive) continue;
      const i = boundedInput(inputs[p.id]);
      s.offset = clamp(s.offset + (i.moveX || -i.moveZ) * dt * 1.7, -sector * 0.43, sector * 0.43);
      s.boost = Math.max(0, s.boost - dt);
      if (i.held) s.charge = Math.min(1.5, s.charge + dt);
      else if (s.wasHeld) {
        s.boost = 0.22;
        s.charge = Math.max(0.1, s.charge);
      } else if (!s.boost) s.charge = 0;
      s.wasHeld = i.held;
      s.survived += dt;
      p.score = s.survived + s.blocks * 2;
    }
    const count = Math.ceil(dt / 0.01);
    for (let k = 0; k < count; k++) {
      const h = dt / count;
      for (const b of d.balls) {
        // Let a new guest find their paddle and see the ball's starting direction.
        if (a.elapsed < BILLIARDS_FIRST_SERVE_AT) continue;
        b.cooldown = Math.max(0, b.cooldown - h);
        b.x += b.vx * h;
        b.z += b.vz * h;
        const rr = Math.hypot(b.x, b.z),
          t = Math.atan2(b.x, b.z),
          p = [...a.players].sort(
            (p, q) =>
              Math.abs(angleDifference(t, playerData<Paddle>(p).center)) -
              Math.abs(angleDifference(t, playerData<Paddle>(q).center)),
          )[0],
          s = playerData<Paddle>(p);
        if (
          rr > 3.92 &&
          rr < 4.55 &&
          b.vx * b.x + b.vz * b.z > 0 &&
          p.alive &&
          Math.abs(angleDifference(t, s.center + s.offset)) < 0.225 &&
          b.cooldown === 0
        ) {
          bounceBall(b, b.x / rr, b.z / rr, s.boost ? 1.15 + s.charge * 0.2 : 1.02);
          b.cooldown = 0.16;
          b.lastTouch = p.id;
          s.blocks++;
          emit(a, 'paddle-hit', p.id);
        }
        if (rr > d.radius) {
          if (!p.alive) {
            bounceBall(b, b.x / rr, b.z / rr);
            b.x = (b.x / rr) * (d.radius - 0.02);
            b.z = (b.z / rr) * (d.radius - 0.02);
          } else {
            p.health--;
            s.conceded++;
            emit(a, 'goal', p.id);
            if (p.health <= 0) eliminate(a, p, 'fall');
            const hitter = a.players.find((q) => q.id === b.lastTouch && q.id !== p.id);
            if (hitter) {
              playerData<Paddle>(hitter).blocks += 2;
              hitter.score += 4;
            }
            const direction = s.center + Math.PI + 0.4 * (b.id.endsWith('0') ? 1 : -1);
            b.x = 0;
            b.z = 0;
            b.vx = Math.sin(direction) * 3.6;
            b.vz = Math.cos(direction) * 3.6;
            b.lastTouch = null;
            b.cooldown = 0.3;
          }
        }
      }
      if (d.balls.length === 2) {
        const b = d.balls[0],
          c = d.balls[1],
          dx = c.x - b.x,
          dz = c.z - b.z,
          l = Math.hypot(dx, dz);
        if (l < 0.35 && l > 0.001) {
          const nx = dx / l,
            nz = dz / l,
            v = (b.vx - c.vx) * nx + (b.vz - c.vz) * nz;
          if (v > 0) {
            b.vx -= v * nx;
            b.vz -= v * nz;
            c.vx += v * nx;
            c.vz += v * nz;
          }
          b.x -= (nx * (0.35 - l)) / 2;
          b.z -= (nz * (0.35 - l)) / 2;
          c.x += (nx * (0.35 - l)) / 2;
          c.z += (nz * (0.35 - l)) / 2;
        }
      }
    }
    if (a.players.filter((p) => p.alive).length <= 1 && a.elapsed > 1) {
      const p = a.players.find((p) => p.alive);
      if (p) p.score += 40 - a.elapsed + 10;
      a.complete = true;
    }
    renderBilliards(a);
  },
  act() {
    return false;
  },
  bot(a, id) {
    const p = living(a, id);
    if (!p) return {};
    const d = data<BilliardData>(a),
      s = playerData<Paddle>(p);
    const b = [...d.balls].sort((x, y) => Math.hypot(y.x, y.z) - Math.hypot(x.x, x.z))[0];
    const target = Math.atan2(b.x + b.vx * 0.25, b.z + b.vz * 0.25),
      delta = angleDifference(target, s.center + s.offset);
    return {
      input: { moveX: clamp(delta * 4, -1, 1), held: Math.hypot(b.x, b.z) < 3 },
    };
  },
};

// BANQUET — gravity, stack support, sliding friction and a shared spring table.
type DishKind = 'cup' | 'plate' | 'teapot';
interface Dish {
  id: string;
  kind: DishKind;
  owner: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  height: number;
  mass: number;
  settled: number;
  fallen: boolean;
  support: string | null;
}
interface TableData {
  dishes: Dish[];
  serial: number;
  tiltX: number;
  tiltZ: number;
  tiltVX: number;
  tiltVZ: number;
  locked: boolean;
}
interface BanquetPlayer {
  inventory: Record<DishKind, number>;
  cooldown: number;
  danger: number;
  best: number;
  nextBotPlace?: number;
}
const dishSizes: Record<DishKind, { radius: number; height: number; mass: number }> = {
  cup: { radius: 0.24, height: 0.43, mass: 0.55 },
  plate: { radius: 0.52, height: 0.12, mass: 0.7 },
  teapot: { radius: 0.4, height: 0.48, mass: 2.4 },
};
function tableY(d: TableData, x: number, z: number) {
  return 1 + Math.sin(d.tiltX) * z - Math.sin(d.tiltZ) * x;
}
function renderBanquet(a: Arena) {
  const d = data<TableData>(a);
  a.entities = [
    entity('banquet-table', 'table', 0, 1, 0, {
      sx: 7.6,
      sy: 0.25,
      sz: 7.6,
      data: { tiltX: d.tiltX, tiltZ: d.tiltZ },
    }),
    ...d.dishes
      .filter((q) => q.y > -4)
      .map((q) =>
        entity(q.id, q.kind, q.x, q.y, q.z, {
          owner: q.owner,
          color: COLORS[a.players.find((p) => p.id === q.owner)!.seat],
          sx: q.radius * 2,
          sy: q.height,
          sz: q.radius * 2,
          data: {
            tiltX: d.tiltX,
            tiltZ: d.tiltZ,
            settled: q.settled > 1,
            fallen: q.fallen,
          },
        }),
      ),
    ...a.players.map((p) =>
      entity(`plate-${p.id}`, 'platform', p.x, -0.1, p.z, {
        sx: 1.3,
        sy: 0.25,
        sz: 1.3,
        color: COLORS[p.seat],
        data: { danger: playerData<BanquetPlayer>(p).danger, fallen: !p.alive },
      }),
    ),
  ];
}
const banquet: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('banquet', seed, players, variant, 40);
    spreadPlayers(a.players, 4.6);
    install<TableData>(a, {
      dishes: [],
      serial: 0,
      tiltX: 0,
      tiltZ: 0,
      tiltVX: 0,
      tiltVZ: 0,
      locked: false,
    });
    for (const p of a.players) {
      p.data = {
        inventory: { cup: 6, plate: 3, teapot: 1 },
        cooldown: 0,
        danger: 0,
        best: 0,
      };
      p.pose = 'balance';
    }
    renderBanquet(a);
    return a;
  },
  step(a, dt) {
    const d = data<TableData>(a);
    d.locked = a.elapsed >= 35;
    const count = Math.ceil(dt / 0.0125);
    for (let k = 0; k < count; k++) {
      const h = dt / count;
      const supported = d.dishes.filter((q) => !q.fallen && q.settled > 0.1);
      const mass = supported.reduce((s, q) => s + q.mass, 0) + 12;
      const cx = supported.reduce((s, q) => s + q.x * q.mass, 0) / mass,
        cz = supported.reduce((s, q) => s + q.z * q.mass, 0) / mass;
      const sensitivity = 0.4 + (a.variant % 3) * 0.04;
      d.tiltVX += (cz * sensitivity - d.tiltX * 2.9 - d.tiltVX * 1.7) * h;
      d.tiltVZ += (-cx * sensitivity - d.tiltZ * 2.9 - d.tiltVZ * 1.7) * h;
      d.tiltX = clamp(d.tiltX + d.tiltVX * h, -0.32, 0.32);
      d.tiltZ = clamp(d.tiltZ + d.tiltVZ * h, -0.32, 0.32);
      const ordered = [...d.dishes].sort((x, y) => x.y - y.y);
      for (const q of ordered) {
        if (q.fallen) {
          q.vy -= 9 * h;
          q.y += q.vy * h;
          continue;
        }
        const oldY = q.y;
        q.vy -= 9 * h;
        q.y += q.vy * h;
        if (q.settled > 0.02) {
          const elevation = Math.max(0, q.y - 1);
          q.vx += Math.sin(d.tiltZ) * h * (3 + elevation);
          q.vz -= Math.sin(d.tiltX) * h * (3 + elevation);
          const friction = Math.exp(-h * (Math.hypot(d.tiltX, d.tiltZ) < 0.06 ? 8 : 1.5));
          q.vx *= friction;
          q.vz *= friction;
        }
        q.x += q.vx * h;
        q.z += q.vz * h;
        let surface = tableY(d, q.x, q.z);
        let support: string | null = null;
        const r = Math.hypot(q.x, q.z);
        for (const lower of ordered) {
          if (lower.id === q.id || lower.fallen || lower.y >= oldY - 0.02) continue;
          const overlap = dist(q, lower);
          const top = lower.y + lower.height / 2;
          if (
            overlap < Math.max(0.06, lower.radius - q.radius * 0.33) &&
            oldY - q.height / 2 >= top - 0.13 &&
            top > surface
          ) {
            surface = top;
            support = lower.id;
          }
        }
        if (r < 3.65 - q.radius * 0.35 && q.y - q.height / 2 <= surface && q.vy <= 0) {
          q.y = surface + q.height / 2;
          q.vy = 0;
          q.settled += h;
          q.support = support;
          if (support) {
            const lower = d.dishes.find((s) => s.id === support)!;
            q.vx += lower.vx * h * 3;
            q.vz += lower.vz * h * 3;
          }
        } else {
          q.settled = 0;
          q.support = null;
        }
        if (r > 3.8 || q.y < 0.25) {
          q.fallen = true;
          emit(a, 'dish-break', q.owner);
        }
      }
      for (let i = 0; i < d.dishes.length; i++)
        for (let j = i + 1; j < d.dishes.length; j++) {
          const x = d.dishes[i],
            y = d.dishes[j];
          if (x.fallen || y.fallen || Math.abs(x.y - y.y) > (x.height + y.height) * 0.38) continue;
          const dd = dist(x, y),
            rr = (x.radius + y.radius) * 0.9;
          if (dd < rr) {
            const angle = dd > 0.001 ? Math.atan2(y.z - x.z, y.x - x.x) : (i + j) * 2.4;
            const nx = Math.cos(angle),
              nz = Math.sin(angle),
              correction = (rr - dd) * 0.35;
            x.x -= nx * correction;
            y.x += nx * correction;
            x.z -= nz * correction;
            y.z += nz * correction;
            const v = (x.vx - y.vx) * nx + (x.vz - y.vz) * nz;
            if (v > 0) {
              const impulse = v / (1 / x.mass + 1 / y.mass);
              x.vx -= (impulse / x.mass) * nx;
              x.vz -= (impulse / x.mass) * nz;
              y.vx += (impulse / y.mass) * nx;
              y.vz += (impulse / y.mass) * nz;
            }
          }
        }
    }
    for (const p of a.players) {
      const b = playerData<BanquetPlayer>(p);
      b.cooldown = Math.max(0, b.cooldown - dt);
      const owned = d.dishes.filter((q) => q.owner === p.id && !q.fallen && q.settled > 0.6);
      p.score = owned.reduce(
        (total, q) =>
          total + (q.kind === 'cup' ? 10 + Math.max(0, q.y - 1) * 14 : q.kind === 'teapot' ? 4 : 2),
        0,
      );
      p.progress = owned.filter((q) => q.kind === 'cup').length;
      b.best = Math.max(b.best, p.score);
      const localTilt = Math.abs(
        Math.sin(d.tiltX) * Math.cos((p.seat / a.players.length) * TAU) -
          Math.sin(d.tiltZ) * Math.sin((p.seat / a.players.length) * TAU),
      );
      b.danger = clamp(b.danger + (localTilt > 0.18 ? dt * 0.7 : -dt * 0.25), 0, 1);
      if (b.danger >= 1 && p.alive) eliminate(a, p, 'fall');
      if (!p.alive) p.score *= 0.5;
    }
    renderBanquet(a);
  },
  act(a, id, action) {
    const p = living(a, id);
    if (!p || action.kind !== 'place' || !finite(action.x) || !finite(action.z)) return false;
    const d = data<TableData>(a),
      b = playerData<BanquetPlayer>(p),
      kind = action.target as DishKind;
    if (
      d.locked ||
      a.elapsed >= 35 ||
      b.cooldown > 0 ||
      !Object.hasOwn(dishSizes, kind) ||
      b.inventory[kind] <= 0
    )
      return false;
    const x = action.x,
      z = action.z,
      r = Math.hypot(x, z),
      sector = TAU / a.players.length,
      angle = Math.atan2(x, z);
    if (
      r < 0.7 ||
      r > 3.35 ||
      Math.abs(angleDifference(angle, (p.seat / a.players.length) * TAU)) > sector * 0.46
    )
      return false;
    const size = dishSizes[kind];
    const highest = Math.max(
      1,
      ...d.dishes
        .filter((q) => !q.fallen && dist(q, { x, z }) < q.radius + size.radius)
        .map((q) => q.y + q.height / 2),
    );
    if (highest > 4.8) return false;
    d.dishes.push({
      id: `dish-${++d.serial}`,
      kind,
      owner: id,
      x,
      y: highest + 0.7 + size.height / 2,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      ...size,
      settled: 0,
      fallen: false,
      support: null,
    });
    b.inventory[kind]--;
    b.cooldown = 0.6;
    emit(a, 'place', id);
    renderBanquet(a);
    return true;
  },
  bot(a, id) {
    const p = living(a, id);
    if (!p) return {};
    const d = data<TableData>(a),
      b = playerData<BanquetPlayer>(p);
    // Practice bots need time between decisions so a new player can inspect
    // the sector, choose a dish, and see the effect of the first placement.
    if (d.locked || b.cooldown > 0 || a.elapsed < (b.nextBotPlace ?? 2.5)) return {};
    const sector = (p.seat / a.players.length) * TAU;
    const base = d.dishes.filter((q) => q.owner === id && !q.fallen).sort((x, y) => y.y - x.y)[0];
    let kind: DishKind = b.inventory.plate > 0 && (!base || base.kind === 'cup') ? 'plate' : 'cup';
    if (b.inventory[kind] === 0)
      kind = b.inventory.cup > 0 ? 'cup' : b.inventory.plate > 0 ? 'plate' : 'teapot';
    if (b.inventory[kind] === 0) return {};
    b.nextBotPlace = a.elapsed + 3;
    const radius = base && base.y < 3.6 ? Math.hypot(base.x, base.z) : 1.8;
    const t =
      base && base.y < 3.6
        ? Math.atan2(base.x, base.z)
        : sector + Math.sin(a.elapsed + id.length) * 0.12;
    return {
      action: {
        kind: 'place',
        target: kind,
        x: Math.sin(t) * radius,
        z: Math.cos(t) * radius,
      },
    };
  },
};

export const physicalModules: Partial<Record<GameId, GameModule>> = {
  ricochet,
  'full-house': fullHouse,
  chandeliers,
  lift,
  billiards,
  banquet,
};

/** Exported only for focused geometry/physics tests and documentation, never a client cheat API. */
export const physicalInternals = { segmentDistance, angleDifference };
