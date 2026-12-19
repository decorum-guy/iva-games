import { createHash, randomInt, randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import {
  canonicalJson,
  SessionError,
  type BotDifficulty,
  type GameRegistration,
  type Participant,
  type StartMatchRequest,
} from './types';
import type { RealtimeGameRuntime, RealtimeInput } from './realtime';

type Mode = 'rivals' | 'crew' | 'pairs';
type Seat = { name: string; bot?: BotDifficulty };
interface Rules<S, C> {
  HZ: number;
  END: number;
  create(seed: number, roster: Seat[], mode: Mode): S;
  parse(raw: unknown): C | null;
  command(state: S, index: number, payload: C): void;
  step(state: S): void;
  snapshot(state: S, index: number): S;
  totals(state: S): number[];
}
type Control = { epoch: string; seq: number };
type Saved<S> = { state: S; players: (string | null)[]; participantIds: string[] };
type Match<S> = { saved: Saved<S>; controls: Map<number, Control>; failed?: boolean };

function invalid(): never {
  throw new SessionError('INVALID_INPUT', 'Проверьте параметры партии');
}
function normalizeSettings(raw: unknown = {}): { mode: Mode } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some((k) => k !== 'mode'))
    invalid();
  const mode = 'mode' in raw ? raw.mode : 'rivals';
  if (mode !== 'rivals' && mode !== 'crew' && mode !== 'pairs') invalid();
  return { mode };
}
function validateRoom(settings: Record<string, unknown>, _capacity: number, participants?: Participant[]) {
  if (!participants) return;
  if (
    settings.mode === 'crew' &&
    participants.length === 6 &&
    participants.every((p) => p.controller.kind === 'human')
  )
    throw new SessionError('INVALID_INPUT', 'Оставьте хотя бы одно место боту');
  if (settings.mode === 'pairs' && participants.length % 2 !== 0)
    throw new SessionError('INVALID_INPUT', 'Для двух равных команд добавьте ещё одного игрока или бота');
}

/** Fixed-step games use the portal's existing socket, lobby and round keys.
 * No ambient scheduler in tests. No browser code or render timing on the server. */
export class StrategyRuntime<S extends { tick: number }, C> implements RealtimeGameRuntime {
  readonly wireVersion: string;
  private readonly db: Database.Database;
  private readonly matches = new Map<string, Match<S>>();
  private readonly timer?: ReturnType<typeof setInterval>;
  private readonly save: Database.Statement;
  constructor(
    path: string,
    private readonly gameId: string,
    private readonly title: string,
    private readonly rules: Rules<S, C>,
    auto = true,
  ) {
    this.wireVersion = gameId + '-live@1';
    this.db = new Database(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS strategy_rounds(
      game TEXT NOT NULL, id TEXT PRIMARY KEY, room TEXT NOT NULL, command TEXT NOT NULL,
      fingerprint TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL,
      UNIQUE(game,command));
      CREATE UNIQUE INDEX IF NOT EXISTS strategy_live ON strategy_rounds(game,room) WHERE status='live'`);
    this.save = this.db.prepare('UPDATE strategy_rounds SET body=?, status=? WHERE game=? AND id=?');
    const active = this.db
      .prepare("SELECT id FROM strategy_rounds WHERE game=? AND status='live'")
      .all(gameId) as { id: string }[];
    for (const { id } of active) this.get(id);
    if (auto) {
      let last = performance.now();
      this.timer = setInterval(
        () => {
          const now = performance.now();
          if (!this.matches.size) {
            last = now;
            return;
          }
          const ticks = Math.floor(((now - last) * rules.HZ) / 1000);
          if (ticks > 0) {
            last += (ticks * 1000) / rules.HZ;
            this.advanceTicks(Math.min(ticks, rules.HZ));
          }
        },
        Math.max(10, Math.floor(500 / rules.HZ)),
      );
      this.timer.unref();
    }
  }
  registration(): GameRegistration {
    return {
      gameId: this.gameId,
      title: this.title,
      collectionId: 'other',
      minPlayers: 2,
      maxPlayers: 6,
      supportsBots: true,
      supportsRoomRematch: true,
      rulesVersion: this.gameId + '@1',
      contentVersion: this.gameId + '-content@1',
      status: 'available',
      runtime: this,
      normalizeSettings,
      validateRoom,
    };
  }
  async createMatch(input: StartMatchRequest) {
    const { rulesVersion, contentVersion } = this.registration();
    const { mode } = normalizeSettings(input.settings);
    const players = input.participants.map((p) => p.playerId);
    const participantIds = input.participants.map((p) => p.participantId);
    const humans = players.filter(Boolean);
    if (
      !input.roomId ||
      !input.startCommandId ||
      input.rulesVersion !== rulesVersion ||
      input.contentVersion !== contentVersion ||
      players.length < 2 ||
      players.length > 6 ||
      !humans.length ||
      participantIds.some((id) => !id) ||
      new Set(participantIds).size !== players.length ||
      new Set(humans).size !== humans.length
    )
      invalid();
    validateRoom({ mode }, players.length, input.participants);
    const roster: Seat[] = input.participants.map((p) => {
      if (
        p.controller.kind === 'bot' &&
        p.playerId === null &&
        ['easy', 'normal', 'hard'].includes(p.controller.difficulty)
      )
        return { name: p.displayName, bot: p.controller.difficulty };
      if (p.controller.kind !== 'human' || !p.playerId || p.playerId !== p.controller.playerId) invalid();
      return { name: p.displayName };
    });
    const fingerprint = createHash('sha256').update(canonicalJson(input)).digest('hex');
    const row = this.db
      .prepare(
        `SELECT id, fingerprint,status FROM strategy_rounds
      WHERE game=? AND (command=? OR (room=? AND status='live')) ORDER BY command=? DESC LIMIT 1`,
      )
      .get(this.gameId, input.startCommandId, input.roomId, input.startCommandId) as
      { id: string; fingerprint: string; status: string } | undefined;
    if (row) {
      if (row.fingerprint !== fingerprint || row.status === 'closed')
        throw new SessionError('START_CONFLICT', 'Раунд уже запущен или закрыт', 409);
      return { matchId: row.id };
    }
    if (mode === 'crew' && !roster.some((p) => p.bot)) {
      for (let i = 0; i < Math.min(humans.length, 6 - humans.length); i++)
        roster.push({ name: ['Nova', 'Lyra', 'Vega'][i], bot: 'normal' });
    }
    const matchId = randomUUID();
    const saved = { players, participantIds, state: this.rules.create(randomInt(2 ** 32), roster, mode) };
    this.db
      .prepare(
        "INSERT INTO strategy_rounds(game,id,room,command,fingerprint,body,status) VALUES(?,?,?,?,?,?,'live')",
      )
      .run(this.gameId, matchId, input.roomId, input.startCommandId, fingerprint, JSON.stringify(saved));
    this.matches.set(matchId, { saved, controls: new Map() });
    return { matchId };
  }
  private get(id: string): Match<S> {
    const existing = this.matches.get(id);
    if (existing?.failed) throw new SessionError('LIVE_UNAVAILABLE', 'Матч недоступен', 503);
    if (existing) return existing;
    const row = this.db
      .prepare("SELECT body,status FROM strategy_rounds WHERE game=? AND id=? AND status!='closed'")
      .get(this.gameId, id) as { body: string; status: string } | undefined;
    if (!row) throw new SessionError('MATCH_NOT_FOUND', 'Партия не найдена', 404);
    const round: Match<S> = { saved: JSON.parse(row.body), controls: new Map() };
    if (row.status === 'live') this.matches.set(id, round);
    return round;
  }
  private persist(id: string, m: Match<S>) {
    this.save.run(
      JSON.stringify(m.saved),
      m.saved.state.tick >= this.rules.END ? 'finished' : 'live',
      this.gameId,
      id,
    );
  }
  advanceTicks(n: number) {
    const { END, HZ, step } = this.rules;
    for (const [id, m] of this.matches) {
      if (m.failed) continue;
      try {
        const { state } = m.saved;
        for (let i = 0; i < n && state.tick < END; i++) {
          step(state);
          if (state.tick >= END || state.tick % (HZ * 3) === 0) this.persist(id, m);
        }
        if (state.tick >= END && !m.controls.size) this.matches.delete(id);
      } catch (error) {
        m.failed = true;
        console.error(this.gameId, 'round checkpoint failed', error);
      }
    }
  }
  async stopRoom(room: string, command: string) {
    const closed = this.db
      .prepare(
        "UPDATE strategy_rounds SET status='closed' WHERE game=? AND room=? AND command=? AND status='live' RETURNING id",
      )
      .get(this.gameId, room, command) as { id: string } | undefined;
    if (closed) this.matches.delete(closed.id);
  }
  async status(id: string) {
    const { state, participantIds } = this.get(id).saved;
    if (state.tick < this.rules.END) return { finished: false };
    // Empty lobby seats are skipped by the engine. Auto-filled opponents only exist in the match.
    const totals = this.rules.totals(state);
    const highest = Math.max(...totals);
    const scores = Object.fromEntries(participantIds.map((participant, i) => [participant, totals[i]]));
    const winnerParticipantIds = participantIds.filter((_, i) => totals[i] === highest);
    return { finished: true, outcome: { scores, winnerParticipantIds } };
  }
  private seat(m: Match<S>, player: string) {
    const index = m.saved.players.indexOf(player);
    if (!player || index < 0) throw new SessionError('FORBIDDEN', 'Нет места в этой партии', 403);
    return index;
  }
  private check(m: Match<S>, i: number, epoch: string) {
    const c = m.controls.get(i);
    if (!c || c.epoch !== epoch)
      throw new SessionError('STALE_EPOCH', 'Партия открыта в другой вкладке', 409);
    return c;
  }
  async viewForPlayer(id: string, player: string) {
    const m = this.get(id),
      me = this.seat(m, player);
    return { me, state: this.rules.snapshot(m.saved.state, me) };
  }
  async applyAction(): Promise<never> {
    throw new SessionError('INVALID_ACTION', 'Используйте управление в игре');
  }
  async liveConnect(id: string, player: string, epoch: string) {
    const m = this.get(id),
      i = this.seat(m, player);
    if (!epoch) invalid();
    if (m.controls.get(i)?.epoch !== epoch) m.controls.set(i, { epoch, seq: -1 });
    this.matches.set(id, m);
    return this.liveSnapshot(id, player, epoch);
  }
  liveInput(id: string, player: string, frame: RealtimeInput) {
    const m = this.get(id),
      i = this.seat(m, player),
      c = this.check(m, i, frame.epoch);
    if (!Number.isSafeInteger(frame.seq) || frame.seq < 0) invalid();
    if (frame.seq <= c.seq || m.saved.state.tick >= this.rules.END) return;
    const parsed = this.rules.parse(frame.payload);
    if (parsed === null) invalid();
    this.rules.command(m.saved.state, i, parsed);
    c.seq = frame.seq;
  }
  async liveSnapshot(id: string, player: string, epoch: string) {
    const m = this.get(id),
      me = this.seat(m, player),
      c = this.check(m, me, epoch);
    return {
      tick: m.saved.state.tick,
      serverTime: Date.now(),
      lastAcceptedSeq: c.seq,
      view: { me, state: this.rules.snapshot(m.saved.state, me) },
    };
  }
  liveDisconnect(id: string, player: string, epoch: string) {
    const m = this.matches.get(id);
    if (!m) return;
    const i = this.seat(m, player);
    if (m.controls.get(i)?.epoch !== epoch) return;
    m.controls.delete(i);
    if (!m.controls.size && m.saved.state.tick >= this.rules.END) this.matches.delete(id);
    else if (!m.failed) this.persist(id, m);
  }
  close() {
    clearInterval(this.timer);
    for (const [id, m] of this.matches) if (!m.failed) this.persist(id, m);
    this.matches.clear();
    this.db.close();
  }
}
