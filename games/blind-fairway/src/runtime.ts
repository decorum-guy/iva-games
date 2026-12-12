import Database from 'better-sqlite3'
import { createHash, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { canonicalJson, SessionError, type GameRegistration } from '@iva-games/session-kit'
import { choose, create, view, type State } from './rules'

const fingerprint = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex')
const conflict = () => new SessionError('REVISION_CONFLICT', 'Ход уже изменился.', 409)
const missing = () => new SessionError('NOT_FOUND', 'Партия не найдена.', 404)
const rulesVersion = 'blind-fairway@1',
  contentVersion = 'fleet@1'
export function fairway(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.pragma('busy_timeout=5000')
  db.pragma('journal_mode=WAL')
  db.exec(`CREATE TABLE IF NOT EXISTS fairway_matches (
    id TEXT PRIMARY KEY, command TEXT UNIQUE NOT NULL, fingerprint TEXT NOT NULL,
    roster TEXT NOT NULL, state TEXT NOT NULL, outcome TEXT
  );
  CREATE TABLE IF NOT EXISTS fairway_receipts (
    match TEXT NOT NULL, seat INTEGER NOT NULL, action TEXT NOT NULL, fingerprint TEXT NOT NULL,
    PRIMARY KEY(match,seat,action)
  )`)
  const start = db.prepare('SELECT id,fingerprint FROM fairway_matches WHERE command=?')
  const insert = db.prepare('INSERT INTO fairway_matches VALUES(?,?,?,?,?,NULL)')
  const get = db.prepare('SELECT roster,state FROM fairway_matches WHERE id=?')
  const save = db.prepare('UPDATE fairway_matches SET state=?,outcome=? WHERE id=?')
  const result = db.prepare('SELECT outcome FROM fairway_matches WHERE id=?')
  const receipt = db.prepare('SELECT fingerprint FROM fairway_receipts WHERE match=? AND seat=? AND action=?')
  const record = db.prepare('INSERT INTO fairway_receipts VALUES(?,?,?,?)')
  function seat(match: string, player: string) {
    const row = get.get(match) as { roster: string; state: string } | undefined
    if (!row) throw missing()
    const i = JSON.parse(row.roster).indexOf(player) as number
    if (!player || i < 0) throw new SessionError('FORBIDDEN', 'Нет места в этой игре.', 403)
    return { i, s: JSON.parse(row.state) as State }
  }
  // Presence is transient and never invalidates a turn or a pending selection.
  const seen = new Map<string, number>()
  function projection(s: State, i: number, match: string) {
    const now = Date.now()
    seen.set(match + ':' + i, now)
    return view(s, i, match, now - (seen.get(match + ':' + (1 - i)) ?? 0) < 8000)
  }
  const sweep = setInterval(() => {
    for (const [key, at] of seen) if (Date.now() - at > 15000) seen.delete(key)
  }, 30000)
  sweep.unref()
  const registration: GameRegistration = {
    gameId: 'blind-fairway',
    collectionId: 'other',
    title: 'Слепой фарватер',
    minPlayers: 2,
    maxPlayers: 2,
    supportsBots: false,
    supportsRoomRematch: true,
    status: 'available',
    rulesVersion,
    contentVersion,
    runtime: {
      async createMatch(input) {
        const ps = input.participants
        if (
          input.rulesVersion !== rulesVersion ||
          input.contentVersion !== contentVersion ||
          Object.keys(input.settings).length
        )
          throw new SessionError('INCOMPATIBLE_VERSION', 'Проверьте версию игры.', 409)
        if (
          ps.length !== 2 ||
          ps.some(
            (p) =>
              !p.playerId ||
              p.controller.kind !== 'human' ||
              p.controller.playerId !== p.playerId ||
              !p.participantId ||
              ![0, 1].includes(p.seatIndex),
          ) ||
          ps[0].playerId === ps[1].playerId ||
          ps[0].seatIndex === ps[1].seatIndex ||
          ps[0].participantId === ps[1].participantId
        )
          throw new SessionError('INVALID_ROSTER', 'Нужны два смотрителя.')
        const key = fingerprint(input)
        return db
          .transaction(() => {
            const old = start.get(input.startCommandId) as { id: string; fingerprint: string } | undefined
            if (old) {
              if (old.fingerprint !== key) throw conflict()
              return { matchId: old.id }
            }
            const matchId = randomUUID()
            const roster = ps.slice().sort((a, b) => a.seatIndex - b.seatIndex)
            insert.run(
              matchId,
              input.startCommandId,
              key,
              JSON.stringify(roster.map((p) => p.playerId)),
              JSON.stringify(
                create(
                  roster.map((p) => p.displayName),
                  randomInt,
                ),
              ),
            )
            return { matchId }
          })
          .immediate()
      },
      async status(match) {
        const row = result.get(match) as { outcome: string | null } | undefined
        if (!row) throw missing()
        return row.outcome ? { finished: true, outcome: JSON.parse(row.outcome) } : { finished: false }
      },
      async viewForPlayer(match, player) {
        const { i, s } = seat(match, player)
        return projection(s, i, match)
      },
      async applyAction(match, player, command) {
        const { actionId, expectedRevision, payload } = command
        if (
          !payload ||
          typeof payload !== 'object' ||
          !('match' in payload && 'action' in payload) ||
          Object.keys(payload).length !== 2 ||
          payload.match !== match ||
          typeof actionId !== 'string' ||
          actionId.length < 8 ||
          actionId.length > 100 ||
          !Number.isSafeInteger(expectedRevision)
        )
          throw conflict()
        const key = fingerprint(command)
        return db
          .transaction(() => {
            const { i, s } = seat(match, player)
            const old = receipt.get(match, i, actionId) as { fingerprint: string } | undefined
            if (old) {
              if (old.fingerprint !== key)
                throw new SessionError('IDEMPOTENCY_CONFLICT', 'Действие изменилось.', 409)
              return projection(s, i, match)
            }
            // The other captain's private draft pick cannot change this offer.
            const parallelPick =
              s.phase === 'draft' &&
              !s.players[1 - i].offer.length &&
              expectedRevision === s.revision - 1 &&
              payload.action &&
              typeof payload.action === 'object' &&
              'kind' in payload.action &&
              payload.action.kind === 'draft'
            if (
              (expectedRevision !== s.revision && !parallelPick) ||
              !choose(s, i, payload.action, randomInt)
            )
              throw conflict()
            record.run(match, i, actionId, key)
            save.run(JSON.stringify(s), s.end ? JSON.stringify({ ...s.end, scores: s.score }) : null, match)
            return projection(s, i, match)
          })
          .immediate()
      },
    },
  }
  return {
    registration,
    close: () => {
      clearInterval(sweep)
      db.close()
    },
  }
}
