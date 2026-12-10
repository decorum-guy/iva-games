import type { BotDifficulty, Participant } from '@iva-games/session-kit';
export type Locale = 'ru' | 'en';
export type LocalText = { ru: string; en: string };
export const GAME_IDS = [
  'second-take',
  'ricochet',
  'full-house',
  'chandeliers',
  'lift',
  'prompter',
  'waltz',
  'shadows',
  'billiards',
  'ballet',
  'banquet',
  'silent-cinema',
] as const;
export type GameId = (typeof GAME_IDS)[number];
export interface GameDefinition {
  id: GameId;
  name: LocalText;
  subtitle: LocalText;
  description: LocalText;
  instructions: LocalText[];
  controls: LocalText;
  skill: LocalText;
  seconds: number;
  rounds: number;
  cooperative: boolean;
  color: string;
  icon: string;
}
export interface PlaylistEntry {
  gameId: GameId;
  rounds: number;
}
export interface HotelSettings {
  mode: 'standard' | 'custom';
  playlist: PlaylistEntry[];
  shuffle: boolean;
}
export interface Vec2 {
  x: number;
  z: number;
}
export interface HotelInput {
  phaseId: string;
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  held: boolean;
  secondary: boolean;
}
export interface GameAction {
  kind: string;
  target?: string;
  x?: number;
  z?: number;
  value?: number;
  text?: string;
  items?: string[];
}
export interface GamePlayer {
  id: string;
  seat: number;
  name: string;
  bot: boolean;
  x: number;
  y: number;
  z: number;
  botDifficulty?: BotDifficulty;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  alive: boolean;
  health: number;
  score: number;
  progress: number;
  pose: string;
  data: Record<string, unknown>;
}
export interface Entity {
  id: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  angle?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: string;
  owner?: string;
  label?: string;
  interactive?: boolean;
  data?: Record<string, unknown>;
}
export interface GameEvent {
  id: number;
  type: string;
  playerId?: string;
  x?: number;
  z?: number;
  text?: string;
}
export interface Arena {
  gameId: GameId;
  seed: number;
  elapsed: number;
  duration: number;
  variant: number;
  players: GamePlayer[];
  entities: Entity[];
  data: Record<string, unknown>;
  /** Never sent verbatim to clients. Module view must only expose the viewer's information. */
  secrets: Record<string, unknown>;
  events: GameEvent[];
  eventSeq: number;
  complete: boolean;
  success: boolean;
}
export interface BotDecision {
  input?: Partial<Omit<HotelInput, 'phaseId'>>;
  action?: GameAction;
}
export interface GameModule {
  create(seed: number, players: GamePlayer[], variant: number): Arena;
  step(arena: Arena, dt: number, inputs: Record<string, HotelInput>): void;
  act(arena: Arena, playerId: string, action: GameAction): boolean;
  bot(arena: Arena, playerId: string): BotDecision;
  view?(arena: Arena, playerId: string): Arena;
}
export type HotelPhase = 'briefing' | 'playing' | 'round-result' | 'show-result' | 'finished';
export interface RoundResult {
  gameId: GameId;
  round: number;
  scores: Record<string, number>;
  points: Record<string, number>;
  success: boolean;
}
export interface HotelState {
  version: string;
  seed: number;
  tick: number;
  revision: number;
  elapsed: number;
  settings: HotelSettings;
  roster: Participant[];
  showIndex: number;
  roundIndex: number;
  phase: HotelPhase;
  phaseTime: number;
  phaseId: string;
  arena: Arena;
  results: RoundResult[];
  scores: Record<string, number>;
  ready: string[];
  inputs: Record<string, HotelInput>;
  inputAge: Record<string, number>;
  botClock: number;
  pendingBotActions: Record<string, { phaseId: string; executeAt: number; action: GameAction }>;
}
export interface HotelView {
  version: string;
  tick: number;
  revision: number;
  phase: HotelPhase;
  phaseTime: number;
  phaseId: string;
  settings: HotelSettings;
  roster: Participant[];
  showIndex: number;
  roundIndex: number;
  arena: Arena;
  results: RoundResult[];
  scores: Record<string, number>;
  ready: string[];
  you: string;
}
export interface HotelCommand {
  phaseId: string;
  action: GameAction;
}
