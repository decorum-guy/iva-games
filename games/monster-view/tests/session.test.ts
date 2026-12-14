import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, advance, revision, view, type Intent } from '../src/core/play'
import { practice, original, shortcut } from '../src/core/postcard'
import { Room } from '../src/remote'
import { loadPractice, Practice, type Connection } from '../src/session'

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)
let storage: string | null = null
beforeEach(() => {
  storage = null
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'setInterval', 'clearInterval', 'clearTimeout'] })
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden:false }))
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval }))
  vi.stubGlobal('localStorage', {
    setItem: (_: string, value: string) => { storage = value }, getItem: () => storage,
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
const visibility = (hidden: boolean) => {
  Object.assign(document, { hidden })
  document.dispatchEvent(new Event('visibilitychange'))
}

const step = (length: number, lock = false): Intent => ({ kind:'route', value:shortcut.slice(0, length), lock })

it('preserves active time and a single payment through practice pause, hidden page and reload', async () => {
  const match = practice(['A','B'], 0, original)
  match.people[1].bot = 'normal'
  // Use the ordinary six-hotel layout for storage, and the known guide and path.
  const full = new Practice({ ...match, city:{ ...match.city, hotels: Array.from({length:6}, (_, i) =>
    ({id:i, owner:i%2, tile:i, floors:1})), guides:Array.from({length:24}, (_, i) => i%2) } })
  let stop = full.start()
  expect(full.send(step(3,true))).toBe(true)
  expect(full.send(step(3,true))).toBe(false)
  await tick(3140)
  full.pause(true)
  await tick(59_000)
  expect(full.now()).toBe(3140)
  full.pause(false)
  await tick(200)
  visibility(true)
  await tick(95_000)
  stop()
  const file = loadPractice()!
  expect(file.elapsed).toBe(3340)
  expect(file.match.city.cash).toEqual([0,0])
  expect(file.match.trips).toHaveLength(1)
  const resumed = new Practice(file.match, file.elapsed)
  stop = resumed.start()
  visibility(false)
  await tick(4400)
  expect(resumed.read().view!.city.turn).toBe(1)
  expect(resumed.read().view!.history).toHaveLength(1)
  expect(resumed.read().view!.city.cash).toEqual(resumed.read().view!.history[0].net)
  stop()
  storage = '{'
  expect(loadPractice()).toBeNull()
})

type Body = { actionId:string; expectedRevision:number; payload:{ move: Intent } }
function rooms(hidden = false) {
  const m = practice(['A','B'],0,hidden ? undefined : original)
  const sent: Body[] = [], receipts = new Set<string>()
  const control = { loseReply:false, forbidden:false, stopped:false, delay:0, outbound:0, readDelay:0, reads:0 }
  const link: Connection = {
    path:'/rooms/bay', match:'ticket', exit(){}, vote:async()=>{},
    async request<T>(path:string, body?:unknown) {
      if (control.forbidden) throw { status:403 }
      if (control.stopped) throw { status:409,code:'MATCH_NOT_STARTED' }
      if (body) {
        sent.push(body as Body)
        if (control.outbound) await new Promise((resolve) => setTimeout(resolve,control.outbound))
      }
      const now = performance.now()
      advance(m, now)
      if (path.endsWith('/actions')) {
        const a = body as Body
        if (!receipts.has(a.actionId)) {
          if (a.expectedRevision !== revision(m, 0)) throw { status:409, code:'REVISION_CONFLICT' }
          if (!act(m, 0, a.payload.move, now)) throw { status:400 }
          receipts.add(a.actionId)
          if (control.loseReply) { control.loseReply = false; throw { code:'NETWORK' } }
        }
      } else control.reads++
      const result = structuredClone({ view:{ ...view(m, 0, now), match:'ticket' } })
      if (control.readDelay && !body) await new Promise((resolve) => setTimeout(resolve,control.readDelay))
      if (control.delay && body) await new Promise((resolve) => setTimeout(resolve,control.delay))
      return result as T
    },
  }
  const client = new Room(link)
  const stop = client.start()
  return { client, stop, sent, control, m }
}

it('coalesces rapid keypresses during a delayed draft, rejects duplicate Enter and settles once', async () => {
  const { client, stop, sent, control, m } = rooms()
  control.delay = 190
  await tick(2)
  client.send(step(1))
  await tick(60)
  for (const n of [2,1,2,3]) expect(client.send(step(n))).toBe(true)
  expect(client.read().view!.path).toEqual(shortcut)
  expect(client.send(step(3,true))).toBe(true)
  expect(client.send(step(3,true))).toBe(false)
  await tick(510)
  expect(sent.map((a) => a.payload.move)).toEqual([step(1),step(3,true)])
  expect(m.trips).toHaveLength(1)
  expect(client.read().view!.city.cash).toEqual([0,0])
  await tick(8000)
  expect(client.read().view!.city.cash).toEqual([4,3])
  stop()
})

it.each([0,450])('resolves an uncertain lock exactly once with poll delay %d ms and keeps no online save', async (delay) => {
  const { client, stop, sent, control, m } = rooms()
  control.loseReply = true
  await tick(2)
  control.readDelay = delay
  client.send(step(3,true))
  await tick(30)
  expect(client.read().signal).toBe('offline')
  expect(client.send(step(3,true))).toBe(false)
  await tick(1200)
  // A fast poll can already prove the route is locked. Only retry
  // if progress is still unknown, preserving the original identifier.
  expect(sent).toHaveLength(delay ? 2 : 1)
  if (delay) expect(sent[1]).toEqual(sent[0])
  expect(m.trips).toHaveLength(1)
  expect(client.read().view!.phase).toBe('show')
  expect(client.read().signal).toBeNull()
  expect(storage).toBeNull()
  stop()
})

it('retains the guide sketch across an intervening reveal and never auto-confirms it', async () => {
  const { client, stop, m } = rooms(true)
  await tick(2)
  client.send(step(2))
  act(m,1,{kind:'bid',value:original,lock:true},3)
  expect(client.read().view!.path).toEqual(shortcut.slice(0,2))
  await tick(810)
  expect(m.draft).toEqual(shortcut.slice(0,2))
  expect(m.phase).toBe('route')
  expect(client.read().view!.offers[0]).toMatchObject(original)
  stop()
})

it('stops room reads when hidden, catches up on return and forgets a revoked seat', async () => {
  const { client, stop, control } = rooms()
  await tick(10)
  const n = control.reads
  visibility(true)
  await tick(26000)
  expect(control.reads).toBe(n)
  expect(client.send(step(3,true))).toBe(false)
  visibility(false)
  await tick(20)
  expect(client.read().view!.stage).toBeGreaterThan(2)
  control.forbidden = true
  await tick(2200)
  expect(client.read().signal).toBe('closed')
  expect(client.read().view).toBeNull()
  stop()
})

it('treats a final poll after room closure as a closed round instead of retrying a network error', async () => {
  const { client, stop, control } = rooms()
  await tick(40)
  expect(client.read().view).not.toBeNull()
  control.stopped = true
  await tick(960)
  expect(client.read()).toEqual({ view:null, signal:'closed', sending:false })
  expect(client.send(step(1))).toBe(false)
  control.stopped = false
  client.retry()
  await tick(7000)
  expect(control.reads).toBe(1)
  stop()
})

it.each([false,true])('preserves the latest gesture if the reveal GET overtakes the draft POST, explicit lock %s', async (lock) => {
  const { client, stop, m, control, sent } = rooms(true)
  await tick(2)
  control.outbound = 1120
  client.send(step(1))
  await tick(60)
  expect(sent).toHaveLength(1)
  client.send(step(3))
  act(m,1,{kind:'bid',value:original,lock:true},63)
  await tick(910)
  // The private request has not reached the server. A poll has already
  // received the reveal. The player can still refine or confirm this path.
  expect(client.read().view!.phase).toBe('route')
  expect(client.read().view!.path).toEqual(shortcut)
  expect(m.draft).toEqual([])
  if (lock) expect(client.send(step(3,true))).toBe(true)
  control.outbound = 0
  await tick(900)
  expect(sent.map((a) => a.payload.move)).toEqual([step(1), step(3,lock)])
  expect(m.phase).toBe(lock ? 'show' : 'route')
  expect(m.draft).toEqual(shortcut)
  expect(m.trips).toHaveLength(lock ? 1 : 0)
  expect(client.read().signal).toBeNull()
  stop()
})

it('keeps the approved result during the portal rematch countdown without sending to the new round', async () => {
  const { client, stop, m, control } = rooms()
  m.phase = 'end'
  m.city.turn = 24
  m.proposal = 'same'
  m.approved[0] = true
  await tick(2)
  const scorecard = client.read().view
  expect(scorecard?.phase).toBe('end')
  control.stopped = true
  await tick(1800)
  expect(client.read()).toEqual({ view:scorecard, signal:null, sending:false })
  expect(client.send({kind:'again',value:'same'})).toBe(false)
  control.stopped = false
  client.retry()
  await tick(7000)
  expect(control.reads).toBe(1)
  stop()
})

it('publishes the three steps within one observer poll and bounds edits while a key repeats', async () => {
  const { client, stop, m, sent } = rooms()
  await tick(2)
  for (const n of [1,2,3]) {
    expect(client.send(step(n))).toBe(true)
    await tick(160)
    expect(m.draft).toEqual(shortcut.slice(0,n))
  }
  expect(sent).toHaveLength(3)
  for (let n=0;n<560;n++) {
    client.send(step(n%4))
    await tick(20)
  }
  expect(sent.length).toBeGreaterThan(10)
  expect(sent.length).toBeLessThanOrEqual(5 + Math.floor(performance.now()/750))
  expect(client.send(step(3,true))).toBe(true)
  await tick(10)
  expect(m.trips).toHaveLength(1)
  expect(m.trips[0].path).toEqual(shortcut)
  stop()
})

it.each([false,true])('accepts arrow keys between a reveal conflict and fresh state, preceding poll was old %s', async (early) => {
  const {client,stop,m,control,sent} = rooms(true)
  await tick(2)
  // Start a read in the offering stage. The response may already be on
  // its way when a seller locks and the guide's POST reaches the server.
  control.readDelay = early ? 880 : 0
  control.outbound = 80
  if (early) { client.retry(); await tick(4) }
  expect(client.send(step(1))).toBe(true)
  await tick(64)
  expect(sent).toHaveLength(1)
  if (!early) control.readDelay = 880
  expect(act(m,1,{kind:'bid',value:original,lock:true},performance.now())).toBe(true)
  await tick(150)
  expect(client.read().view!.phase).toBe('bid')
  expect(client.send(step(2))).toBe(true)
  expect(client.send(step(3))).toBe(true)
  expect(client.read().view!.path).toEqual(shortcut)
  expect(m.draft).toEqual([])
  control.outbound = control.readDelay = 0
  await tick(1720)
  expect(client.read().view!.phase).toBe('route')
  expect(sent.map((a) => a.payload.move)).toEqual([step(1),step(3)])
  expect(m.draft).toEqual(shortcut)
  expect(m.trips).toHaveLength(0)
  stop()
})

it('gets the reveal on the first private stroke if the seller has just locked', async () => {
  const {client,stop,m,sent} = rooms(true)
  await tick(2)
  act(m,1,{kind:'bid',value:original,lock:true},performance.now())
  const revisionAfterReveal = revision(m,0)
  for(const n of [1,2,3])client.send(step(n))
  await tick(160)
  expect(m.draft).toEqual(shortcut)
  expect(sent.map((a) => a.expectedRevision)).toEqual([revisionAfterReveal])
  stop()
})
