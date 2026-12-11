import { createHash, randomBytes } from 'node:crypto';
import type { Side, VariantAdapter, VariantRoom, VariantSnapshot } from './types';
import { boundedJson, canonical, fields, VariantError } from './types';
import { VariantStore } from './store';

const DAY = 86_400_000;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const IDENTIFIER = /^[A-Za-z0-9_-]{16,80}$/;
export function token(value?: string): string {
  if (value === undefined) return randomBytes(32).toString('base64url');
  if (!TOKEN.test(value)) throw new VariantError('guestRequired', 401);
  return value;
}
function digest(value: string) { return createHash('sha256').update(value).digest('hex'); }
function name(value: unknown, fallback: string) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || value.length > 64 || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) throw new VariantError('invalidMessage');
  const clean = value.trim().slice(0, 32);
  return clean || fallback;
}
export interface VariantRoomOptions { now?: () => number; inactiveMs?: number; finishedMs?: number; maxRooms?: number }
export class VariantRooms {
  private readonly now: () => number;
  constructor(readonly store: VariantStore, readonly adapter: VariantAdapter, private readonly options: VariantRoomOptions = {}) {
    this.now = options.now ?? Date.now;
  }
  private load(id: string) {
    if (!IDENTIFIER.test(id)) throw new VariantError('roomMissing', 404);
    const room = this.store.load(id);
    if (!room || room.expiresAt <= this.now()) throw new VariantError('roomMissing', 404);
    if (!this.adapter.valid(room.state)) throw new VariantError('protocolMismatch', 409);
    return room;
  }
  private seat(room: VariantRoom, credential: string): Side {
    const hash = digest(token(credential));
    if (room.players.white.tokenHash === hash) return 'white';
    if (room.players.black?.tokenHash === hash) return 'black';
    throw new VariantError('notYourSeat', 403);
  }
  private revision(room: VariantRoom, side: Side) {
    const current = room.revision - (room.revisionOffsets?.[side] ?? 0);
    return this.adapter.revision?.(room.state, side, current) ?? current;
  }
  private canAct(room: VariantRoom, side: Side) {
    return this.adapter.canAct?.(room.state, side) ?? this.adapter.turn(room.state) === side;
  }
  private snapshot(room: VariantRoom, side: Side): VariantSnapshot {
    return { roomId: room.id, game: this.adapter.id, protocol: this.adapter.id + '-online-v1', rulesVersion: this.adapter.rulesVersion,
      side, revision: this.revision(room, side), status: room.status,
      ...(this.adapter.rematch ? { rematch: room.rematch ?? [] } : {}),
      players: { white: { name: room.players.white.name }, black: room.players.black ? { name: room.players.black.name } : null },
      state: this.adapter.view(room.state, side),
      legalActions: room.status === 'playing' && this.canAct(room, side) ? this.adapter.legal(room.state, side) : [],
    };
  }
  private refresh(room: VariantRoom) {
    room.updatedAt = this.now();
    room.expiresAt = room.updatedAt + (room.status === 'finished' ? this.options.finishedMs ?? 7 * DAY : this.options.inactiveMs ?? DAY);
  }
  create(input: unknown, credential?: string) {
    const profiles = this.adapter.profiles;
    const request = fields(input, profiles ? ['name', 'profile'] : ['name']);
    const profile = request.profile === undefined ? profiles?.default : request.profile;
    if (profiles && (typeof profile !== 'string' || !profiles.ids.includes(profile))) throw new VariantError('invalidMessage');
    const chosen = token(credential);
    const hash = digest(chosen);
    return this.store.transaction(() => {
      const previous = this.store.byToken(hash);
      if (previous && previous.expiresAt > this.now()) {
        if (previous.players.white.tokenHash !== hash || (profiles && profiles.current(previous.state) !== profile)) {
          throw new VariantError('commandConflict', 409);
        }
        return { ...this.snapshot(previous, 'white'), token: chosen };
      }
      this.store.prune(this.now());
      if (this.store.activeCount(this.now()) >= (this.options.maxRooms ?? 2000)) throw new VariantError('rateLimited', 429);
      const now = this.now(), seed = randomBytes(4).readUInt32LE();
      const state = profiles && typeof profile === 'string' ? profiles.create(profile, seed) : this.adapter.create(seed);
      const room: VariantRoom = { version: 1, game: this.adapter.id, id: randomBytes(18).toString('base64url'), revision: 0,
        status: 'waiting', players: { white: { name: name(request.name, 'White'), tokenHash: hash }, black: null },
        state, createdAt: now, updatedAt: now, expiresAt: now + (this.options.inactiveMs ?? DAY) };
      if (!this.adapter.valid(room.state)) throw new VariantError('serverError', 500);
      this.store.save(room);
      return { ...this.snapshot(room, 'white'), token: chosen };
    });
  }
  join(id: string, input: unknown, credential?: string) {
    const request = fields(input, ['name']);
    const chosen = token(credential), hash = digest(chosen);
    return this.store.transaction(() => {
      const room = this.load(id);
      if (room.players.white.tokenHash === hash) return { ...this.snapshot(room, 'white'), token: chosen };
      if (room.players.black?.tokenHash === hash) return { ...this.snapshot(room, 'black'), token: chosen };
      if (room.status !== 'waiting' || room.players.black) throw new VariantError('roomFull', 409);
      if (this.store.byToken(hash)) throw new VariantError('commandConflict', 409);
      room.players.black = { name: name(request.name, 'Black'), tokenHash: hash };
      room.status = 'playing'; room.revision++;
      this.refresh(room); this.store.save(room);
      return { ...this.snapshot(room, 'black'), token: chosen };
    });
  }
  get(id: string, credential: string) {
    return this.store.transaction(() => {
      const room = this.load(id), side = this.seat(room, credential);
      // A live polling player keeps a room resumable, without writing on every poll.
      if (room.status !== 'finished' && this.now() - room.updatedAt > 60_000) { this.refresh(room); this.store.save(room); }
      return this.snapshot(room, side);
    });
  }
  execute(id: string, credential: string, input: unknown) {
    const request = fields(input, ['commandId', 'expectedRevision', 'command']);
    if (typeof request.commandId !== 'string' || !IDENTIFIER.test(request.commandId)
      || !Number.isSafeInteger(request.expectedRevision) || Number(request.expectedRevision) < 0
      || !request.command || typeof request.command !== 'object' || Array.isArray(request.command) || !boundedJson(request.command)) throw new VariantError('invalidMessage');
    const commandId = request.commandId, payload = canonical({ expectedRevision: request.expectedRevision, command: request.command });
    return this.store.transaction(() => {
      const room = this.load(id), side = this.seat(room, credential), hash = digest(credential);
      const previous = this.store.receipt(id, commandId);
      if (previous) {
        if (previous.tokenHash !== hash || previous.payload !== payload) throw new VariantError('commandConflict', 409);
        return { ...this.snapshot(room, side), ack: { commandId, revision: previous.revision } };
      }
      const revisionBefore = this.revision(room, side);
      // The other player's just-recorded vote commutes with this vote on the same finished game.
      const joiningRematch = room.status === 'finished' && this.adapter.rematch
        && room.rematch?.length === 1 && room.rematch[0] !== side
        && canonical(request.command) === canonical({ kind: 'rematch' })
        && request.expectedRevision === revisionBefore - 1;
      if (request.expectedRevision !== revisionBefore && !joiningRematch) throw new VariantError('staleRevision', 409);
      if (room.status === 'finished') {
        if (!this.adapter.rematch || canonical(request.command) !== canonical({ kind: 'rematch' })) throw new VariantError('finished', 409);
        if (room.rematch?.includes(side)) throw new VariantError('commandConflict', 409);
        room.rematch = [...(room.rematch ?? []), side];
        if (room.rematch.length === 2) {
          room.revisionOffsets = {
            white: room.revision - this.revision(room, 'white'),
            black: room.revision - this.revision(room, 'black'),
          };
          const seed = randomBytes(4).readUInt32LE(), profiles = this.adapter.profiles;
          room.state = profiles ? profiles.create(profiles.current(room.state), seed, room.state) : this.adapter.create(seed);
          room.rematch = [];
        }
      } else {
        if (room.status !== 'playing') throw new VariantError('notReady', 409);
        const resign = canonical(request.command) === canonical({ kind: 'resign' }) && this.adapter.resign;
        if (!resign && !this.canAct(room, side) && !this.adapter.outOfTurn?.(room.state, request.command, side)) throw new VariantError('notYourTurn', 409);
        try {
          if (!resign && !this.adapter.accepts(room.state, request.command, side)) throw new VariantError('illegalAction');
          room.state = resign ? resign(room.state, side) : this.adapter.apply(room.state, request.command, side);
        } catch { throw new VariantError('illegalAction'); }
      }
      if (!this.adapter.valid(room.state)) throw new VariantError('serverError', 500);
      room.revision++; room.status = this.adapter.finished(room.state) ? 'finished' : 'playing';
      this.refresh(room); this.store.save(room);
      const revision = this.revision(room, side);
      this.store.saveReceipt(id, commandId, { tokenHash: hash, payload, revision });
      return { ...this.snapshot(room, side), ack: { commandId, revision } };
    });
  }
  cleanup() { this.store.prune(this.now()); }
}
