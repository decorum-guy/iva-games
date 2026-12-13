import type { Pilot, Race, Effect } from './race';

export const powers = ['peel', 'pulse', 'mega', 'storm', 'shield', 'nova'] as const;
export type Power = (typeof powers)[number];
export const duration = { peel: 0.7, pulse: 3.2, mega: 5, storm: 1.15, shield: 7, nova: 1.15 };
export const pack = () => ({
  item: '' as Power | '',
  serial: 0,
  rollTime: 0,
  active: '' as Power | '',
  left: 0,
  stun: 0,
  spin: 0,
  shock: 0,
  immunity: 0,
  ripple: 0,
  collected: 0,
});
export type Peel = { s: number; x: number; life: number };
export const size = (p: Pilot) =>
  p.active === 'mega' ? 1 + 0.68 * Math.min(1, p.left * 2.5, (duration.mega - p.left) * 3) : 1;
export const protectedBy = (p: Pilot) => p.active === 'shield' || p.active === 'mega';
export const slots = [-12, 0, 12];
export const stations = [96, 638, 1240, 1840, 2370, 2900, 3380, 3830, 4320];
export const pickupWidth = 4.65;
export function draw(seed: number, station: number, seat: number): Power {
  let n = (seed ^ Math.imul(station, 0x9e3779b9) ^ Math.imul(seat + 1, 0x85ebca6b)) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return powers[((n ^ (n >>> 16)) >>> 0) % powers.length];
}

function strike(victim: Pilot, kind: 'peel' | 'storm' | 'nova' | 'mega') {
  if (victim.finished || victim.immunity > 0) return;
  if (protectedBy(victim)) {
    victim.ripple = 0.6;
    if (victim.active === 'shield') victim.left = Math.min(victim.left, 0.6);
    victim.immunity = 1;
    return;
  }
  victim.speed *= kind === 'storm' ? 0.53 : 0.64;
  victim.stun = kind === 'storm' ? 0.87 : 0.64;
  victim.immunity = 2.8;
  if (kind === 'storm') victim.shock = 0.87;
  else victim.spin = 0.64;
}
export function barge(a: Pilot, b: Pilot) {
  if (a.active === 'mega') strike(b, 'mega');
  if (b.active === 'mega') strike(a, 'mega');
}
export function tickPower(
  world: Race,
  p: Pilot,
  dt: number,
  use: number | undefined,
  bot: boolean,
  emit: (kind: Effect) => void,
) {
  for (const key of ['rollTime', 'left', 'stun', 'spin', 'shock', 'immunity', 'ripple'] as const)
    p[key] = Math.max(0, p[key] - dt);
  if (!p.left) p.active = '';
  if (p.item && p.rollTime <= 0 && !p.active && (bot || use === p.serial)) {
    const what = p.item;
    p.active = what;
    p.left = duration[what];
    p.item = '';
    if (!bot) emit(what);
    if (what === 'peel') {
      for (const offset of [-4, 0, 4])
        world.peels.push({
          s: p.s - 7 - Math.abs(offset),
          x: Math.min(16, Math.max(-16, p.x + offset)),
          life: 12,
        });
    }
    if (what === 'storm') {
      const foes = world.racers.filter((b) => b !== p && !b.finished);
      // Strike the closest pilot ahead. The leader can repel a pursuer.
      const target =
        foes.filter((b) => b.s >= p.s).sort((a, b) => a.s - b.s)[0] ?? foes.sort((a, b) => b.s - a.s)[0];
      if (target) strike(target, what);
    }
    if (what === 'nova') {
      for (const b of world.racers) if (b !== p && Math.hypot(p.s - b.s, p.x - b.x) < 78) strike(b, what);
    }
  }
}
export function cross(
  world: Race,
  p: Pilot,
  from: number,
  boxes: number[],
  bot: boolean,
  emit: (kind: Effect) => void,
) {
  if (!p.item && slots.some((x) => Math.abs(p.x - x) < pickupWidth)) {
    const i = boxes.findIndex((s) => from < s && s <= p.s);
    if (i !== -1) {
      p.serial = i + 1;
      p.item = draw(world.seed, p.serial, p.id);
      p.rollTime = bot ? 2.1 + p.id * 0.33 : 0.65;
      p.collected++;
      if (!bot) emit('pickup');
    }
  }
  if (p.height < 1.6) {
    for (const peel of world.peels)
      if (peel.life > 0 && from < peel.s && peel.s <= p.s && Math.abs(peel.x - p.x) < 3.15) {
        peel.life = 0;
        strike(p, 'peel');
      }
  }
}
