import Database from 'better-sqlite3';
import { randomUUID, createHash } from 'node:crypto';
import {
  SessionError,
  canonicalJson,
  type GameRegistration,
  type RealtimeGameRuntime,
  type RealtimeInput,
  type StartMatchRequest,
} from '@iva-games/session-kit';

import {
  create,
  command,
  snapshot,
  END,
  HZ as hz,
  N,
  step,
  totals,
  type Mine,
  type Command,
  type Pilot,
  type Mode,
} from './mine';
const rulesVersion = 'gold-vein@1',
  contentVersion = 'gold-vein-content@1';
function invalid(): never {
  throw new SessionError('INVALID_INPUT', 'Проверьте параметры шахты');
}
function settings(raw: unknown = {}): { mode: Mode } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some((k) => k !== 'mode'))
    invalid();
  const mode = 'mode' in raw ? raw.mode : 'rivals';
  if (mode !== 'rivals' && mode !== 'crew' && mode !== 'pairs') invalid();
  return { mode };
}
function parse(raw: unknown): Command {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('act' in raw) ||
    !('at' in raw) ||
    typeof raw.act !== 'string' ||
    !['go', 'stop', 'home', 'buy', 'drop', 'scan', 'blast', 'grab', 'brace', 'pump'].includes(raw.act) ||
    typeof raw.at !== 'number' ||
    !Number.isInteger(raw.at) ||
    raw.at < 0 ||
    raw.at >= N
  )
    invalid();
  return { act: raw.act as Command['act'], at: raw.at };
}
type State = { mine: Mine; players: (string | null)[] };
type Match = { data: State; controls: Map<number, { epoch: string; seq: number }>; failed?: boolean };
function fresh(input: StartMatchRequest): State {
  const { mode } = settings(input.settings);
  const players = input.participants.map((p) => p.playerId);
  const humans = players.filter(Boolean);
  if (
    input.rulesVersion !== rulesVersion ||
    input.contentVersion !== contentVersion ||
    players.length < 2 ||
    players.length > 6 ||
    !humans.length ||
    new Set(humans).size !== humans.length
  )
    invalid();
  const roster: Pilot[] = input.participants.map((p) => {
    if (p.controller.kind === 'bot' && !p.playerId)
      return { name: p.displayName, bot: p.controller.difficulty };
    if (p.controller.kind !== 'human' || !p.playerId || p.playerId !== p.controller.playerId) invalid();
    return { name: p.displayName };
  });
  if (mode === 'crew' && !roster.some((p) => p.bot)) {
    for (let i = 0; i < Math.min(3, humans.length); i++)
      roster.push({ name: ['Atlas', 'Boreas', 'Caldera'][i], bot: 'normal' });
  }
  return { mine: create(Math.floor(Math.random() * 4294967296), roster, mode), players };
}
function seat(m: Match, player: string) {
  const i = m.data.players.indexOf(player);
  if (!player || i < 0) throw new SessionError('FORBIDDEN', 'Нет доступа к шахте', 403);
  return i;
}
function view(m: Match, me: number) {
  return { me, mine: snapshot(m.data.mine, me) };
}
export class VeinRuntime implements RealtimeGameRuntime {
  readonly wireVersion = 'gold-vein-live@1';
  private db: Database.Database;
  private active = new Map<string, Match>();
  private timer?: ReturnType<typeof setInterval>;
  constructor(path: string, auto = true) {
    this.db = new Database(path);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS vein_matches(id TEXT PRIMARY KEY, room TEXT, command TEXT UNIQUE, fingerprint TEXT, body TEXT, finished INTEGER); CREATE UNIQUE INDEX IF NOT EXISTS vein_active ON vein_matches(room) WHERE finished=0',
    );
    for (const { id } of this.db.prepare('SELECT id FROM vein_matches WHERE finished=0').all() as {
      id: string;
    }[])
      this.get(id);
    if (auto) {
      let last = performance.now();
      this.timer = setInterval(() => {
        const n = Math.floor(((performance.now() - last) * hz) / 1000);
        if (!this.active.size) {
          last = performance.now();
          return;
        }
        if (n > 0) {
          last += (n * 1000) / hz;
          this.advanceTicks(Math.min(n, 18));
        }
      }, 10);
      this.timer.unref();
    }
  }
  registration(): GameRegistration {
    return {
      gameId: 'gold-vein',
      title: 'Золотая жила',
      collectionId: 'other',
      minPlayers: 2,
      maxPlayers: 6,
      supportsBots: true,
      supportsRoomRematch: true,
      rulesVersion,
      contentVersion,
      status: 'available',
      runtime: this,
      normalizeSettings: settings,
    };
  }
  async createMatch(input: StartMatchRequest) {
    if (!input.roomId || !input.startCommandId) invalid();
    const data = fresh(input),
      hash = createHash('sha256').update(canonicalJson(input)).digest('hex');
    const old = this.db
      .prepare(
        'SELECT id,fingerprint FROM vein_matches WHERE command=? OR (room=? AND finished=0) ORDER BY command=? DESC LIMIT 1',
      )
      .get(input.startCommandId, input.roomId, input.startCommandId) as
      { id: string; fingerprint: string } | undefined;
    if (old) {
      if (old.fingerprint !== hash) throw new SessionError('START_CONFLICT', 'Матч уже начался', 409);
      return { matchId: old.id };
    }
    const matchId = randomUUID();
    this.db
      .prepare('INSERT INTO vein_matches VALUES(?,?,?,?,?,0)')
      .run(matchId, input.roomId, input.startCommandId, hash, JSON.stringify(data));
    this.active.set(matchId, { data, controls: new Map() });
    return { matchId };
  }
  private get(id: string): Match {
    const found = this.active.get(id);
    if (found?.failed) throw new SessionError('LIVE_UNAVAILABLE', 'Матч недоступен', 503);
    if (found) return found;
    const row = this.db
      .prepare(
        "SELECT body FROM vein_matches WHERE id=? AND (finished=0 OR json_extract(body,'$.mine.tick')>=36000)",
      )
      .get(id) as { body: string } | undefined;
    if (!row) throw new SessionError('MATCH_NOT_FOUND', 'Матч не найден', 404);
    const data = JSON.parse(row.body) as State;
    const match = { data, controls: new Map() };
    if (data.mine.tick < END) this.active.set(id, match);
    return match;
  }
  private persist(id: string, d: State) {
    this.db
      .prepare('UPDATE vein_matches SET body=?,finished=? WHERE id=?')
      .run(JSON.stringify(d), Number(d.mine.tick >= END), id);
  }
  advanceTicks(n: number) {
    for (const [id, m] of this.active) {
      if (m.failed) continue;
      try {
        for (let i = 0; i < n; i++) {
          const d = m.data;
          if (d.mine.tick >= END) break;
          step(d.mine);
          if (d.mine.tick === END || d.mine.tick % (hz * 4) === 0) this.persist(id, d);
        }
        if (m.data.mine.tick === END && !m.controls.size) this.active.delete(id);
      } catch (error) {
        m.failed = true;
        console.error('Gold Vein checkpoint failed', error);
      }
    }
  }
  async stopRoom(_roomId: string, startId: string) {
    const row = this.db.prepare('SELECT id FROM vein_matches WHERE command=?').get(startId) as
      { id: string } | undefined;
    if (!row) return;
    const match = this.active.get(row.id);
    if (match && !match.failed) this.persist(row.id, match.data);
    this.db.prepare('UPDATE vein_matches SET finished=1 WHERE id=?').run(row.id);
    this.active.delete(row.id);
  }
  async status(id: string) {
    const d = this.get(id).data;
    if (d.mine.tick < END) return { finished: false };
    return { finished: true, outcome: { scores: totals(d.mine) } };
  }
  async viewForPlayer(id: string, player: string) {
    const m = this.get(id);
    return view(m, seat(m, player));
  }
  async applyAction(): Promise<never> {
    throw new SessionError('INVALID_ACTION', 'Используйте управление в игре');
  }
  async liveConnect(id: string, player: string, epoch: string) {
    const m = this.get(id),
      i = seat(m, player);
    if (m.controls.get(i)?.epoch !== epoch) m.controls.set(i, { epoch, seq: -1 });
    this.active.set(id, m);
    return this.liveSnapshot(id, player, epoch);
  }
  private control(m: Match, i: number, epoch: string) {
    const c = m.controls.get(i);
    if (!c || c.epoch !== epoch) throw new SessionError('STALE_EPOCH', 'Матч открыт в другой вкладке', 409);
    return c;
  }
  liveInput(id: string, player: string, frame: RealtimeInput) {
    const m = this.get(id),
      i = seat(m, player),
      c = this.control(m, i, frame.epoch);
    if (!Number.isSafeInteger(frame.seq) || frame.seq < 0) invalid();
    if (frame.seq <= c.seq || m.data.mine.tick >= END) return;
    const action = parse(frame.payload);
    command(m.data.mine, m.data.mine.rigs[i], action);
    c.seq = frame.seq;
  }
  async liveSnapshot(id: string, player: string, epoch: string) {
    const m = this.get(id),
      i = seat(m, player),
      c = this.control(m, i, epoch);
    const state = view(m, i);
    return {
      tick: m.data.mine.tick,
      serverTime: Date.now(),
      lastAcceptedSeq: c.seq,
      view: {
        ...state,
        mine: { ...state.mine, tiles: String.fromCharCode(...state.mine.tiles.map((n) => 65 + n)) },
      },
    };
  }
  liveDisconnect(id: string, player: string, epoch: string) {
    const m = this.active.get(id);
    if (!m) return;
    const i = seat(m, player);
    if (m.controls.get(i)?.epoch === epoch) m.controls.delete(i);
    if (!m.controls.size && m.data.mine.tick >= END) this.active.delete(id);
  }
  close() {
    clearInterval(this.timer);
    for (const [id, m] of this.active) if (!m.failed) this.persist(id, m.data);
    this.active.clear();
    this.db.close();
  }
}
