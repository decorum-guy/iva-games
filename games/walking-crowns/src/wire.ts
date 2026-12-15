import { HZ, type Phase, type Valley } from './model';

export type Visitor = {
  name: string;
  bot: boolean;
  relief?: boolean;
  connected?: boolean;
};
export type Snapshot = { valley: Valley; me: number; visitors: Visitor[] };
/** A turn is a cumulative edge id within the socket epoch. A fresher steering
 * frame can replace an older one without swallowing a Space press. */
export type Hand = {
  x: number;
  z: number;
  turn: number;
  round: number;
  phase: Phase;
  tick: number;
  ready: boolean;
  away: boolean;
};
export const STALE=9;
export const RELIEF=2*HZ;

/** Explicit wire allowlist. The draw pile, RNG, AI memory, credentials,
 * room account IDs and input channels have no representation here. */
export function snapshot(w: Valley, me:number, visitors:Visitor[]):Snapshot {
  const { layout, tick, until, round, phase, streets, bridges, free, next, serial, priority, districts, highlight } = w;
  const events=w.events.filter(e=>tick-e.tick<=HZ*6);
  return structuredClone({
    valley:{layout, tick, until, round, phase, streets, bridges, free, next, serial, priority, districts, highlight, events,
      ...(phase==='result' && w.episode ? {episode:w.episode} : {})},
    me, visitors,
  });
}
const required = ['x','z','turn','round','phase','tick','ready','away'];
function counter(n: unknown) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}
export function isHand(value:unknown):value is Hand {
  if (!value || typeof value!=='object' || Array.isArray(value))return false;
  const fields=Object.keys(value);
  if(fields.length!==required.length || fields.some(k=>!required.includes(k)))return false;
  const h=value as Hand;
  return Number.isFinite(h.x)&&Math.abs(h.x)<=1&&Number.isFinite(h.z)&&Math.abs(h.z)<=1&&
    counter(h.tick)&&counter(h.turn)&&counter(h.round)&&h.round>=1&&h.round<=5&&
    ['start','run','rest','result'].includes(h.phase)&&typeof h.ready==='boolean'&&typeof h.away==='boolean';
}
