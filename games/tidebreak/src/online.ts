import type { Drive, Effect, Race } from './race';

export const paints = ['#ff3919', '#009dff', '#ffe810', '#ba60ff', '#00e8ac', '#edf7fc'];
export type Phase = 'garage' | 'start' | 'race' | 'result';
export type Controls = Drive & { hull: number; ready: boolean };
export type RaceView = {
  phase: Phase;
  remaining: number;
  me: number;
  race: Race;
  pilots: {
    name: string;
    hull: number;
    ready: boolean;
    online: boolean;
    seat: number;
    finish: number;
    distance: number;
  }[];
  events: { id: number; kind: Effect }[];
};
export type Connection = { roomId: string; matchId: string; locale: string };
export type Garage = {
  title: string;
  track: number;
  capacity: number;
  host: boolean;
  me: number;
  pilots: { name: string; hull: number; ready: boolean; voted: boolean; id: string }[];
  state: 'lobby' | 'starting' | 'playing' | 'finished' | 'cancelled';
  invite: string;
  mode: 'settings' | 'invite' | '';
  act: (action: 'pilot' | 'vote' | 'invite' | 'revoke' | 'edit' | 'add' | 'settings' | 'kick' | 'leave' | 'cancel', data?: Record<string, unknown>) => void;
};
export type Friends = {
  create: (track: number, hull: number) => void;
  busy: boolean;
  failed: boolean;
  room?: Garage;
};
export const order = (a: RaceView['pilots'][number], b: RaceView['pilots'][number]) =>
  (a.finish || Infinity) - (b.finish || Infinity) || b.distance - a.distance || a.seat - b.seat;
