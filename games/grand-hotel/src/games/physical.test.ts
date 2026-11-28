import { describe, expect, it } from 'vitest';
import type { Arena, GameId, GamePlayer, HotelInput } from '../types';
import { neutralInput } from '../game-utils';
import { physicalInternals, physicalModules } from './physical';
import { advanceHotel, applyHotelAction, createHotelState } from '../engine';

function players(n = 2): GamePlayer[] {
  return Array.from({ length: n }, (_, seat) => ({
    id: `p${seat}`,
    seat,
    name: `Guest ${seat}`,
    bot: true,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    alive: true,
    health: 1,
    score: 0,
    progress: 0,
    pose: 'idle',
    data: {},
  }));
}
function arena(id: GameId, n = 2, seed = 17, variant = 0) {
  return physicalModules[id]!.create(seed, players(n), variant);
}
function step(a: Arena, seconds: number, inputs: Record<string, HotelInput> = {}) {
  const mod = physicalModules[a.gameId]!;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    a.elapsed += 1 / 60;
    mod.step(a, 1 / 60, inputs);
  }
}
function act(
  a: Arena,
  id: string,
  payload: Parameters<NonNullable<typeof physicalModules.ricochet>['act']>[2],
) {
  return physicalModules[a.gameId]!.act(a, id, payload);
}

describe('Grand Hotel physical geometry', () => {
  it('sweeps a fast projectile through a target rather than tunnelling', () => {
    expect(physicalInternals.segmentDistance(0, 0, -5, 0, 5, 0)).toBe(0);
    expect(physicalInternals.segmentDistance(0, 1, -5, 0, 5, 0)).toBe(1);
  });
  it('compares paddle angles correctly at the 2pi seam', () => {
    expect(
      Math.abs(physicalInternals.angleDifference(Math.PI - 0.05, -Math.PI + 0.05)),
    ).toBeCloseTo(0.1);
  });
});

describe('Ricochet', () => {
  for (const count of [2, 3, 4, 5, 6])
    it(`${count} starting guests clear every pedestal, blocker, each other and the arena boundary`, () => {
      const playerRadius = 0.3;
      for (const seed of [1, 17, 123456])
        for (let variant = 0; variant < 10; variant++) {
          const a = arena('ricochet', count, seed, variant);
          const blockers = a.entities.filter((e) => e.kind === 'pedestal' || e.kind === 'cover');
          expect(blockers).toHaveLength(4);
          for (const p of a.players) {
            // Use the circumscribed radius of the rendered rectangular footprint,
            // so a clear circular collider cannot still overlap a visible corner.
            for (const blocker of blockers) {
              const blockerRadius = Math.hypot(blocker.sx!, blocker.sz!) / 2;
              expect(Math.hypot(p.x - blocker.x, p.z - blocker.z)).toBeGreaterThan(
                playerRadius + blockerRadius + 0.1,
              );
            }
            expect(Math.abs(p.x) + playerRadius).toBeLessThan(4.45);
            expect(Math.abs(p.z) + playerRadius).toBeLessThan(4.45);
            for (const other of a.players.filter((q) => q.id !== p.id))
              expect(Math.hypot(p.x - other.x, p.z - other.z)).toBeGreaterThan(
                playerRadius * 2 + 0.1,
              );
          }
          const radii = a.players.map((p) => Math.hypot(p.x, p.z));
          expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(1e-9);
          const angles = a.players.map((p) => Math.atan2(p.x, p.z)).sort((x, y) => x - y);
          for (let i = 1; i < angles.length; i++)
            expect(angles[i] - angles[i - 1]).toBeCloseTo((Math.PI * 2) / count, 9);
        }
    });
  it('reproduces the spawn layout but does not reserve the same geometric slot for one seat', () => {
    const positions = (a: Arena) => a.players.map((p) => [p.x, p.z]);
    expect(positions(arena('ricochet', 6, 123, 0))).toEqual(
      positions(arena('ricochet', 6, 123, 0)),
    );
    const guestStarts = Array.from({ length: 10 }, (_, variant) => {
      const p = arena('ricochet', 6, 123, variant).players[0];
      return `${p.x.toFixed(6)},${p.z.toFixed(6)}`;
    });
    expect(new Set(guestStarts).size).toBeGreaterThan(3);
  });
  it('shoots a visible opponent, spends finite ammo and prevents repeated immediate fire', () => {
    const a = arena('ricochet');
    a.players[0].x = -2;
    a.players[0].z = 2;
    a.players[1].x = 2;
    a.players[1].z = 2;
    step(a, 1);
    expect(act(a, 'p0', { kind: 'fire', x: 2, z: 2 })).toBe(true);
    expect(act(a, 'p0', { kind: 'fire', x: 2, z: 2 })).toBe(false);
    step(a, 0.5);
    expect(a.players[1].alive).toBe(false);
    expect(a.players[0].data.ammo).toBe(2);
    expect(a.players[0].data.kills).toBe(1);
  });
  it('a reflected bullet can hit its own shooter', () => {
    const a = arena('ricochet');
    a.players[0].x = 3.5;
    a.players[0].z = 2.7;
    a.players[1].x = -3;
    a.players[1].z = -3;
    step(a, 1);
    expect(act(a, 'p0', { kind: 'fire', x: 8, z: 2.7 })).toBe(true);
    step(a, 0.5);
    expect(a.players[0].alive).toBe(false);
    expect(a.events.some((e) => e.type === 'ricochet')).toBe(true);
  });
  it('reload requires a real nearby station and elapsed reload time', () => {
    const a = arena('ricochet');
    a.players[0].data.ammo = 0;
    a.players[0].x = 3;
    a.players[0].z = 0;
    expect(act(a, 'p0', { kind: 'reload' })).toBe(false);
    a.players[0].x = 0;
    a.players[0].z = 3.8;
    expect(act(a, 'p0', { kind: 'reload' })).toBe(true);
    step(a, 1);
    expect(a.players[0].data.ammo).toBe(0);
    step(a, 0.3);
    expect(a.players[0].data.ammo).toBe(3);
  });
  it('rejects impossible fire coordinates and unknown player commands', () => {
    const a = arena('ricochet');
    expect(act(a, 'p0', { kind: 'fire', x: NaN, z: 1 })).toBe(false);
    expect(act(a, 'not-a-seat', { kind: 'reload' })).toBe(false);
  });
});

describe('Full House', () => {
  it('orders only owned squads and clamps navigation to the arena', () => {
    const a = arena('full-house');
    expect(act(a, 'p0', { kind: 'select', target: 'squad-1-0' })).toBe(false);
    expect(act(a, 'p0', { kind: 'command', target: 'squad-1-0', x: 0, z: 0 })).toBe(false);
    expect(act(a, 'p0', { kind: 'command', target: 'all', x: 100, z: -100 })).toBe(true);
    const squads = a.data.squads as { owner: string; tx: number; tz: number }[];
    expect(squads.filter((s) => s.owner === 'p0').every((s) => s.tx <= 4.5 && s.tz === -4.5)).toBe(
      true,
    );
  });
  it('captures a point only after presence and scores held time', () => {
    const a = arena('full-house');
    act(a, 'p0', { kind: 'command', target: 'all', x: 0, z: 1.4 });
    step(a, 5);
    const points = a.data.points as { owner: string | null }[];
    expect(points.some((p) => p.owner === 'p0')).toBe(true);
    expect(a.players[0].score).toBeGreaterThan(0);
  });
  it('telegraphed scenery destroys squads in its actual footprint', () => {
    const a = arena('full-house');
    step(a, 5);
    const hazard = a.data.hazard as { x: number; z: number };
    const squad = (
      a.data.squads as { x: number; z: number; tx: number; tz: number; hp: number }[]
    )[0];
    squad.x = squad.tx = hazard.x;
    squad.z = squad.tz = hazard.z;
    step(a, 1.3);
    expect(squad.hp).toBe(0);
    expect(a.events.some((e) => e.type === 'crush')).toBe(true);
  });
});

describe('Chandeliers', () => {
  it('starts on a constrained rope and only permits nearby anchors', () => {
    const a = arena('chandeliers');
    expect(act(a, 'p0', { kind: 'grapple', target: 'anchor-2-0' })).toBe(false);
    step(a, 1);
    const p = a.players[0],
      anchor = (a.data.anchors as { id: string; x: number; y: number; z: number }[]).find(
        (q) => q.id === p.data.anchor,
      )!;
    expect(Math.hypot(p.x - anchor.x, p.y - anchor.y, p.z - anchor.z)).toBeCloseTo(
      p.data.length as number,
      3,
    );
  });
  it('release changes the physical trajectory, and an unrescued fall ends the round', () => {
    const a = arena('chandeliers');
    expect(act(a, 'p0', { kind: 'release' })).toBe(true);
    expect(a.players[0].data.anchor).toBeNull();
    step(a, 3);
    expect(a.players[0].alive).toBe(false);
  });
  it('shared anchors wear faster than solo anchors', () => {
    const a = arena('chandeliers', 4);
    step(a, 3);
    const anchors = a.data.anchors as { id: string; strength: number; load: number }[];
    expect(anchors[0].load).toBe(2);
    expect(anchors[0].strength).toBeLessThan(0.85);
    expect(anchors[2].strength).toBe(1);
  });
});

describe('Lift', () => {
  it('gives every simultaneous starting cabin a passenger before any cabin takes a second one', () => {
    const a = arena('lift', 6);
    step(a, 0.85);
    expect(a.players.every((p) => (p.data.cargo as string[]).length === 1)).toBe(true);
  });
  it('validates destination and cannot load the same shared passenger twice', () => {
    const a = arena('lift');
    expect(act(a, 'p0', { kind: 'floor', value: 8 })).toBe(false);
    expect(act(a, 'p0', { kind: 'floor', value: 1.5 })).toBe(false);
    step(a, 1);
    const cargo = a.players.flatMap((p) => p.data.cargo as string[]);
    expect(new Set(cargo).size).toBe(cargo.length);
    expect(cargo.length).toBeGreaterThan(0);
    expect(a.players.every((p) => (p.data.weight as number) <= 6)).toBe(true);
  });
  it('delivers passengers through real acceleration and docking', () => {
    const a = arena('lift');
    step(a, 1);
    const passenger = (a.data.passengers as { owner: string | null; destination: number }[]).find(
      (q) => q.owner === 'p0',
    )!;
    expect(passenger).toBeTruthy();
    expect(act(a, 'p0', { kind: 'floor', value: passenger.destination })).toBe(true);
    step(a, 12);
    expect(a.players[0].score).toBeGreaterThan(0);
    expect(a.players[0].progress).toBeGreaterThan(0);
  });
  it('manual overspeed impact damages the cabin and ejects its cargo', () => {
    const a = arena('lift');
    step(a, 1);
    a.players[0].y = 0.02;
    a.players[0].vy = -3.5;
    step(a, 0.1, { p0: { ...neutralInput(''), moveZ: 1 } });
    expect(a.players[0].health).toBe(2);
    expect(a.players[0].data.weight).toBe(0);
  });
  it('computer drivers depart after boarding and complete several trips', () => {
    const a = arena('lift', 2, 919),
      mod = physicalModules.lift!,
      input: Record<string, HotelInput> = {};
    for (let tick = 0; tick < 1100; tick++) {
      if (tick % 4 === 0)
        for (const p of a.players) {
          const decision = mod.bot(a, p.id);
          input[p.id] = { ...neutralInput(''), ...decision.input };
          if (decision.action) mod.act(a, p.id, decision.action);
        }
      a.elapsed += 0.05;
      mod.step(a, 0.05, input);
    }
    expect(a.players.reduce((n, p) => n + Number(p.data.delivered), 0)).toBeGreaterThan(10);
  });
});

describe('Billiards', () => {
  it('paddle contact reverses a moving ball and counts a real block', () => {
    const a = arena('billiards');
    const b = (a.data.balls as { x: number; z: number; vx: number; vz: number }[])[0];
    b.x = 0;
    b.z = 3.8;
    b.vx = 0;
    b.vz = 4;
    step(a, 0.1);
    expect(b.vz).toBeLessThan(0);
    expect(a.players[0].data.blocks).toBe(1);
  });
  it('missing the paddle costs lives; eliminated goal becomes a wall', () => {
    const a = arena('billiards', 3);
    const b = (
      a.data.balls as { x: number; z: number; vx: number; vz: number; cooldown: number }[]
    )[0];
    const theta = 0.6;
    for (let n = 0; n < 2; n++) {
      b.x = Math.sin(theta) * 4.6;
      b.z = Math.cos(theta) * 4.6;
      b.vx = Math.sin(theta) * 4;
      b.vz = Math.cos(theta) * 4;
      b.cooldown = 0;
      step(a, 0.05);
    }
    expect(a.players[0].alive).toBe(false);
    b.x = Math.sin(theta) * 4.6;
    b.z = Math.cos(theta) * 4.6;
    b.vx = Math.sin(theta) * 4;
    b.vz = Math.cos(theta) * 4;
    step(a, 0.05);
    expect(b.vx * b.x + b.vz * b.z).toBeLessThan(0);
    expect(a.entities.find((e) => e.id === 'goal-p0')?.data?.closed).toBe(true);
  });
  it('charging and releasing boosts a timed return, not a permanent advantage', () => {
    const a = arena('billiards');
    step(a, 1, { p0: { ...neutralInput(''), held: true } });
    expect(a.players[0].data.charge).toBeGreaterThan(0.9);
    step(a, 0.05);
    expect(a.players[0].data.boost).toBeGreaterThan(0);
    step(a, 0.4);
    expect(a.players[0].data.charge).toBe(0);
  });
});

describe('Banquet', () => {
  it('enforces ownership sectors, inventory, and the last-five-seconds lock', () => {
    const a = arena('banquet');
    expect(act(a, 'p0', { kind: 'place', target: 'cup', x: 0, z: -2 })).toBe(false);
    expect(act(a, 'p0', { kind: 'place', target: 'cup', x: 0, z: 2 })).toBe(true);
    expect(a.players[0].data.inventory).toMatchObject({ cup: 5 });
    expect(act(a, 'p0', { kind: 'place', target: 'cup', x: 0, z: 2 })).toBe(false);
    a.elapsed = 35;
    expect(act(a, 'p1', { kind: 'place', target: 'cup', x: 0, z: -2 })).toBe(false);
  });
  it('scores settled supported dishes, never an airborne placement', () => {
    const a = arena('banquet');
    act(a, 'p0', { kind: 'place', target: 'plate', x: 0, z: 1.8 });
    expect(a.players[0].score).toBe(0);
    step(a, 1.5);
    expect(a.players[0].score).toBeGreaterThan(0);
    expect(act(a, 'p0', { kind: 'place', target: 'cup', x: 0, z: 1.8 })).toBe(true);
    step(a, 1.5);
    expect(a.players[0].score).toBeGreaterThan(12);
    const dishes = a.data.dishes as { kind: string; support: string | null }[];
    expect(dishes.find((q) => q.kind === 'cup')?.support).not.toBeNull();
  });
  it('a heavy off-centre object changes the shared table tilt', () => {
    const a = arena('banquet');
    act(a, 'p0', { kind: 'place', target: 'teapot', x: 0, z: 3 });
    step(a, 3);
    expect(Math.abs(a.data.tiltX as number)).toBeGreaterThan(0.02);
  });
});

describe('Physical match stability', () => {
  for (const n of [2, 6])
    it(`normal delayed computer controls complete the chandelier route with ${n} participants`, () => {
      for (const seed of [21, 127, 6559]) {
        const s = createHotelState({
          seed,
          participants: Array.from({ length: n }, (_, seatIndex) => ({
            participantId: `bot-${seatIndex}`,
            playerId: null,
            displayName: 'Computer',
            seatIndex,
            controller: {
              kind: 'bot',
              botProfileId: 'hotel',
              botVersion: 'v1',
              difficulty: 'normal',
            },
          })),
          settings: { mode: 'custom', playlist: [{ gameId: 'chandeliers', rounds: 1 }] },
        });
        applyHotelAction(s, 'bot-0', { phaseId: s.phaseId, action: { kind: 'ready' } });
        for (let tick = 0; tick < 1000 && s.phase === 'playing'; tick++) advanceHotel(s, 50);
        expect(s.phase).toBe('round-result');
        expect(s.arena.players.some((p) => p.data.finished === true)).toBe(true);
        expect(s.arena.players.every((p) => Number.isFinite(p.score))).toBe(true);
      }
    });
  for (const id of [
    'ricochet',
    'full-house',
    'chandeliers',
    'lift',
    'billiards',
    'banquet',
  ] as const)
    for (const n of [2, 6])
      it(`${id}: ${n} computer seats complete a deterministic finite simulation`, () => {
        const a = arena(id, n, 127, n % 3),
          mod = physicalModules[id]!;
        const input: Record<string, HotelInput> = {};
        let i = 0;
        while (a.elapsed < a.duration && !a.complete) {
          if (i % 12 === 0)
            for (const p of a.players) {
              const decision = mod.bot(a, p.id);
              input[p.id] = { ...neutralInput(''), ...decision.input };
              if (decision.action) mod.act(a, p.id, decision.action);
            }
          a.elapsed += 1 / 60;
          mod.step(a, 1 / 60, input);
          i++;
        }
        for (const p of a.players)
          for (const value of [p.x, p.y, p.z, p.score, p.health])
            expect(Number.isFinite(value)).toBe(true);
        for (const e of a.entities)
          for (const value of [e.x, e.y, e.z]) expect(Number.isFinite(value)).toBe(true);
        expect(a.players.some((p) => p.score > 0)).toBe(true);
        expect(i).toBeLessThanOrEqual(a.duration * 60 + 2);
      });
});
