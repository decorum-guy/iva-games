import { expect, it } from 'vitest'
import { applyMove, createGame, square } from '../../src/core'
import { adoptSnapshot } from '../../src/online/adoption'
import type { OnlineSession, OnlineSnapshot } from '../../src/online/protocol'
const seat: OnlineSession = { roomId: 'room-a', token: 'a'.repeat(43), side: 'white' }
function snapshot(revision: number): OnlineSnapshot {
  return {
    roomId: seat.roomId,
    side: 'white',
    revision,
    state: createGame(),
    players: { white: { name: 'One' }, black: { name: 'Two' } },
    status: 'playing',
  }
}
it('a delayed GET cannot roll back an already acknowledged command', async () => {
  const before = snapshot(1),
    after = {
      ...snapshot(2),
      state: applyMove(before.state, { from: square('e2'), to: square('e4') }),
    }
  let current: OnlineSnapshot | null = before
  let release!: (value: OnlineSnapshot) => void
  const get = new Promise<OnlineSnapshot>((resolve) => {
    release = resolve
  }).then((next) => {
    current = adoptSnapshot(current, next, seat, seat)
  })
  current = adoptSnapshot(current, after, seat, seat)
  release(before)
  await get
  expect(current).toBe(after)
  expect(current?.state.ply).toBe(1)
})
it('ignores responses from a left room or a replaced seat, including late command retries', () => {
  const old = snapshot(9),
    current = { ...snapshot(1), roomId: 'room-b' },
    active = { ...seat, roomId: 'room-b' }
  expect(adoptSnapshot(current, old, seat, active)).toBe(current)
  expect(adoptSnapshot(current, old, seat, null)).toBe(current)
  expect(adoptSnapshot(old, snapshot(10), seat, { ...seat, token: 'b'.repeat(43) })).toBe(old)
})
it('adopts newer matching snapshots and rejects invalid revisions', () => {
  const current = snapshot(2),
    next = snapshot(3)
  expect(adoptSnapshot(current, next, seat, seat)).toBe(next)
  expect(adoptSnapshot(current, { ...next, revision: NaN }, seat, seat)).toBe(current)
})

it('classifies a lost response as retryable while a stale revision is definitive', async () => {
  const { vi } = await import('vitest'),
    { request } = await import('../../src/online/client')
  try {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')))
    await expect(request('/room', seat.token, {})).rejects.toThrow('connection')
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: 'staleRevision' }), { status: 409 }),
        ),
    )
    await expect(request('/room', seat.token, {})).rejects.toThrow('stale')
  } finally {
    vi.unstubAllGlobals()
  }
})
