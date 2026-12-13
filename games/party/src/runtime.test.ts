import { expect, it } from 'vitest'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Participant, GameRuntime, StartMatchRequest } from '@iva-games/session-kit'
import { ids, series, type Id } from './meta'
import type { View } from './table'
import { GRACE } from './engine'
import { partyGames } from './runtime'

function roster(id: Id, bots = 0): StartMatchRequest {
  const { max } = series[id]
  const participants = Array.from({ length: max }, (_, seatIndex): Participant => {
    const playerId = 'player' + seatIndex
    const p = { seatIndex, displayName: 'Гость ' + seatIndex, participantId: 'seat' + seatIndex }
    return seatIndex < max - bots
      ? { ...p, playerId, controller: { kind: 'human', playerId } }
      : {
          ...p,
          playerId: null,
          controller: { kind: 'bot', difficulty: 'normal', botVersion: '1', botProfileId: id + ':normal' },
        }
  })
  return {
    startCommandId: randomUUID(),
    roomId: 'room',
    participants,
    settings: {},
    rulesVersion: id + '@1',
    contentVersion: id + '-content@1',
  }
}
const read = (runtime: GameRuntime, match: string, i: number) =>
  runtime.viewForPlayer(match, 'player' + i) as Promise<View>
const action = (match: string, v: View, choice: number) => ({
  actionId: randomUUID(),
  expectedRevision: v.revision,
  payload: { match, choice, step: v.step },
})
it.each(ids)(
  '%s · restores sealed ballots, replays acknowledgements and keeps rematches separate',
  async (id) => {
    const dir = mkdtempSync(join(tmpdir(), 'iva-party-'))
    const file = join(dir, 'rooms.sqlite')
    let db = partyGames(file)
    const game = () => db.games.find((g) => g.gameId === id)!.runtime!
    try {
      const start = roster(id)
      let runtime = game()
      const { matchId: m } = await runtime.createMatch(start)
      expect(await runtime.createMatch(start)).toEqual({ matchId: m })
      await expect(runtime.createMatch({ ...start, roomId: 'other' })).rejects.toMatchObject({
        code: 'REVISION_CONFLICT',
      })
      await expect(runtime.viewForPlayer(m, 'other')).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await expect(
        db.games.find((g) => g.gameId !== id)!.runtime!.viewForPlayer(m, 'player0'),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' })
      let restored = false
      for (let cycle = 0; cycle < 82; cycle++) {
        const before = await Promise.all(start.participants.map((_, i) => read(runtime, m, i)))
        if (before[0].end) break
        const voters = before.filter((v) => !v.waiting)
        expect(voters.length).toBeGreaterThan(0)
        for (const [j, v] of voters.entries()) {
          const who = 'player' + v.mine,
            cmd = action(m, v, cycle % v.options.length)
          await expect(runtime.applyAction(m, who, action(m, v, 9999))).rejects.toMatchObject({
            code: 'REVISION_CONFLICT',
          })
          const next = (await runtime.applyAction(m, who, cmd)) as View
          if (!restored && voters.length > 1) {
            restored = true
            db.close()
            db = partyGames(file)
            runtime = game()
            expect(await read(runtime, m, v.mine)).toEqual(next)
            await expect(
              runtime.applyAction(m, who, { ...cmd, payload: { ...cmd.payload, choice: 9999 } }),
            ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })
          }
          expect(await runtime.applyAction(m, who, cmd)).toEqual(next)
          await expect(runtime.applyAction(m, who, { ...cmd, actionId: randomUUID() })).rejects.toMatchObject(
            { code: 'REVISION_CONFLICT' },
          )
          if (j < voters.length - 1) {
            const other = voters[j + 1]
            const seen = await read(runtime, m, other.mine)
            expect(seen).toEqual({ ...other, revision: v.revision + j + 1, locked: next.locked })
            for (const key of ['seed', 'votes', 'data', 'playerId']) expect(seen).not.toHaveProperty(key)
          }
        }
      }
      expect(restored).toBe(true)
      const final = await runtime.status(m)
      expect(final.finished).toBe(true)
      const again = await runtime.createMatch({ ...start, startCommandId: randomUUID() })
      expect(again.matchId).not.toBe(m)
      expect(await runtime.status(again.matchId)).toEqual({ finished: false })
      expect(await runtime.status(m)).toEqual(final)
      await expect(
        runtime.applyAction(again.matchId, 'player0', action(m, await read(runtime, again.matchId, 0), 0)),
      ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' })
    } finally {
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
it('uses a stand-in for the missing move only, after the grace period', async () => {
  let time = 100
  const db = partyGames(':memory:', () => time)
  try {
    const runtime = db.games.find((g) => g.gameId === 'carry-on')!.runtime!
    const { matchId: m } = await runtime.createMatch(roster('carry-on', 4))
    const first = await read(runtime, m, 0)
    await runtime.applyAction(m, 'player0', action(m, first, 1))
    const wait = await read(runtime, m, 0)
    time += GRACE - 1
    await expect(runtime.applyAction(m, 'player0', action(m, wait, -1))).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
    })
    time++
    await expect(runtime.applyAction(m, 'player1', action(m, wait, -1))).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
    })
    await runtime.applyAction(m, 'player0', action(m, wait, -1))
    expect(await read(runtime, m, 1)).toMatchObject({ step: first.step + 1, waiting: false, selected: -1 })
  } finally {
    db.close()
  }
})
