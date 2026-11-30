import { describe, expect, it } from 'vitest';
import type { Arena, GameId, GamePlayer, HotelInput } from '../types';
import { neutralInput } from '../game-utils';
import { physicalInternals, physicalModules } from './physical';
import { advanceHotel, applyHotelAction, createHotelState, getHotelView } from '../engine';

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
  it('does not let practice bots shoot before a new guest can move and fire', () => {
    const a = arena('ricochet');
    const bot = physicalModules.ricochet!.bot!;
    expect(bot(a, 'p1').input?.held).toBe(false);
    a.elapsed = 4.9;
    expect(bot(a, 'p1').input?.held).toBe(false);
    a.elapsed = 5.1;
    expect(bot(a, 'p1').input?.held).toBe(true);
  });
  it('accepts the first aimed shot as soon as play begins', () => {
    const a = arena('ricochet'), p = a.players[0];
    expect(act(a, p.id, { kind: 'fire', x: -p.x, z: -p.z })).toBe(true);
    expect(p.data.ammo).toBe(2);
    expect(a.events.some((event) => event.type === 'shot' && event.playerId === p.id)).toBe(true);
  });
  it('solid ammunition stands stop movement while remaining close enough to reload', () => {
    const a = arena('ricochet'), p = a.players[0];
    p.x = 0; p.z = 2.8; p.data.ammo = 0;
    step(a, 1, { p0: { ...neutralInput(''), moveZ: 1 } });
    expect(p.z).toBeCloseTo(3.8 - 0.325 - 0.3, 8);
    expect(act(a, p.id, { kind: 'reload' })).toBe(true);
  });
  it('square cover corners stop guests and shots until the cover retracts', () => {
    const a = arena('ricochet'), p = a.players[0];
    const c = { x: -1.55, z: -0.7 };
    p.x = c.x + 0.7; p.z = c.z + 0.7;
    step(a, 0.05);
    expect(Math.hypot(p.x - c.x - 0.65, p.z - c.z - 0.65)).toBeCloseTo(0.3, 7);
    const bullets = a.data.bullets as { id: string; owner: string; x: number; z: number; vx: number; vz: number; age: number; bounce: number }[];
    // This path cuts the visible square's top corner, outside its old circle.
    bullets.push({ id: 'corner-shot', owner: p.id, x: c.x + 0.5, z: c.z + 0.8, vx: 0, vz: -11, age: 0, bounce: 0 });
    step(a, 0.05);
    expect((a.data.bullets as unknown[])).toHaveLength(0);
    a.elapsed = 21;
    p.x = c.x; p.z = c.z;
    step(a, 0.05);
    expect([p.x, p.z]).toEqual([c.x, c.z]);
  });
  it('opposing guests stop at contact and can shoot the close opponent', () => {
    const a = arena('ricochet'), [p, q] = a.players;
    p.x = -0.5; p.z = 2; q.x = 0.5; q.z = 2;
    step(a, 1, {
      p0: { ...neutralInput(''), moveX: 1 },
      p1: { ...neutralInput(''), moveX: -1 },
    });
    expect(q.x - p.x).toBeCloseTo(0.6, 7);
    expect(act(a, p.id, { kind: 'fire', x: q.x, z: q.z })).toBe(true);
    step(a, 0.05);
    expect(q.alive).toBe(false);
  });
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
      a.data.squads as {
        x: number;
        z: number;
        tx: number;
        tz: number;
        hp: number;
      }[]
    )[0];
    squad.x = squad.tx = hazard.x;
    squad.z = squad.tz = hazard.z;
    step(a, 1.3);
    expect(squad.hp).toBe(0);
    expect(a.events.some((e) => e.type === 'crush')).toBe(true);
  });
});

describe('Chandeliers', () => {
  it('presents old active and terminal saves at the raised grip before any simulation step', () => {
    const state = createHotelState({
      seed: 21,
      participants: [0, 1].map((seatIndex) => ({
        participantId: `bot-${seatIndex}`,
        playerId: null,
        displayName: 'Computer',
        seatIndex,
        controller: {
          kind: 'bot' as const,
          botProfileId: 'hotel',
          botVersion: 'v1',
          difficulty: 'normal' as const,
        },
      })),
      settings: { mode: 'custom', playlist: [{ gameId: 'chandeliers', rounds: 1 }] },
    });
    applyHotelAction(state, 'bot-0', { phaseId: state.phaseId, action: { kind: 'ready' } });
    const snapshots = [structuredClone(state)];
    for (let tick = 0; tick < 801 && state.phase === 'playing'; tick++) advanceHotel(state, 50);
    expect(state.phase).toBe('round-result');
    snapshots.push(structuredClone(state));
    for (let transition = 0; transition < 3 && state.phase !== 'finished'; transition++)
      applyHotelAction(state, 'bot-0', { phaseId: state.phaseId, action: { kind: 'ready' } });
    expect(state.phase).toBe('finished');
    snapshots.push(structuredClone(state));

    for (const saved of snapshots) {
      delete saved.arena.data.handHeight;
      for (const anchor of saved.arena.data.anchors as { y: number }[]) anchor.y -= 0.83;
      for (const e of saved.arena.entities) {
        if (e.kind === 'chandelier' || e.kind === 'rope') e.y -= 0.83;
        if (e.kind === 'rope') e.data!.toY = Number(e.data!.toY) - 0.83;
      }
      saved.arena.secrets = { privateMarker: 'must never reach the client' };
      const before = structuredClone(saved);
      const first = getHotelView(saved, 'bot-0');
      expect(first.phase).toBe(saved.phase);
      expect(first.arena.seed).toBe(0);
      expect(first.arena.secrets).toEqual({});
      expect(first.arena.data.handHeight).toBe(1.48);
      for (const e of first.arena.entities) {
        if (e.kind === 'chandelier') expect(e.y).toBeCloseTo(5.43, 10);
        if (e.kind === 'rope') {
          const owner = first.arena.players.find((p) => p.id === e.owner)!;
          expect(e.y).toBeCloseTo(5.43, 10);
          expect(e.data?.toY).toBeCloseTo(owner.y + 1.48, 10);
        }
      }
      expect(first.arena.players).toEqual(before.arena.players);
      expect(getHotelView(saved, 'bot-0')).toEqual(first);
      expect(saved).toEqual(before);
    }
  });
  it('restores legacy suspension checkpoints without moving guests or changing their rope lengths', () => {
    const current = arena('chandeliers', 6);
    step(current, 0.6);
    const restored = structuredClone(current);
    const anchors = restored.data.anchors as { y: number }[];
    for (const anchor of anchors) anchor.y -= 0.83;
    delete restored.data.handHeight;
    for (let frame = 0; frame < 60; frame++) {
      step(current, 1 / 60);
      step(restored, 1 / 60);
      for (const [i, p] of restored.players.entries()) {
        const expected = current.players[i];
        for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const)
          expect(p[key]).toBeCloseTo(expected[key], 10);
        expect(p.data.length).toBe(expected.data.length);
        const rope = restored.entities.find((e) => e.id === `rope-${p.id}`)!;
        expect(rope.data?.toY).toBeCloseTo(p.y + 1.48, 9);
      }
      // Reading and advancing the recovered checkpoint cannot translate it twice.
      for (const anchor of anchors) expect(anchor.y).toBeCloseTo(5.43, 10);
    }
  });
  it('six guests begin with separate bodies and remain separate on shared ropes', () => {
    const a = arena('chandeliers', 6);
    for (let frame = 0; frame < 181; frame++) {
      for (const [i, p] of a.players.entries()) for (const q of a.players.slice(i + 1)) {
        // All six are suspended at similar heights; their torso segments overlap.
        expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThanOrEqual(0.679);
      }
      step(a, 1 / 60);
    }
  });
  it('head-on airborne contacts keep bodies separate without a velocity boost', () => {
    const a = arena('chandeliers'), [p, q] = a.players;
    p.x = -0.36; q.x = 0.36;
    for (const guest of [p, q]) {
      guest.y = 2; guest.z = 0; guest.data.anchor = null;
    }
    p.vx = 2; q.vx = -2;
    for (let frame = 0; frame < 12; frame++) {
      step(a, 1 / 60);
      expect(q.x - p.x).toBeGreaterThanOrEqual(0.679);
      for (const guest of [p, q]) expect(Math.hypot(guest.vx, guest.vy, guest.vz)).toBeLessThanOrEqual(2.6 + 1e-9);
    }
    expect(Math.abs(p.vx)).toBeLessThan(0.01);
    expect(Math.abs(q.vx)).toBeLessThan(0.01);
  });
  it('guests can pass above each other when their entire bodies are separated', () => {
    const a = arena('chandeliers'), [p, q] = a.players;
    for (const guest of [p, q]) { guest.x = 0; guest.z = 0; guest.data.anchor = null; }
    p.y = 0; q.y = 2;
    step(a, 0.05);
    expect([p.x, p.z, q.x, q.z]).toEqual([0, 0, 0, 0]);
  });
  it('starts on a constrained rope and only permits nearby anchors', () => {
    const a = arena('chandeliers');
    expect(act(a, 'p0', { kind: 'grapple', target: 'anchor-2-0' })).toBe(false);
    step(a, 1);
    const p = a.players[0],
      anchor = (a.data.anchors as { id: string; x: number; y: number; z: number }[]).find(
        (q) => q.id === p.data.anchor,
      )!;
    // The simulation uses the same attachment point as the rendered rope.
    const rope = a.entities.find((e) => e.id === `rope-${p.id}`)!;
    expect(rope.data?.toY).toBeCloseTo(p.y + 1.48, 9);
    expect(Math.hypot(p.x - anchor.x, p.y + 1.48 - anchor.y, p.z - anchor.z)).toBeCloseTo(
      p.data.length as number,
      3,
    );
  });
  it('captures the current rope length without moving the guest or pulling through a gate', () => {
    const a = arena('chandeliers'),
      p = a.players[0];
    p.x = -2;
    p.y = 1.75;
    p.z = 2.5;
    const before = { x: p.x, y: p.y, z: p.z };
    const capturedLength = Math.hypot(p.x + 2, p.y + 1.48 - 5.43, p.z);
    expect(capturedLength).toBeGreaterThan(3.15);
    expect(act(a, p.id, { kind: 'grapple', target: 'anchor-1-0' })).toBe(true);
    expect({ x: p.x, y: p.y, z: p.z }).toEqual(before);
    expect(p.data.length).toBeCloseTo(capturedLength, 9);
    step(a, 0.05);
    expect(Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z)).toBeLessThanOrEqual(
      2.6 * 0.05 + 1e-9,
    );
    expect(p.data.gate).toBe(0);
  });
  it('a slack rope cannot push a guest away from the anchor like a rigid rod', () => {
    const a = arena('chandeliers'),
      p = a.players[0];
    p.x = -2;
    p.y = 1.75;
    p.z = 2.5;
    act(a, p.id, { kind: 'grapple', target: 'anchor-1-0' });
    const length = Number(p.data.length);
    p.y += 0.25;
    p.z -= 0.25;
    const before = { x: p.x, y: p.y, z: p.z };
    step(a, 0.05);
    expect(Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z)).toBeLessThan(0.03);
    expect(Math.hypot(p.x + 2, p.y + 1.48 - 5.43, p.z)).toBeLessThan(length - 0.2);
  });
  it('releasing preserves momentum instead of adding a repeatable jump boost', () => {
    const a = arena('chandeliers'),
      p = a.players[0];
    p.vx = 0.4;
    p.vy = 1;
    p.vz = -1.8;
    expect(act(a, p.id, { kind: 'release' })).toBe(true);
    expect([p.vx, p.vy, p.vz]).toEqual([0.4, 1, -1.8]);
  });
  it('requires ordered swept crossings within the hoop aperture', () => {
    for (const x of [0, 4]) {
      const a = arena('chandeliers'),
        p = a.players[0];
      p.x = x;
      p.y = 1.7;
      p.z = 1.51;
      p.vz = -1;
      p.data.anchor = null;
      step(a, 0.05);
      expect(p.data.gate).toBe(x === 0 ? 1 : 0);
    }
    const a = arena('chandeliers'),
      p = a.players[0];
    p.x = 0;
    p.y = 1.7;
    p.z = -1.49;
    p.vz = -1;
    p.data.anchor = null;
    step(a, 0.05);
    expect(p.data.gate).toBe(0);
  });
  it('three crossed gates do not finish an airborne guest; the balcony must be landed on', () => {
    const a = arena('chandeliers'),
      p = a.players[0];
    p.x = 0;
    p.y = 1.7;
    p.z = -4.09;
    p.vz = -1;
    p.data.anchor = null;
    p.data.gate = 2;
    step(a, 0.05);
    expect(p.data.gate).toBe(3);
    expect(p.data.finished).toBe(false);
    expect(p.y).toBeGreaterThan(1.6);
    expect(p.score).toBeLessThan(400);
    step(a, 1.5);
    expect(p.data.finished).toBe(true);
    expect(p.score).toBeGreaterThan(400);
    expect(p.score).toBeLessThan(440);
    expect(p.y).toBe(-0.1);
    expect(p.z).toBeGreaterThanOrEqual(-5.15);
    expect(p.z).toBeLessThanOrEqual(-4.15);
    expect(p.z).not.toBe(-4.6);
  });
  it('standing on the far balcony without crossing the gates cannot grant a finish', () => {
    const a = arena('chandeliers'),
      p = a.players[0];
    p.x = 0;
    p.y = 0.2;
    p.z = -4.6;
    p.data.anchor = null;
    step(a, 1);
    expect(p.y).toBe(-0.1);
    expect(p.data.gate).toBe(0);
    expect(p.data.finished).toBe(false);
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
    const anchors = a.data.anchors as {
      id: string;
      strength: number;
      load: number;
    }[];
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
  it('holds the first serve for three seconds so the guest can find the paddle', () => {
    const a = arena('billiards');
    const b = (a.data.balls as { x: number; z: number }[])[0];
    const start = [b.x, b.z];
    step(a, 2.9);
    expect([b.x, b.z]).toEqual(start);
    expect(a.players.every((p) => p.health === 2)).toBe(true);
    step(a, 0.2);
    expect([b.x, b.z]).not.toEqual(start);
  });
  it('paddle contact reverses a moving ball and counts a real block', () => {
    const a = arena('billiards');
    a.elapsed = 3;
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
    a.elapsed = 3;
    const b = (
      a.data.balls as {
        x: number;
        z: number;
        vx: number;
        vz: number;
        cooldown: number;
      }[]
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
  it('gives a new player time to place a dish before practice bots stack theirs', () => {
    const a = arena('banquet');
    const bot = physicalModules.banquet!.bot!;
    expect(bot(a, 'p1').action).toBeUndefined();
    a.elapsed = 2.5;
    expect(bot(a, 'p1').action?.kind).toBe('place');
    a.elapsed = 5.4;
    expect(bot(a, 'p1').action).toBeUndefined();
    a.elapsed = 5.5;
    expect(bot(a, 'p1').action?.kind).toBe('place');
  });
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
      for (const seed of [21, 127, 7029]) {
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
          settings: {
            mode: 'custom',
            playlist: [{ gameId: 'chandeliers', rounds: 1 }],
          },
        });
        applyHotelAction(s, 'bot-0', {
          phaseId: s.phaseId,
          action: { kind: 'ready' },
        });
        const initial = s.arena.players.map((p) => ({
          x: p.x,
          y: p.y,
          z: p.z,
        }));
        let sawDelayedAction = false,
          grappleChanges = 0;
        for (let tick = 0; tick < 801 && s.phase === 'playing'; tick++) {
          const before = s.arena.players.map((p) => ({
            x: p.x,
            y: p.y,
            z: p.z,
            anchor: p.data.anchor,
          }));
          advanceHotel(s, 50);
          sawDelayedAction ||= Object.values(s.pendingBotActions).some(
            (action) => action.executeAt > s.arena.elapsed + 0.05,
          );
          for (const [i, p] of s.arena.players.entries()) {
            expect(
              Math.hypot(p.x - before[i].x, p.y - before[i].y, p.z - before[i].z),
            ).toBeLessThanOrEqual(2.6 * 0.05 + 1e-8);
            if (p.data.anchor && p.data.anchor !== before[i].anchor) grappleChanges++;
            for (const q of s.arena.players.slice(i + 1).filter((q) => p.alive && q.alive)) {
              const verticalGap = Math.max(0, Math.abs(p.y - q.y) - 0.9);
              expect(Math.hypot(p.x - q.x, verticalGap, p.z - q.z)).toBeGreaterThanOrEqual(0.675);
            }
          }
        }
        expect(s.phase).toBe('round-result');
        expect(s.arena.players.every((p) => p.data.finished === true)).toBe(true);
        expect(sawDelayedAction).toBe(true);
        expect(grappleChanges).toBeGreaterThanOrEqual(n * 2);
        for (const [i, p] of s.arena.players.entries()) {
          expect(p.data.gate).toBe(3);
          expect(p.y).toBe(-0.1);
          expect(Number(p.data.finishTime)).toBeGreaterThanOrEqual(
            Math.hypot(p.x - initial[i].x, p.y - initial[i].y, p.z - initial[i].z) / 2.6,
          );
          expect(Number(p.data.finishTime)).toBeLessThan(40);
        }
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
