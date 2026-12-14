import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import {
  canonicalJson, SessionError, type ActionEnvelope, type GameRegistration, type Participant, type StartMatchRequest,
} from '@iva-games/session-kit'
import { leaders, version } from '../core/city'
import { act, advance, awayAfter, createMatch, revision, view, type Match, type Member } from '../core/play'

const game = 'monster-view'
const content = game + '-content@1'
const random32 = () => randomBytes(4).readUInt32LE(0)
const hash = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex')
const invalid = () => new SessionError('INVALID_INPUT', 'Проверьте параметры партии.')
const stale = () => new SessionError('REVISION_CONFLICT', 'Этот выбор уже закрыт.', 409)
const missing = () => new SessionError('NOT_FOUND', 'Партия не найдена.', 404)
const closed = () => new SessionError('ROOM_CLOSED', 'Комната закрыта.', 409)
const conflict = () => new SessionError('IDEMPOTENCY_CONFLICT', 'Команда уже принята.', 409)
const denied = () => new SessionError('FORBIDDEN', 'У вас нет места в этой игре.', 403)

type Roster = { seats: string[]; players: (string | null)[] }
type RecordRow = { id: string; roster: string; state: string; stamp: number; stopped: number }
type Saved = { id: string; team: Roster; m: Match; now: number; changed: boolean }
function freeze(members: Participant[]) {
  if (!Array.isArray(members) || members.length < 2 || members.length > 4) throw invalid()
  const real = members.filter((p) => p?.controller?.kind === 'human')
  if (!real.length || new Set(real.map((p) => p.playerId)).size !== real.length ||
      new Set(members.map((p) => p?.participantId)).size !== members.length ||
      new Set(members.map((p) => p?.seatIndex)).size !== members.length) throw invalid()
  const bySeat = [...members].sort((a, b) => a.seatIndex - b.seatIndex)
  const people = bySeat.map((p): Member => {
    if (!p || typeof p.participantId !== 'string' || !p.participantId ||
        typeof p.displayName !== 'string' || !p.displayName || !Number.isInteger(p.seatIndex) ||
        p.seatIndex < 0 || p.seatIndex >= 4) throw invalid()
    const c = p.controller
    if (c?.kind === 'human' && typeof p.playerId === 'string' && p.playerId && p.playerId === c.playerId) {
      return { name: p.displayName }
    }
    if (c?.kind === 'bot' && p.playerId === null && c.botVersion === '1' &&
        ['easy', 'normal', 'hard'].includes(c.difficulty) && c.botProfileId === game + ':' + c.difficulty) {
      return { name: p.displayName, bot: c.difficulty }
    }
    throw invalid()
  })
  const team: Roster = {
    seats: bySeat.map((p) => p.participantId),
    players: bySeat.map((p) => p.playerId),
  }
  return { people, roster: JSON.stringify(team) }
}

function outcome(m: Match, team: Roster) {
  return {
    reason: 'completed',
    scores: Object.fromEntries(team.seats.map((id, i) => [id, m.city.cash[i]])),
    winnerParticipantIds: leaders(m.city.cash).map((i) => team.seats[i]),
  }
}

// The room service already owns account, membership, invitations, expiry,
// rematch votes and visibility. This adapter stores only its frozen seats and
// uses the project's existing runtime path. No new public routes or clocks.
export function monsterView(path: string, clock = Date.now, seed = random32) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = new Database(path)
  db.pragma('busy_timeout=5000')
  db.pragma('journal_mode=WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS monster_view_v1 (
      id TEXT PRIMARY KEY, room TEXT NOT NULL, round TEXT NOT NULL,
      command TEXT UNIQUE NOT NULL, fingerprint TEXT NOT NULL, roster TEXT NOT NULL,
      state TEXT NOT NULL, stamp INTEGER NOT NULL, result TEXT, stopped INTEGER NOT NULL DEFAULT 0,
      UNIQUE(room, round)
    );
    CREATE TABLE IF NOT EXISTS monster_view_actions_v1 (
      match TEXT NOT NULL, seat INTEGER NOT NULL, action TEXT NOT NULL, fingerprint TEXT NOT NULL,
      PRIMARY KEY (match, seat, action)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS monster_view_stops_v1 (
      room TEXT NOT NULL, command TEXT NOT NULL, PRIMARY KEY (room, command)
    ) WITHOUT ROWID;
  `)
  const get = db.prepare('SELECT id,roster,state,stamp,stopped FROM monster_view_v1 WHERE id=?')
  const history = db.prepare('SELECT id,roster,state,stamp,stopped FROM monster_view_v1 WHERE room=? ORDER BY rowid DESC LIMIT 1')
  const prior = db.prepare('SELECT id,fingerprint,stopped FROM monster_view_v1 WHERE command=? OR (room=? AND round=?)')
  const add = db.prepare('INSERT INTO monster_view_v1 (id,room,round,command,fingerprint,roster,state,stamp) VALUES (?,?,?,?,?,?,?,?)')
  const save = db.prepare('UPDATE monster_view_v1 SET state=?,stamp=?,result=COALESCE(result,?) WHERE id=?')
  const result = db.prepare('SELECT result,stopped FROM monster_view_v1 WHERE id=?')
  const request = db.prepare('SELECT fingerprint FROM monster_view_actions_v1 WHERE match=? AND seat=? AND action=?')
  const receipt = db.prepare('INSERT INTO monster_view_actions_v1 VALUES (?,?,?,?)')
  const stopped = db.prepare('SELECT 1 FROM monster_view_stops_v1 WHERE room=? AND command=?')
  const stop = db.prepare('INSERT OR IGNORE INTO monster_view_stops_v1 VALUES (?,?)')
  const mark = db.prepare('UPDATE monster_view_v1 SET stopped=1 WHERE room=? AND command=?')

  const start = db.transaction((input: StartMatchRequest) => {
    if (!input || input.rulesVersion !== version || input.contentVersion !== content) {
      throw new SessionError('INCOMPATIBLE_VERSION', 'Проверьте версию игры.', 409)
    }
    if (!input.roomId || !input.startCommandId || !input.settings || typeof input.settings !== 'object' ||
        Array.isArray(input.settings) || Object.keys(input.settings).length ||
        (input.roundKey !== undefined && (!input.roundKey || typeof input.roundKey !== 'string'))) throw invalid()
    const { startCommandId: key, roomId: room } = input
    if (stopped.get(room, key)) throw closed()
    const round = input.roundKey ?? ''
    const fp = hash(input)
    const old = prior.get(key,room,round) as { id:string; fingerprint:string; stopped:number } | undefined
    if (old) {
      if (old.fingerprint !== fp) throw conflict()
      if (old.stopped) throw closed()
      return { matchId: old.id }
    }
    const { people, roster } = freeze(input.participants)
    const previous = history.get(room) as RecordRow | undefined
    let map: number | undefined, previousLead: number | undefined
    if (previous) {
      if (previous.stopped) throw closed()
      const last = JSON.parse(previous.state) as Match
      if (last.phase !== 'end' || !round) throw stale()
      if (last.proposal === 'same' && previous.roster === roster && last.people.every((p,i) => p.bot || last.approved[i])) {
        map = last.map
        previousLead = last.city.guides[0]
      }
    }
    const matchId = randomUUID()
    const now = clock()
    const m = createMatch(people, seed(), now, map, previousLead)
    add.run(matchId,room,round,key,fp,roster,JSON.stringify(m),now)
    return { matchId }
  })

  function load(id: string): Saved {
    const row = get.get(id) as RecordRow | undefined
    if (!row) throw missing()
    if (row.stopped) throw closed()
    const m = JSON.parse(row.state) as Match
    return { id, m, team: JSON.parse(row.roster) as Roster, now: Math.max(clock(), row.stamp), changed:false }
  }

  function tick(s: Saved) {
    s.changed = advance(s.m,s.now)
  }
  function persist(s: Saved) {
    if (!s.changed) return
    const final = s.m.phase === 'end' ? JSON.stringify(outcome(s.m, s.team)) : null
    save.run(JSON.stringify(s.m),s.now,final,s.id)
  }
  function arrive(s: Saved, player: string) {
    const i = s.team.players.indexOf(player)
    if (!player || i < 0 || s.m.people[i].bot) throw denied()
    // Catch up first. A reconnect cannot erase an absence or replay a turn.
    tick(s)
    if (s.m.phase !== 'end' && (s.changed || s.now - s.m.lastSeen[i] >= 2000)) {
      s.m.lastSeen[i] = s.now
      s.changed = true
    }
    return i
  }
  const enter = db.transaction((id: string, player: string) => {
    const s = load(id)
    const i = arrive(s,player)
    persist(s)
    return view(s.m,i,s.now)
  })

  const action = db.transaction((id: string, player: string, command: ActionEnvelope) => {
    if (!command || typeof command.actionId !== 'string' || command.actionId.length < 8 ||
        command.actionId.length > 100 || !Number.isSafeInteger(command.expectedRevision)) throw invalid()
    const { payload: p, expectedRevision, actionId } = command
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== 2 ||
        !Object.hasOwn(p, 'match') || !('match' in p) || !Object.hasOwn(p, 'move') || !('move' in p)) throw invalid()
    if (p.match !== id) throw stale()
    const s = load(id)
    const i = arrive(s,player)
    const fp = hash(command)
    const old = request.get(id,i,actionId) as { fingerprint:string } | undefined
    let failure: SessionError | undefined
    if (old) {
      // A repeated request returns the current projection, never a cached
      // private screen from an earlier phase.
      if (old.fingerprint !== fp) failure = conflict()
    } else if (expectedRevision !== revision(s.m,i)) {
      failure = stale()
    } else if (!act(s.m,i,p.move,s.now)) {
      failure = invalid()
    } else {
      receipt.run(id,i,actionId,fp)
      s.changed = true
    }
    persist(s)
    return failure ?? view(s.m,i,s.now)
  })
  const check = db.transaction((id: string) => {
    const row = result.get(id) as { result: string | null; stopped: number } | undefined
    if (!row) throw missing()
    if (row.stopped) throw closed()
    if (row.result) return { finished:true, outcome: JSON.parse(row.result) }
    const s = load(id)
    tick(s)
    persist(s)
    if (s.m.phase === 'end') return { finished:true, outcome: outcome(s.m,s.team) }
    const live = s.m.people.some((p,i) => !p.bot && s.now - s.m.lastSeen[i] < awayAfter)
    return { finished:false, humanConnected:live }
  })
  const stopRound = db.transaction((room: string, command: string) => {
    stop.run(room,command)
    mark.run(room,command)
  })
  const registration = {
    gameId: game, collectionId: 'other', title: 'Вид на монстра', minPlayers: 2, maxPlayers: 4, supportsBots: true,
    status: 'available', rulesVersion: version, contentVersion: content, separateRoundStorage: true,
    supportsRoomRematch: true,
    runtime: {
      async createMatch(input) { return start.immediate(input) },
      async status(match) { return check.immediate(match) },
      async viewForPlayer(match, player) { return { match, ...enter.immediate(match,player) } },
      async applyAction(match,player,command) {
        const response = action.immediate(match,player,command)
        // Rejected late commands still commit any elapsed deadlines.
        if (response instanceof SessionError) throw response
        return { match, ...response }
      },
      async stopRoom(room, command) { stopRound.immediate(room,command) },
    },
  } satisfies GameRegistration
  return { registration, close() { db.close() } }
}
