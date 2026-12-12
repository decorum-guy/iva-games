import { describe, it, expect } from 'vitest'
import { randomUUID } from 'node:crypto'
import { unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fairway } from './runtime'
import { choose, create, view, unit, damage, strength, maxTurns, type State, type View } from './rules'
const zero = () => 0
const init = () => create(['North', 'South'], zero)
const go = (s: State, kind: string, fields = {}) =>
  expect(choose(s, s.active, { kind, ...fields }, zero)).toBe(true)
describe('Fairway', () => {
  it('starts with an affordable curve, alternate opener and compensating life and salt', () => {
    const s = init()
    expect(s.players.map((p) => [p.hp, p.salt])).toEqual([
      [11, 2],
      [12, 3],
    ])
    expect(s.players.every((p) => p.hand.length === 5 && p.deck.length === 7)).toBe(true)
    s.turn = maxTurns
    go(s, 'salt')
    go(s, 'end')
    expect(s.score).toEqual([0, 1])
    expect(choose(s, 1, { kind: 'draft', pick: 1 }, zero)).toBe(true)
    expect(choose(s, 1, { kind: 'draft', pick: 0 }, zero)).toBe(false)
    expect(s.fight).toBe(1)
    const before = JSON.stringify(view(s, 0, 'm'))
    s.players[1].bonus[0] = 14
    expect(JSON.stringify(view(s, 0, 'm'))).toBe(before)
    go(s, 'draft', { pick: 0 })
    expect(s.active).toBe(1)
    expect(s.players[1].hand.at(-1)).toBe(14)
  })
  it('disallows wrong phases, wrong players, invented prices, repeats and impossible slots', () => {
    const s = init()
    const a = { kind: 'play', index: 0, lane: 0, victim: -1 }
    expect(choose(s, 0, a, zero)).toBe(false)
    expect(choose(s, 1, { kind: 'salt' }, zero)).toBe(false)
    go(s, 'draw')
    for (const action of [
      { kind: 'salt' },
      { ...a, lane: 4 },
      { ...a, index: 8 },
      { ...a, victim: 0 },
      { ...a, price: 0 },
      { ...a, index: 4 },
    ]) {
      expect(choose(s, 0, action, zero)).toBe(false)
    }
    expect(choose(s, 0, a, zero)).toBe(true)
    expect(choose(s, 0, a, zero)).toBe(false)
    expect(choose(s, 0, { ...a, victim: 0 }, zero)).toBe(false)
    go(s, 'end')
    expect(s.players[1].hp).toBe(12)
  })
  it('a survivor turns an otherwise unaffordable rush into lethal', () => {
    const s = init(),
      p = s.players[0]
    p.row[0] = { ...unit(5), fresh: false }
    p.salt = 0
    p.hand = [2]
    s.players[1].hp = 4
    s.players[1].row[0] = unit(1)
    go(s, 'draw')
    go(s, 'play', { index: 0, lane: 2, victim: 0 })
    expect(p.row[0]).toBeNull()
    expect(p.row[2]).toMatchObject({ atk: 4, hp: 1 })
    go(s, 'end')
    expect(s.score).toEqual([1, 0])
    expect(s.log.slice(-4).map((e) => e.type)).toEqual(['offer', 'play', 'face', 'win'])
  })
  it('resolves a lure privately, removing the victim before the new area effect', () => {
    const s = init(),
      p = s.players[0]
    p.row[1] = { ...unit(0), fresh: false }
    p.hand = [5]
    s.players[1].row[2] = unit(2)
    go(s, 'salt')
    go(s, 'play', { index: 0, lane: 1, victim: 1 })
    expect(p.hand.length).toBe(1)
    expect(p.row[1]?.hp).toBe(6)
    expect(s.players[1].row[2]).toBeNull()
    const before = JSON.stringify(view(s, 1, 'm'))
    p.hand[0] = 100
    p.deck.fill(101)
    p.offer = []
    p.bonus.push(103)
    expect(JSON.stringify(view(s, 1, 'm'))).toBe(before)
  })
  it('applies each shield and hunt once and loses the neighbouring aura on death', () => {
    expect(damage(unit(7), 2, unit(1), 3)).toBe(3)
    const s = init(),
      p = s.players[0],
      q = s.players[1]
    p.row[0] = unit(3)
    p.row[1] = { ...unit(1), fresh: false }
    q.row[0] = unit(5)
    expect(strength(p.row, 1)).toBe(2)
    go(s, 'salt')
    go(s, 'end')
    expect(q.hp).toBe(11)
    expect(q.row[0]?.hp).toBe(2)
    expect(p.row[0]).toBeNull()
  })
  it('ends immediately on breach even when the attacker also dies', () => {
    const s = init(),
      p = s.players[0],
      q = s.players[1]
    p.row[0] = { ...unit(8), hp: 1 }
    p.row[1] = unit(2)
    q.row[0] = unit(2)
    q.hp = 4
    s.score[0] = 1
    go(s, 'salt')
    go(s, 'end')
    expect(s.end?.winner).toBe(0)
    expect(p.row[0]).toBeNull()
    expect(s.log.some((b) => b.type === 'face')).toBe(false)
    expect(choose(s, 1, { kind: 'resign' }, zero)).toBe(false)
  })
  it('has a bounded draw with two empty decks even if both pass forever', () => {
    const s = init()
    for (let f = 1; f <= 3; f++) {
      s.players.forEach((p) => {
        p.hp = 10
        p.deck = []
        p.hand = []
      })
      for (let j = 0; j < maxTurns; j++) {
        expect(choose(s, s.active, { kind: 'draw' }, zero)).toBe(false)
        go(s, 'salt')
        go(s, 'end')
      }
      if (f < 3) for (const i of [0, 1]) expect(choose(s, i, { kind: 'draft', pick: 0 }, zero)).toBe(true)
    }
    expect(s.end?.winner).toBe(-1)
  })
  it('recovers the turn and receipts from disk, then accepts two concurrent private picks', async () => {
    const file = join(tmpdir(), 'fairway-' + randomUUID() + '.sqlite')
    let db = fairway(file)
    try {
      const players = ['north', 'south']
      const { rulesVersion, contentVersion, runtime } = db.registration
      const { matchId: match } = await runtime!.createMatch({
        startCommandId: 'first',
        roomId: 'room',
        rulesVersion,
        contentVersion,
        settings: {},
        participants: players.map((playerId, seatIndex) => ({
          seatIndex,
          playerId,
          participantId: playerId,
          displayName: playerId,
          controller: { kind: 'human', playerId },
        })),
      })
      let v = (await runtime!.viewForPlayer(match, players[0])) as View
      const actor = players[v.active]
      const command = (kind: string) => ({
        actionId: randomUUID(),
        expectedRevision: v.revision,
        payload: { match, action: { kind } },
      })
      const start = command('salt')
      v = (await runtime!.applyAction(match, actor, start)) as View
      db.close()
      db = fairway(file)
      const r = db.registration.runtime!
      expect(await r.applyAction(match, actor, start)).toEqual({ ...v, present: false })
      while (v.phase !== 'draft') {
        v = (await r.applyAction(
          match,
          players[v.active],
          command(v.phase === 'choice' ? 'salt' : 'end'),
        )) as View
      }
      const offers = await Promise.all(
        players.map(async (p) => ((await r.viewForPlayer(match, p)) as View).offer),
      )
      const [a, b] = (await Promise.all(
        players.map((p, i) =>
          r.applyAction(match, p, {
            actionId: randomUUID(),
            expectedRevision: v.revision,
            payload: { match, action: { kind: 'draft', pick: i } },
          }),
        ),
      )) as View[]
      expect(a.offer).toEqual([])
      expect(b.fight).toBe(2)
      expect(b.hand.at(-1)).toBe(offers[1][1])
      expect(((await r.viewForPlayer(match, players[0])) as View).hand.at(-1)).toBe(offers[0][0])
    } finally {
      db.close()
      unlinkSync(file)
    }
  })
  it('freezes two humans, binds seats and matches, and commits an action only once', async () => {
    const db = fairway(':memory:'),
      r = db.registration.runtime!
    try {
      const players = ['north', 'south']
      const req = {
        roomId: 'room',
        startCommandId: 'one',
        settings: {},
        rulesVersion: db.registration.rulesVersion,
        contentVersion: db.registration.contentVersion,
        participants: players.map((playerId, seatIndex) => ({
          playerId,
          seatIndex,
          displayName: playerId,
          participantId: String(seatIndex),
          controller: { kind: 'human' as const, playerId },
        })),
      }
      await expect(
        r.createMatch({ ...req, participants: [req.participants[0], req.participants[0]] }),
      ).rejects.toMatchObject({ code: 'INVALID_ROSTER' })
      const { matchId: m } = await r.createMatch(req)
      expect((await r.createMatch(req)).matchId).toBe(m)
      await expect(r.viewForPlayer(m, 'other')).rejects.toMatchObject({ statusCode: 403 })
      const v = (await r.viewForPlayer(m, players[0])) as View
      const cmd = {
        actionId: randomUUID(),
        expectedRevision: 1,
        payload: { match: m, action: { kind: 'draw' } },
      }
      await expect(r.applyAction(m, players[1 - v.active], cmd)).rejects.toMatchObject({ statusCode: 409 })
      const actor = players[v.active],
        once = await r.applyAction(m, actor, cmd)
      expect(await r.applyAction(m, actor, cmd)).toEqual(once)
      await expect(r.applyAction(m, actor, { ...cmd, actionId: randomUUID() })).rejects.toMatchObject({
        statusCode: 409,
      })
      const next = await r.createMatch({ ...req, startCommandId: 'two' })
      await expect(r.applyAction(next.matchId, actor, cmd)).rejects.toMatchObject({ statusCode: 409 })
    } finally {
      db.close()
    }
  })
})
