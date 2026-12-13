import { encode } from './wire';
import { pack } from './powers';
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
import { hulls as fleet, courses, createRace, simulate, initialDrive, type Race } from './race';
import { finishes, paints, type Controls, type Phase, type RaceView } from './online';

const rulesVersion = 'tidebreak@1',
  contentVersion = 'tidebreak-content@1';
const hz = 90;
function invalid(): never {
  throw new SessionError('INVALID_INPUT', 'Проверьте параметры заезда');
}
function index(v: unknown, count = fleet.length): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= count) invalid();
  return v;
}
function settings(raw: unknown = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some((k) => k !== 'track'))
    invalid();
  return { track: 'track' in raw ? index(raw.track, courses.length) : 0 };
}
function parse(raw: unknown): Controls {
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    Object.keys(raw).some(
      (k) => !['axis', 'target', 'boost', 'throttle', 'hull', 'ready', 'use', 'compact'].includes(k),
    )
  )
    invalid();
  const { compact, axis, target, boost, throttle, hull, ready, use } = raw as Controls;
  const valid = (v: unknown, n = 1) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= n;
  if (
    (compact !== undefined && compact !== 1) ||
    (use !== undefined && (!Number.isInteger(use) || use < 0 || use > courses[0].boxes.length)) ||
    !valid(axis) ||
    !(target === null || valid(target, 16.8)) ||
    !valid(throttle) ||
    typeof boost !== 'boolean' ||
    typeof ready !== 'boolean'
  )
    invalid();
  return { compact, use, axis, target, boost, throttle, hull: index(hull), ready };
}
type State = {
  tick: number;
  phase: Phase;
  until: number;
  seats: {
    id: string;
    name: string;
    ready: boolean;
    state: Race;
    events: RaceView['events'];
    serial: number;
  }[];
};
type Control = { epoch: string; seq: number; seen: number; input?: Controls };
type Match = { data: State; controls: Map<number, Control>; failed?: boolean };
function fresh(input: StartMatchRequest): State {
  const { colors, hulls, ...options } = input.settings;
  const { track } = settings(options);
  if (hulls !== undefined && (!hulls || typeof hulls !== 'object' || Array.isArray(hulls))) invalid();
  if (colors !== undefined && (!colors || typeof colors !== 'object' || Array.isArray(colors))) invalid();
  const choices = hulls as Record<string, unknown> | undefined;
  const roster = input.participants;
  if (
    input.rulesVersion !== rulesVersion ||
    input.contentVersion !== contentVersion ||
    roster.length < 2 ||
    roster.length > 6 ||
    new Set(roster.map((p) => p.playerId)).size !== roster.length
  )
    invalid();
  const { racers, broken, peels } = createRace(track);
  const seed = Math.floor(Math.random() * 4294967296);
  racers.length = roster.length;
  const seats = roster.map((p, i) => {
    if (!p.playerId || p.controller.kind !== 'human' || p.controller.playerId !== p.playerId) invalid();
    const choice = choices?.[p.participantId];
    const model = choice === undefined ? 0 : index(choice);
    const color = (colors as Record<string, unknown> | undefined)?.[p.participantId];
    const paint = color === undefined ? paints[i] : finishes[index(color, finishes.length)];
    Object.assign(racers[i], { s: 0, x: 5.8 * (i - (roster.length - 1) / 2), paint, model });
    return {
      id: p.playerId,
      name: p.displayName,
      ready: choice !== undefined,
      state: { ...createRace(track, model, seed), racers, broken, peels },
      events: [],
      serial: 0,
    };
  });
  return { seats, tick: 0, phase: 'garage', until: hz * (seats.every((s) => s.ready) ? 5 : 45) };
}
function step({ data: d, controls }: Match) {
  d.tick++;
  if (d.phase === 'garage' && (d.tick >= d.until || d.seats.every((s, i) => s.ready && controls.has(i)))) {
    d.phase = 'start';
    d.until = d.tick + 3 * hz;
  } else if (d.phase === 'start' && d.tick >= d.until) {
    d.phase = 'race';
    d.until = d.tick + 360 * hz;
  } else if (d.phase === 'race') {
    const world = d.seats[0].state;
    const drivers = d.seats.map((s, i) => {
      const c = controls.get(i);
      return {
        state: s.state,
        input: c?.input && d.tick - c.seen < 32 ? c.input : initialDrive(),
        parked: !c || d.tick - c.seen > hz * 2,
        emit(kind: RaceView['events'][number]['kind']) {
          s.events.push({ kind, id: ++s.serial });
          if (s.events.length > 8) s.events.shift();
        },
      };
    });
    simulate(world, 1 / hz, drivers);
    if (d.tick >= d.until || world.racers.every((p) => p.finished)) d.phase = 'result';
    else if (world.racers.some((p) => p.finished)) d.until = Math.min(d.until, d.tick + 30 * hz);
  }
}
function seat(m: Match, id: string) {
  const i = m.data.seats.findIndex((s) => s.id === id);
  if (i < 0) throw new SessionError('FORBIDDEN', 'Нет доступа к заезду', 403);
  return i;
}
function view(m: Match, me: number): RaceView {
  const { seats, phase, tick, until } = m.data;
  const { state, events } = seats[me];
  const racers = [state.racers[me], ...state.racers.filter((b) => b.id !== me)].map((p, id) => ({
    ...p,
    id,
  }));
  return {
    compact: 1,
    phase,
    remaining: Math.max(0, (until - tick) / hz),
    me,
    race: {
      ...state,
      racers,
      peels: state.peels.map((p) => ({ ...p })),
      broken: [...state.broken],
      splits: [...state.splits],
    },
    pilots: seats.map((s, i) => ({
      name: s.name,
      hull: s.state.hull,
      ready: s.ready,
      online: m.controls.has(i),
      seat: i,
      paint: state.racers[i].paint,
      finish: state.racers[i].finished,
      distance: state.racers[i].s,
    })),
    events: events.slice(),
  };
}
export class TidebreakRuntime implements RealtimeGameRuntime {
  readonly wireVersion = 'tidebreak-live@1';
  private db: Database.Database;
  private active = new Map<string, Match>();
  private timer?: ReturnType<typeof setInterval>;
  constructor(path: string, auto = true) {
    this.db = new Database(path);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS tidebreak_matches(id TEXT PRIMARY KEY, room TEXT, command TEXT UNIQUE, fingerprint TEXT, body TEXT, finished INTEGER); CREATE UNIQUE INDEX IF NOT EXISTS tidebreak_active ON tidebreak_matches(room) WHERE finished=0',
    );
    for (const { id } of this.db.prepare('SELECT id FROM tidebreak_matches WHERE finished=0').all() as {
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
      gameId: 'tidebreak',
      title: 'TIDEBREAK',
      collectionId: 'other',
      minPlayers: 2,
      maxPlayers: 6,
      supportsBots: false,
      supportsRoomRematch: true,
      rulesVersion,
      contentVersion,
      status: 'available',
      runtime: this,
      normalizeSettings: settings,
      reconcileRoster(options, participants) {
        const choices = options.hulls as Record<string, number> | undefined;
        if (!choices) return options;
        const seats = new Set(participants.map((p) => p.participantId));
        return {
          ...options,
          ...(options.colors
            ? {
                colors: Object.fromEntries(
                  Object.entries(options.colors as Record<string, number>).filter(([id]) => seats.has(id)),
                ),
              }
            : {}),
          hulls: Object.fromEntries(Object.entries(choices).filter(([id]) => seats.has(id))),
        };
      },
    };
  }
  async createMatch(input: StartMatchRequest) {
    if (!input.roomId || !input.startCommandId) invalid();
    const data = fresh(input),
      hash = createHash('sha256').update(canonicalJson(input)).digest('hex');
    const old = this.db
      .prepare(
        'SELECT id,fingerprint FROM tidebreak_matches WHERE command=? OR (room=? AND finished=0) ORDER BY command=? DESC LIMIT 1',
      )
      .get(input.startCommandId, input.roomId, input.startCommandId) as
      { id: string; fingerprint: string } | undefined;
    if (old) {
      if (old.fingerprint !== hash) throw new SessionError('START_CONFLICT', 'Заезд уже начался', 409);
      return { matchId: old.id };
    }
    const matchId = randomUUID();
    this.db
      .prepare('INSERT INTO tidebreak_matches VALUES(?,?,?,?,?,0)')
      .run(matchId, input.roomId, input.startCommandId, hash, JSON.stringify(data));
    this.active.set(matchId, { data, controls: new Map() });
    return { matchId };
  }
  private get(id: string): Match {
    const found = this.active.get(id);
    if (found?.failed) throw new SessionError('LIVE_UNAVAILABLE', 'Заезд недоступен', 503);
    if (found) return found;
    const row = this.db.prepare("SELECT body FROM tidebreak_matches WHERE id=? AND (finished=0 OR json_extract(body,'$.phase')='result')").get(id) as
      { body: string } | undefined;
    if (!row) throw new SessionError('MATCH_NOT_FOUND', 'Заезд не найден', 404);
    const data = JSON.parse(row.body) as State;
    const { racers, broken, peels = [] } = data.seats[0].state;
    for (const boat of racers) if (boat.item === undefined) Object.assign(boat, pack());
    for (const s of data.seats) Object.assign(s.state, { racers, broken, peels, seed: s.state.seed ?? 0 });
    const match = { data, controls: new Map() };
    if (data.phase !== 'result') this.active.set(id, match);
    return match;
  }
  private persist(id: string, d: State) {
    this.db
      .prepare('UPDATE tidebreak_matches SET body=?,finished=? WHERE id=?')
      .run(JSON.stringify(d), Number(d.phase === 'result'), id);
  }
  advanceTicks(n: number) {
    for (const [id, m] of this.active) {
      if (m.failed) continue;
      try {
        for (let i = 0; i < n; i++) {
          const d = m.data;
          if (d.phase === 'result') break;
          const before = d.phase;
          step(m);
          if (before !== d.phase || d.tick % hz === 0) this.persist(id, d);
        }
        if (m.data.phase === 'result' && !m.controls.size) this.active.delete(id);
      } catch (error) {
        m.failed = true;
        console.error('TIDEBREAK checkpoint failed', error);
      }
    }
  }
  async stopRoom(_roomId: string, startId: string) {
    const row = this.db.prepare('SELECT id FROM tidebreak_matches WHERE command=?').get(startId) as {id:string} | undefined;
    if (!row) return;
    const match = this.active.get(row.id);
    if (match && !match.failed) this.persist(row.id, match.data);
    this.db.prepare('UPDATE tidebreak_matches SET finished=1 WHERE id=?').run(row.id);
    this.active.delete(row.id);
  }
  async status(id: string) {
    const d = this.get(id).data;
    if (d.phase !== 'result') return { finished: false };
    return { finished: true, outcome: { times: d.seats[0].state.racers.map((p) => p.finished || null) } };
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
    if (m.controls.get(i)?.epoch !== epoch) m.controls.set(i, { epoch, seq: -1, seen: m.data.tick });
    this.active.set(id, m);
    return this.liveSnapshot(id, player, epoch);
  }
  private control(m: Match, i: number, epoch: string) {
    const c = m.controls.get(i);
    if (!c || c.epoch !== epoch) throw new SessionError('STALE_EPOCH', 'Заезд открыт в другой вкладке', 409);
    return c;
  }
  liveInput(id: string, player: string, frame: RealtimeInput) {
    const m = this.get(id),
      i = seat(m, player),
      c = this.control(m, i, frame.epoch);
    if (!Number.isSafeInteger(frame.seq) || frame.seq < 0) invalid();
    if (frame.seq <= c.seq || m.data.phase === 'result') return;
    const input = parse(frame.payload);
    c.input = input;
    c.seq = frame.seq;
    c.seen = m.data.tick;
    const s = m.data.seats[i];
    if (m.data.phase === 'garage' && !s.ready) {
      s.state.hull = input.hull;
      s.state.racers[i].model = input.hull;
      s.ready = input.ready;
    }
  }
  async liveSnapshot(id: string, player: string, epoch: string) {
    const m = this.get(id),
      i = seat(m, player),
      c = this.control(m, i, epoch);
    const state = view(m, i);
    return {
      tick: m.data.tick,
      serverTime: Date.now(),
      lastAcceptedSeq: c.seq,
      view: c.input?.compact ? encode(state) : state,
    };
  }
  liveDisconnect(id: string, player: string, epoch: string) {
    const m = this.active.get(id);
    if (!m) return;
    const i = seat(m, player);
    if (m.controls.get(i)?.epoch === epoch) m.controls.delete(i);
    if (!m.controls.size && m.data.phase === 'result') this.active.delete(id);
  }
  close() {
    clearInterval(this.timer);
    for (const [id, m] of this.active) if (!m.failed) this.persist(id, m.data);
    this.active.clear();
    this.db.close();
  }
}
