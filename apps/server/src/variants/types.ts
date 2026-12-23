export type VariantId = 'wildcard' | 'chorus' | 'chimera' | 'signal' | 'echo' | 'veil' | 'synchro' | 'market' | 'seam' | 'impostor' | 'tricky' | 'paradox' | 'umbra' | 'two-faced' | 'doubles' | 'borrowed-strike' | 'right-of-passage' | 'fms';
export type Side = 'white' | 'black';

/** The server owns the private state. Only view() may cross the HTTP boundary. */
export interface VariantAdapter {
  readonly id: VariantId;
  readonly rulesVersion: string;
  create(seed: number): unknown;
  profiles?: {
    ids: readonly string[];
    default: string;
    create(profile: string, seed: number, previous?: unknown): unknown;
    current(state: unknown): string;
  };
  valid(state: unknown): boolean;
  turn(state: unknown): Side;
  finished(state: unknown): boolean;
  canAct?(state: unknown, viewer: Side): boolean;
  legal(state: unknown, viewer: Side): readonly unknown[];
  accepts(state: unknown, command: unknown, viewer: Side): boolean;
  apply(state: unknown, command: unknown, viewer: Side): unknown;
  outOfTurn?(state: unknown, command: unknown, viewer: Side): boolean;
  view(state: unknown, viewer: Side): unknown;
  revision?(state: unknown, viewer: Side, revision: number): number;
  rematch?: boolean;
  resign?(state: unknown, viewer: Side): unknown;
}
export interface StoredSeat { name: string; tokenHash: string }
export interface VariantRoom {
  version: 1;
  game: VariantId;
  id: string;
  revision: number;
  status: 'waiting' | 'playing' | 'finished';
  players: { white: StoredSeat; black: StoredSeat | null };
  state: unknown;
  revisionOffsets?: Record<Side, number>;
  rematch?: Side[];
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}
export interface VariantSnapshot {
  roomId: string;
  game: VariantId;
  protocol: string;
  rulesVersion: string;
  side: Side;
  revision: number;
  status: VariantRoom['status'];
  players: { white: { name: string }; black: { name: string } | null };
  state: unknown;
  legalActions: readonly unknown[];
  rematch?: Side[];
}
export interface StoredReceipt { tokenHash: string; payload: string; revision: number }
export class VariantError extends Error {
  constructor(public readonly code: string, public readonly status = 400) { super(code); }
}

/** Canonical comparison rejects extra properties and ignores object key insertion order. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const record = value as Record<string, unknown>;
  return '{' + Object.keys(record).filter(key => record[key] !== undefined).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(record[key])).join(',') + '}';
}
export function fields(value: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) throw new VariantError('invalidMessage');
  return value as Record<string, unknown>;
}

/** Bound malformed command trees before recursive canonicalization or rule evaluation. */
export function boundedJson(value: unknown): boolean {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  let count = 0;
  while (stack.length) {
    const item = stack.pop()!;
    if (++count > 2048 || item.depth > 24) return false;
    if (item.value && typeof item.value === 'object') {
      for (const child of Object.values(item.value)) stack.push({ value: child, depth: item.depth + 1 });
    }
  }
  return true;
}
