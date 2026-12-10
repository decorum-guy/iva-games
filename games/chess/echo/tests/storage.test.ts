import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { resign, start } from '@chess-2/echo/core'
import { emptyRating, persist, restore } from '../src/ui/storage'
import type { Match, Mode } from '../src/ui/storage'

const match = (mode: Mode): Match => ({
  id: crypto.randomUUID(),
  mode,
  level: 4,
  human: 'white',
  revision: 0,
  state: start(),
})
it('settles a rated result exactly once and keeps practice outside the rating', async () => {
  const m = match('rated')
  expect(await persist(m, null)).toEqual(emptyRating)
  const finished = { ...m, revision: 1, state: resign(m.state, 'black') }
  const writes = await Promise.allSettled([persist(finished, 0), persist(finished, 0)])
  expect(writes.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  const first = (await restore()).rating
  expect(first.w).toBe(1)
  expect(first.value).toBeGreaterThan(1000)
  const p = match('practice')
  await persist(p, null)
  expect(await persist({ ...p, revision: 1, state: resign(p.state, 'black') }, 0)).toEqual(first)
  const reload = await restore()
  expect(reload.match?.id).toBe(p.id)
  expect(reload.rating).toEqual(first)
})
