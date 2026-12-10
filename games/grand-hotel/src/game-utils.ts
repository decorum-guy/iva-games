import type { Arena, Entity, GameId, GamePlayer, HotelInput } from './types';
export const COLORS = ['#dfaa54', '#43cbb5', '#ed6a76', '#8d93ef', '#e3dbba', '#ea9364'];
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function baseArena(
  gameId: GameId,
  seed: number,
  players: GamePlayer[],
  variant: number,
  duration: number
): Arena {
  return {
    gameId,
    seed,
    elapsed: 0,
    duration,
    variant,
    players: structuredClone(players),
    entities: [],
    data: {},
    secrets: {},
    events: [],
    eventSeq: 0,
    complete: false,
    success: false,
  };
}
export function emit(a: Arena, type: string, playerId?: string, text?: string) {
  a.events.push({ id: ++a.eventSeq, type, playerId, text });
  if (a.events.length > 20) a.events.shift();
}
export function eliminate(a: Arena, p: GamePlayer, reason = 'fall') {
  if (!p.alive) return;
  p.alive = false;
  p.health = 0;
  p.pose = reason;
  emit(a, reason, p.id);
}
export function move(p: GamePlayer, i: HotelInput | undefined, dt: number, speed = 3.2, limit = 5) {
  if (!p.alive || !i) return;
  const n = Math.max(1, Math.hypot(i.moveX, i.moveZ));
  p.vx = (i.moveX / n) * speed;
  p.vz = (i.moveZ / n) * speed;
  p.x = clamp(p.x + p.vx * dt, -limit, limit);
  p.z = clamp(p.z + p.vz * dt, -limit, limit);
  if (Math.hypot(p.vx, p.vz) > 0.1) p.angle = Math.atan2(p.vx, p.vz);
}
export function entity(
  id: string,
  kind: string,
  x: number,
  y: number,
  z: number,
  extra: Partial<Entity> = {}
): Entity {
  return { id, kind, x, y, z, ...extra };
}
export function publicArena(a: Arena) {
  const result = structuredClone(a);
  result.secrets = {};
  return result;
}
export const neutralInput = (phaseId: string): HotelInput => ({
  phaseId,
  moveX: 0,
  moveZ: 0,
  aimX: 0,
  aimZ: 0,
  held: false,
  secondary: false,
});
export function spreadPlayers(players: GamePlayer[], radius = 3.8) {
  for (const p of players) {
    const t = (p.seat / players.length) * Math.PI * 2;
    p.x = Math.sin(t) * radius;
    p.z = Math.cos(t) * radius;
    p.angle = t + Math.PI;
  }
}
