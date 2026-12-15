import type { Episode } from './film';

/** All rule deadlines are inclusive integer ticks. X points right, Z down. */
export const HZ = 30;
export const GAME = 'walking-crowns';
export const RULES = 'walking-crowns@1';
export const CONTENT = 'walking-crowns-valley@1';
export const WIRE = 'walking-crowns-live@1';
export const ROUND = 280 * HZ;
export const SPACE = 2.1;
export const SPEED = 4.8;
export const MAX_ROW = 7;
export const TURN = 9 * HZ;
export const FOLD = 3 * HZ;
export const REISSUE = 4 * HZ;
export type Point = { x: number; z: number };
export type Family = 0 | 1 | 2;
export type House = { id: number; family: Family };
export type Body = House & Point & { yaw: number; travel: number };
export type Phase = 'start' | 'run' | 'rest' | 'result';
export type Gate = 0 | 1 | 2;
export type Control = Point & { flip?: boolean; ready?: boolean };
export type Draw = House & Point & { due: number; special?: boolean };
export type Wanderer = House & Point & { boat?: number };
export type Street = {
  row: Body[];
  /** Corners from the preceding house to this one, excluding endpoints. */
  bends: Point[][];
  /** Walked ground immediately behind the last shoe. */
  wake: Point[];
  velocity: Point;
  turnAt: number;
  safeUntil: number;
  score: number;
  ready: boolean;
  returns: number;
  sets: number;
  taken: number;
  lost: number;
  night: number;
  roundStart: number;
};
export type Encounter = {
  tick:number;
  seat:number;
  opponent:number;
  kind:'save' | 'steal' | 'risk';
  value:number;
  round:number;
  king:House;
  caught?:House;
  before?:number;
  paid?:number;
  paidAt?:number;
  /** The original street ended without a linked receipt. */
  ended?:boolean;
  turned?:boolean;
  relief?:boolean;
  opponentRelief?:boolean;
};
export type Span = Point & {
  index: number;
  round: number;
  gate: 0 | 1;
  width: number;
  started: number;
  opens: number;
  authors: { seat: number; houses: House[]; relief?: boolean }[];
  passages: number[];
  story?: Encounter;
};
export type Change = (
  | { kind: 'flip'; from: Body; to: Body; value: number; before: number; opponent: number }
  | { kind: 'take'; house: Wanderer }
  | { kind: 'cut'; opponent: number; house: Body; at: Point; before: number; after: number }
  | { kind: 'deliver'; gate: Gate; value: number; king: House; sold: Body[]; span: number }
  | { kind: 'open' | 'cross'; span: number }
  | { kind: 'last' | 'neutral' | 'bell' | 'turnWind' | 'change' | 'finish' | 'market' }
);
export type Tale = Change & { seat: number; tick: number; serial: number; relief?:boolean; opponentRelief?:boolean };
export type Valley = {
  layout: number;
  tick: number;
  until: number;
  round: number;
  phase: Phase;
  streets: Street[];
  bridges: Span[];
  free: Wanderer[];
  next: Draw[];
  events: Tale[];
  serial: number;
  priority: number;
  districts: { seat: number; gate: Gate; counts: number[] }[];
  highlight: Tale | null;
  episode?: Episode;
};
export type World = Valley & {
  /** Server and local solo state only. Hidden bag and random stream never go on the wire. */
  seed: number;
  rng: number;
  serialHouse: number;
  bag: Family[];
  pending: Draw[];
  onBridge: number[];
  training?: boolean;
};
export const stop: Control = { x: 0, z: 0 };
export function price(row: readonly Pick<House, 'family'>[], reverse = false) {
  const count = [0, 0, 0];
  const end = row.length - Number(reverse);
  for (let i = reverse ? 0 : 1; i < end; i++) count[row[i].family]++;
  return Math.max(0, row.length - 1) + 3 * Math.min(count[0], count[1], count[2]);
}
export function champions(w: Valley) {
  const best = Math.max(...w.streets.map(s => s.score));
  return w.streets.flatMap((s, i) => s.score === best ? [i] : []);
}
export const remaining = (w: Valley) => Math.max(0, w.until - w.tick);
export const elapsed = (w: Valley) => w.phase === 'run' ? ROUND - remaining(w) : 0;
export const parade = (w: Valley) => w.round === 5 && (w.phase === 'result' || (w.phase === 'run' && remaining(w) <= 60 * HZ));
export const speed = (s: Street) => SPEED * (1 - 0.02 * Math.min(6, s.row.length - 1));
export const body = (h: House, p: Point, yaw = 0): Body =>
  ({ id: h.id, family: h.family, x: p.x, z: p.z, yaw, travel: 0 });
export function record(w: Valley, seat: number, event: Change) {
  const tale = { ...event, seat, tick: w.tick, serial: ++w.serial };
  w.events.push(tale);
  if (w.events.length > 24) w.events.shift();
  if (event.kind === 'deliver' || event.kind === 'cut' || (event.kind === 'flip' && event.opponent !== -1)) {
    const rank = (e: Change) => e.kind === 'deliver' ? e.value + Number(e.span >= 0) * 5 :
      e.kind === 'cut' ? 5 + e.before - e.after : 5;
    if (!w.highlight || rank(event) >= rank(w.highlight)) w.highlight = tale;
  }
}
