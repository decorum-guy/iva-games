import Database from 'better-sqlite3'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { SessionError, canonicalJson, type GameRegistration, type Participant } from '@iva-games/session-kit'
import { ids, series, type Id } from './meta'
import { choose, create, view, passMissing } from './engine'
import type { Table } from './table'
const invalid = () => new SessionError('INVALID_INPUT', 'Неверные данные партии.')
const stale = () => new SessionError('REVISION_CONFLICT', 'Этот выбор уже закрыт.', 409)
const hash = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex')

function seats(id: Id, players: Participant[]) {
  const { min, max } = series[id]
  const active = players.filter((p) => p.controller.kind === 'human')
  if (
    players.length < min ||
    players.length > max ||
    !active.length ||
    new Set(players.map((p) => p.participantId)).size !== players.length ||
    new Set(players.map((p) => p.seatIndex)).size !== players.length ||
    new Set(active.map((p) => p.playerId)).size !== active.length
  )
    throw invalid()
  return players.map(({ displayName: name, playerId, controller: c }) => {
    if (c.kind === 'human' && playerId && playerId === c.playerId) return { name }
    if (
      c.kind === 'bot' &&
      playerId === null &&
      ['easy', 'normal', 'hard'].includes(c.difficulty) &&
      c.botProfileId === id + ':' + c.difficulty &&
      c.botVersion === '1'
    )
      return { name, bot: c.difficulty }
    throw invalid()
  })
}
export function partyGames(path: string, clock = Date.now) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = new Database(path)
  db.pragma('busy_timeout=5000')
  db.pragma('journal_mode=WAL')
  db.exec(`CREATE TABLE IF NOT EXISTS party_v1 (
   id TEXT PRIMARY KEY, game TEXT NOT NULL, command TEXT UNIQUE NOT NULL, fingerprint TEXT NOT NULL,
   members TEXT NOT NULL, state TEXT NOT NULL, outcome TEXT
 );
 CREATE TABLE IF NOT EXISTS party_actions_v1 (
   match TEXT NOT NULL, seat INTEGER NOT NULL, action TEXT NOT NULL, fingerprint TEXT NOT NULL,
   PRIMARY KEY(match,seat,action)
 )`)
  const get = db.prepare('SELECT members,state FROM party_v1 WHERE game=? AND id=?')
  const outcome = db.prepare('SELECT outcome FROM party_v1 WHERE game=? AND id=?')
  const receipt = db.prepare('SELECT fingerprint FROM party_actions_v1 WHERE match=? AND seat=? AND action=?')
  const put = db.prepare('INSERT INTO party_actions_v1 VALUES (?,?,?,?)')
  const save = db.prepare('UPDATE party_v1 SET state=?, outcome=? WHERE id=?')
  const prior = db.prepare('SELECT id,fingerprint FROM party_v1 WHERE command=?')
  const add = db.prepare('INSERT INTO party_v1 VALUES (?,?,?,?,?,?,NULL)')
  function load(id: Id, match: string, player: string) {
    const row = get.get(id, match) as { members: string; state: string } | undefined
    if (!row) throw new SessionError('NOT_FOUND', 'Партия не найдена.', 404)
    const i = (JSON.parse(row.members) as (string | null)[]).indexOf(player)
    if (!player || i < 0) throw new SessionError('FORBIDDEN', 'Нет места в этой игре.', 403)
    return { i, s: JSON.parse(row.state) as Table }
  }
  function registration(id: Id): GameRegistration {
    const { min, max, name } = series[id],
      rulesVersion = id + '@1',
      contentVersion = id + '-content@1'
    return {
      gameId: id,
      collectionId: 'other',
      title: name[0],
      minPlayers: min,
      maxPlayers: max,
      supportsBots: true,
      supportsRoomRematch: true,
      status: 'available',
      rulesVersion,
      contentVersion,
      runtime: {
        async createMatch(input) {
          if (
            input.rulesVersion !== rulesVersion ||
            input.contentVersion !== contentVersion ||
            Object.keys(input.settings).length
          )
            throw new SessionError('INCOMPATIBLE_VERSION', 'Проверьте версию игры.', 409)
          const roster = seats(id, input.participants)
          const key = hash(input)
          return db
            .transaction(() => {
              const old = prior.get(input.startCommandId) as { id: string; fingerprint: string } | undefined
              if (old) {
                if (old.fingerprint !== key) throw stale()
                return { matchId: old.id }
              }
              const matchId = randomUUID()
              const s = create(id, roster, randomBytes(4).readUInt32LE(), clock())
              add.run(
                matchId,
                id,
                input.startCommandId,
                key,
                JSON.stringify(input.participants.map((p) => p.playerId)),
                JSON.stringify(s),
              )
              return { matchId }
            })
            .immediate()
        },
        async viewForPlayer(match, player) {
          const { i, s } = load(id, match, player)
          return view(s, i)
        },
        async status(match) {
          const result = outcome.get(id, match) as { outcome: string | null } | undefined
          if (!result) throw new SessionError('NOT_FOUND', 'Партия не найдена.', 404)
          return result.outcome
            ? { finished: true, outcome: JSON.parse(result.outcome) }
            : { finished: false }
        },
        async applyAction(match, player, command) {
          const { payload: p, actionId, expectedRevision } = command
          if (
            !p ||
            typeof p !== 'object' ||
            !('match' in p && 'step' in p && 'choice' in p) ||
            Object.keys(p).length !== 3 ||
            typeof p.step !== 'number' ||
            typeof p.choice !== 'number' ||
            !Number.isSafeInteger(expectedRevision)
          )
            throw invalid()
          if (p.match !== match) throw stale()
          const { step, choice } = p,
            key = hash(command)
          return db
            .transaction(() => {
              const { i, s } = load(id, match, player)
              const old = receipt.get(match, i, actionId) as { fingerprint: string } | undefined
              if (old) {
                if (old.fingerprint !== key)
                  throw new SessionError('IDEMPOTENCY_CONFLICT', 'Выберите ещё раз.', 409)
                return view(s, i)
              }
              // Independent sealed votes from the same step may arrive in either order.
              if (
                expectedRevision < 1 ||
                expectedRevision > s.revision ||
                s.step !== step ||
                !(choice === -1 ? passMissing(s, i, step, clock()) : choose(s, i, step, choice, clock()))
              )
                throw stale()
              put.run(match, i, actionId, key)
              save.run(
                JSON.stringify(s),
                s.end ? JSON.stringify({ winners: s.end.winners, scores: s.scores, won: s.end.won }) : null,
                match,
              )
              return view(s, i)
            })
            .immediate()
        },
      },
    }
  }
  return { games: ids.map(registration), close: () => db.close() }
}
