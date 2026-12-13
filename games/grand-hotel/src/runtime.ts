import Database from 'better-sqlite3';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { canonicalJson, SessionError } from '@iva-games/session-kit';
import { createServerDiagnostics, type ServerDiagnostics } from '@iva-games/session-kit/http';
import type {
  ActionEnvelope,
  GameRegistration,
  Participant,
  RealtimeGameRuntime,
  RealtimeInput,
  RealtimeSnapshot,
  StartMatchRequest,
} from '@iva-games/session-kit';
import {
  advanceHotel,
  applyHotelAction,
  createHotelState,
  getHotelView,
  HOTEL_CONTENT,
  HOTEL_RULES,
  normalizeHotelSettings,
  setHotelInput,
} from './engine';
import type { HotelState, HotelView } from './types';

export const HOTEL_WIRE = 'grand-hotel-wire@1';
const STEP_MS = 50;
const INPUT_TIMEOUT_MS = 400;
const CHECKPOINT_MS = 1000;
interface SeatConnection {
  epoch: string;
  lastSeq: number;
  lastInputAt: number;
}
interface CachedMatch {
  state: HotelState;
  connections: Map<string, SeatConnection>;
  lastStepAt: number;
  checkpointAt: number;
  touchedAt: number;
  remainder: number;
  fault?: unknown;
}
interface Receipt {
  request_hash: string;
  response: string;
}
export interface HotelRuntimeOptions {
  databasePath: string;
  now?: () => number;
  autoTick?: boolean;
  diagnostics?: ServerDiagnostics;
}
const digest = (value: unknown) => createHash('sha256').update(canonicalJson(value)).digest('hex');

function validateRoster(roster: Participant[]): void {
  if (!Array.isArray(roster) || roster.length < 2 || roster.length > 6)
    throw new SessionError('INVALID_ROSTER', 'Нужно от двух до шести участников.');
  const ids = new Set<string>(),
    seats = new Set<number>(),
    humans = new Set<string>();
  for (const p of roster) {
    if (
      !p ||
      typeof p.participantId !== 'string' ||
      !p.participantId ||
      p.participantId.length > 128 ||
      ids.has(p.participantId) ||
      !Number.isInteger(p.seatIndex) ||
      p.seatIndex < 0 ||
      p.seatIndex > 5 ||
      seats.has(p.seatIndex) ||
      typeof p.displayName !== 'string' ||
      !p.displayName.trim() ||
      p.displayName.length > 100 ||
      !p.controller
    ) {
      throw new SessionError('INVALID_ROSTER', 'Проверьте участников комнаты.');
    }
    ids.add(p.participantId);
    seats.add(p.seatIndex);
    if (p.controller.kind === 'human') {
      if (
        typeof p.playerId !== 'string' ||
        !p.playerId ||
        p.playerId !== p.controller.playerId ||
        humans.has(p.playerId)
      )
        throw new SessionError(
          'INVALID_ROSTER',
          'Учётная запись может занимать только одно место.'
        );
      humans.add(p.playerId);
    } else if (p.controller.kind === 'bot') {
      if (
        p.playerId !== null ||
        !['easy', 'normal', 'hard'].includes(p.controller.difficulty) ||
        p.controller.botVersion !== '1' ||
        p.controller.botProfileId !== `grand-hotel:${p.controller.difficulty}`
      ) {
        throw new SessionError('INCOMPATIBLE_VERSION', 'Добавьте бота заново.', 409);
      }
    } else throw new SessionError('INVALID_ROSTER', 'Проверьте участников комнаты.');
  }
  if (!humans.size)
    throw new SessionError('INVALID_ROSTER', 'В комнате должен быть хотя бы один человек.');
}

/** Account authorization belongs to the shared gateway. This adapter rechecks
 * the frozen roster and owns simulation, private views, checkpoints and receipts.
 * The entire empty room pauses. A disconnected seat never keeps a held input.
 */
export class HotelRuntime implements RealtimeGameRuntime {
  readonly wireVersion = HOTEL_WIRE;
  private readonly db: Database.Database;
  private readonly now: () => number;
  private readonly diagnostics: ServerDiagnostics;
  private readonly matches = new Map<string, CachedMatch>();
  private readonly timer?: ReturnType<typeof setInterval>;
  private closed = false;

  constructor(options: HotelRuntimeOptions) {
    this.now = options.now ?? Date.now;
    this.diagnostics = options.diagnostics ?? createServerDiagnostics('grand-hotel');
    if (options.databasePath !== ':memory:')
      mkdirSync(dirname(options.databasePath), { recursive: true, mode: 0o700 });
    this.db = new Database(options.databasePath);
    if (options.databasePath !== ':memory:') chmodSync(options.databasePath, 0o600);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('busy_timeout = 5000');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS hotel_schema (version INTEGER NOT NULL);
      INSERT INTO hotel_schema SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM hotel_schema);
      CREATE TABLE IF NOT EXISTS hotel_matches (
        match_id TEXT PRIMARY KEY, start_command_id TEXT NOT NULL UNIQUE,
        room_id TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
        state TEXT NOT NULL, saved_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS hotel_receipts (
        match_id TEXT NOT NULL REFERENCES hotel_matches(match_id), participant_id TEXT NOT NULL,
        action_id TEXT NOT NULL, request_hash TEXT NOT NULL, response TEXT NOT NULL,
        PRIMARY KEY (match_id, participant_id, action_id)
      );
    `);
    const schema = this.db.prepare('SELECT version FROM hotel_schema').all() as {
      version: number;
    }[];
    if (schema.length !== 1 || schema[0].version !== 1) {
      this.db.close();
      throw new Error('Unsupported Grand Hotel database schema');
    }
    if (options.autoTick !== false) {
      this.timer = setInterval(() => this.pump(), STEP_MS);
      this.timer.unref();
    }
  }

  registration(): GameRegistration {
    return {
      gameId: 'grand-hotel',
      collectionId: 'other',
      title: 'Гранд-отель: До утра',
      minPlayers: 2,
      maxPlayers: 6,
      supportsBots: true, supportsRoomRematch: true, separateRoundStorage: true,
      rulesVersion: HOTEL_RULES,
      contentVersion: HOTEL_CONTENT,
      status: 'available',
      runtime: this,
      normalizeSettings: (input) => ({ ...normalizeHotelSettings(input) }),
      resolveRoomVersion: (rules, content) =>
        rules === HOTEL_RULES && content === HOTEL_CONTENT
          ? {
              normalizeSettings: (input) => ({ ...normalizeHotelSettings(input) }),
              botVersion: '1',
            }
          : undefined,
    };
  }

  private ensureOpen(): void {
    if (this.closed)
      throw new SessionError('GAME_UNAVAILABLE', 'Игра перезапускается. Подключитесь снова.', 503);
  }
  private write(matchId: string, entry: CachedMatch): void {
    this.db
      .prepare('UPDATE hotel_matches SET state=?, saved_at=? WHERE match_id=?')
      .run(JSON.stringify(entry.state), this.now(), matchId);
    entry.checkpointAt = this.now();
  }
  private load(matchId: string): CachedMatch {
    this.ensureOpen();
    let entry = this.matches.get(matchId);
    if (!entry) {
      const row = this.db
        .prepare('SELECT state FROM hotel_matches WHERE match_id=?')
        .get(matchId) as { state: string } | undefined;
      if (!row) throw new SessionError('MATCH_NOT_FOUND', 'Партия не найдена.', 404);
      const state = JSON.parse(row.state) as HotelState;
      if (state.version !== HOTEL_RULES)
        throw new SessionError(
          'INCOMPATIBLE_VERSION',
          'Эта партия требует другой версии игры.',
          409
        );
      // Persisted clocks are simulation clocks. Never consume wall time spent offline.
      state.inputs = {};
      state.inputAge = {};
      entry = {
        state,
        connections: new Map(),
        lastStepAt: this.now(),
        checkpointAt: this.now(),
        touchedAt: this.now(),
        remainder: 0,
      };
      this.matches.set(matchId, entry);
      if (this.matches.size > 128) {
        const idle = [...this.matches]
          .filter(([id, cached]) => id !== matchId && !cached.connections.size)
          .sort((a, b) => a[1].touchedAt - b[1].touchedAt)[0];
        if (idle) {
          this.write(idle[0], idle[1]);
          this.matches.delete(idle[0]);
        }
      }
    }
    entry.touchedAt = this.now();
    if (entry.fault)
      throw new SessionError(
        'GAME_STORAGE_UNAVAILABLE',
        'Не удалось сохранить игру. Подключитесь позже.',
        503
      );
    return entry;
  }
  private human(entry: CachedMatch, playerId: string): Participant {
    const person = entry.state.roster.find(
      (p) => p.controller.kind === 'human' && p.controller.playerId === playerId
    );
    if (!person) throw new SessionError('FORBIDDEN', 'Вы не участник этой партии.', 403);
    return person;
  }
  private neutralize(entry: CachedMatch, participantId: string): void {
    delete entry.state.inputs[participantId];
    delete entry.state.inputAge[participantId];
  }
  private connection(entry: CachedMatch, participantId: string, epoch: string): SeatConnection {
    const connection = entry.connections.get(participantId);
    if (!connection || connection.epoch !== epoch)
      throw new SessionError('LIVE_SUPERSEDED', 'Игра открыта в другой вкладке.', 409);
    return connection;
  }
  private advance(matchId: string, entry: CachedMatch): void {
    const now = this.now();
    const delta = Math.max(0, Math.min(250, now - entry.lastStepAt));
    entry.lastStepAt = now;
    if (!entry.connections.size || entry.state.phase === 'finished' || entry.fault) return;
    for (const [participantId, connection] of entry.connections) {
      if (now - connection.lastInputAt > INPUT_TIMEOUT_MS) this.neutralize(entry, participantId);
    }
    entry.remainder += delta;
    const revision = entry.state.revision;
    while (entry.remainder >= STEP_MS) {
      advanceHotel(entry.state, STEP_MS);
      entry.remainder -= STEP_MS;
    }
    if (revision !== entry.state.revision || now - entry.checkpointAt >= CHECKPOINT_MS)
      this.write(matchId, entry);
  }
  /** Public for deterministic clock tests; production calls this on its own timer. */
  pump(): void {
    if (this.closed) return;
    for (const [matchId, entry] of this.matches) {
      if (!entry.connections.size || entry.fault) continue;
      try {
        this.advance(matchId, entry);
      } catch (error) {
        this.diagnostics.report('RUNTIME_MATCH_FAILED', error, { gameId: 'grand-hotel', matchId });
        entry.fault = error;
        entry.state.inputs = {};
        entry.state.inputAge = {};
      }
    }
  }

  async createMatch(input: StartMatchRequest): Promise<{ matchId: string }> {
    this.ensureOpen();
    if (
      !input ||
      typeof input.startCommandId !== 'string' ||
      !input.startCommandId ||
      typeof input.roomId !== 'string' ||
      !input.roomId ||
      input.rulesVersion !== HOTEL_RULES ||
      input.contentVersion !== HOTEL_CONTENT
    )
      throw new SessionError('INCOMPATIBLE_VERSION', 'Эта партия пока недоступна.', 409);
    validateRoster(input.participants);
    const settings = normalizeHotelSettings(input.settings);
    const requestHash = digest({ ...input, settings });
    return this.db
      .transaction(() => {
        const previous = this.db
          .prepare(
            'SELECT match_id, request_hash FROM hotel_matches WHERE start_command_id=? OR room_id=?'
          )
          .get(input.startCommandId, input.roundKey ?? input.roomId) as
          | { match_id: string; request_hash: string }
          | undefined;
        if (previous) {
          if (previous.request_hash !== requestHash)
            throw new SessionError('START_CONFLICT', 'Партия уже началась.', 409);
          return { matchId: previous.match_id };
        }
        const matchId = randomUUID();
        const state = createHotelState({
          seed: randomBytes(4).readUInt32LE(0),
          participants: input.participants,
          settings,
        });
        this.db
          .prepare('INSERT INTO hotel_matches VALUES (?, ?, ?, ?, ?, ?)')
          .run(
            matchId,
            input.startCommandId,
            input.roundKey ?? input.roomId,
            requestHash,
            JSON.stringify(state),
            this.now()
          );
        return { matchId };
      })
      .immediate();
  }

  async viewForPlayer(matchId: string, playerId: string): Promise<HotelView> {
    const entry = this.load(matchId),
      person = this.human(entry, playerId);
    this.advance(matchId, entry);
    return getHotelView(entry.state, person.participantId);
  }

  async applyAction(
    matchId: string,
    playerId: string,
    command: ActionEnvelope
  ): Promise<HotelView> {
    if (
      !command ||
      typeof command.actionId !== 'string' ||
      !/^[A-Za-z0-9._:-]{8,100}$/.test(command.actionId) ||
      !Number.isSafeInteger(command.expectedRevision) ||
      command.expectedRevision < 0
    )
      throw new SessionError('INVALID_ACTION', 'Выберите действие ещё раз.');
    const entry = this.load(matchId),
      person = this.human(entry, playerId);
    const requestHash = digest(command);
    if (canonicalJson(command.payload).length > 16_384)
      throw new SessionError('INVALID_ACTION', 'Слишком длинное действие.');
    this.advance(matchId, entry);
    // This is synchronous SQLite + engine work: no timer can interleave the transaction.
    const outcome = this.db
      .transaction(() => {
        const receipt = this.db
          .prepare(
            'SELECT request_hash, response FROM hotel_receipts WHERE match_id=? AND participant_id=? AND action_id=?'
          )
          .get(matchId, person.participantId, command.actionId) as Receipt | undefined;
        if (receipt) {
          if (receipt.request_hash !== requestHash)
            throw new SessionError(
              'ACTION_ID_REUSED',
              'Действие изменилось. Выберите его заново.',
              409
            );
          return JSON.parse(receipt.response) as HotelView;
        }
        // Real-time commands from several seats can share an older snapshot.
        // The exact phaseId and the current game rules validate their actual applicability.
        if (command.expectedRevision > entry.state.revision)
          throw new SessionError('STALE_REVISION', 'Обновите игру и повторите действие.', 409);
        const next = structuredClone(entry.state);
        applyHotelAction(next, person.participantId, command.payload);
        const response = getHotelView(next, person.participantId);
        this.db
          .prepare('UPDATE hotel_matches SET state=?, saved_at=? WHERE match_id=?')
          .run(JSON.stringify(next), this.now(), matchId);
        this.db
          .prepare('INSERT INTO hotel_receipts VALUES (?, ?, ?, ?, ?)')
          .run(
            matchId,
            person.participantId,
            command.actionId,
            requestHash,
            JSON.stringify(response)
          );
        return { next, response };
      })
      .immediate();
    if ('next' in outcome) {
      entry.state = outcome.next;
      entry.checkpointAt = this.now();
      return outcome.response;
    }
    return outcome;
  }

  async stopRoom(_roomId: string, startId: string): Promise<void> {
    const row = this.db.prepare('SELECT match_id FROM hotel_matches WHERE start_command_id=?').get(startId) as {match_id:string} | undefined;
    if (!row) return;
    const id = row.match_id;
    const entry = this.matches.get(id);
    if (entry) this.write(id, entry);
    this.matches.delete(id);
  }

  async status(matchId: string): Promise<{ finished: boolean; outcome?: unknown }> {
    const entry = this.load(matchId);
    this.advance(matchId, entry);
    const finished = entry.state.phase === 'finished';
    if (!finished) return { finished: false };
    const max = Math.max(...Object.values(entry.state.scores));
    return {
      finished: true,
      outcome: {
        reason: 'completed',
        scores: { ...entry.state.scores },
        winnerParticipantIds: entry.state.roster
          .filter((p) => entry.state.scores[p.participantId] === max)
          .map((p) => p.participantId),
        results: structuredClone(entry.state.results),
      },
    };
  }

  async liveConnect(matchId: string, playerId: string, epoch: string): Promise<RealtimeSnapshot> {
    if (typeof epoch !== 'string' || !epoch || epoch.length > 128)
      throw new SessionError('INVALID_INPUT', 'Подключитесь снова.');
    const entry = this.load(matchId),
      person = this.human(entry, playerId);
    this.advance(matchId, entry);
    entry.connections.set(person.participantId, { epoch, lastSeq: -1, lastInputAt: this.now() });
    this.neutralize(entry, person.participantId);
    entry.lastStepAt = this.now();
    return this.liveSnapshot(matchId, playerId, epoch);
  }

  liveInput(matchId: string, playerId: string, input: RealtimeInput): void {
    const entry = this.load(matchId),
      person = this.human(entry, playerId);
    if (!input || !Number.isSafeInteger(input.seq) || input.seq < 0)
      throw new SessionError('INVALID_INPUT', 'Повторите действие.');
    const connection = this.connection(entry, person.participantId, input.epoch);
    if (input.seq <= connection.lastSeq) return;
    this.advance(matchId, entry);
    if (
      input.payload &&
      typeof input.payload === 'object' &&
      'phaseId' in input.payload &&
      (input.payload.phaseId !== entry.state.phaseId || entry.state.phase !== 'playing')
    )
      return;
    setHotelInput(entry.state, person.participantId, input.payload);
    connection.lastSeq = input.seq;
    connection.lastInputAt = this.now();
  }

  async liveSnapshot(matchId: string, playerId: string, epoch: string): Promise<RealtimeSnapshot> {
    const entry = this.load(matchId),
      person = this.human(entry, playerId);
    const connection = this.connection(entry, person.participantId, epoch);
    this.advance(matchId, entry);
    return {
      tick: entry.state.tick,
      serverTime: this.now(),
      lastAcceptedSeq: connection.lastSeq,
      view: getHotelView(entry.state, person.participantId),
    };
  }

  liveDisconnect(matchId: string, playerId: string, epoch: string): void {
    if (this.closed || !this.matches.has(matchId)) return;
    const entry = this.load(matchId),
      person = this.human(entry, playerId);
    if (entry.connections.get(person.participantId)?.epoch !== epoch) return;
    this.advance(matchId, entry);
    entry.connections.delete(person.participantId);
    this.neutralize(entry, person.participantId);
    if (!entry.connections.size) entry.remainder = 0;
    this.write(matchId, entry);
  }

  close(): void {
    if (this.closed) return;
    if (this.timer) clearInterval(this.timer);
    try {
      for (const [matchId, entry] of this.matches) {
        this.advance(matchId, entry);
        entry.state.inputs = {};
        entry.state.inputAge = {};
        this.write(matchId, entry);
      }
    } finally {
      this.closed = true;
      this.matches.clear();
      this.db.close();
    }
  }
}

export function createHotelRegistration(
  options: HotelRuntimeOptions
): GameRegistration & { close: () => void } {
  const runtime = new HotelRuntime(options);
  return { ...runtime.registration(), close: () => runtime.close() };
}
