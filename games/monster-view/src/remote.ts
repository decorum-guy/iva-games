import type { Intent, View } from './core/play'
import { guide } from './core/city'
import { Feed, type Connection, type Session, type Signal } from './session'

type Reply = { view: View & { match: string } }
type Selection = { turn: number; stage: number; intent: Intent }
type Envelope = {
  actionId: string
  expectedRevision: number
  payload: { match: string; move: Intent }
}
type Delivery = Selection & { body: Envelope }

const pending = (v: View, s: Selection) =>
  s.turn === v.city.turn && (s.stage === v.stage || (
    s.intent.kind === 'route' && !s.intent.lock && v.phase === 'route' && s.stage + 1 === v.stage &&
    v.me === guide(v.city)
  ))

const lock = (move: Intent) => !('lock' in move) || move.lock

function project(v: View, move: Intent) {
  const me = v.me
  switch (move.kind) {
    case 'bid': return { ...v, offer: move.value }
    case 'route': return { ...v, path: move.value }
    case 'night': return { ...v, order: move.value }
    case 'ping': return { ...v, pings: v.pings.map((t, i) => i === me ? move.tile : t) }
    case 'again': return v
  }
}

/** UI edits are complete choices, never increments. At most one request
 * can be writing a revision. One newer choice may replace a waiting draft.
 * A reconnect retries the same envelope and cannot cross a turn boundary. */
export class Room extends Feed implements Session {
  private truth: Reply['view'] | null = null
  private ref = 0
  private refTime = 0
  private queued?: Selection
  private flight?: Delivery
  private alive = false
  private generation = 0
  private fetching = false
  private sending = false
  private syncing = false
  private checkedStage = -1
  private pollTimer = 0
  private sendTimer = 0
  private lastEdit = -Infinity
  private firstQueued = 0
  private credit = 5
  private backoff = 0

  constructor(private connection: Connection) { super() }
  now = () => this.refTime + Math.max(0, performance.now() - this.ref)

  private refresh(signal: Signal = null) {
    let v: View | null = this.truth
    const next = this.queued ?? this.flight
    if (v && next && pending(v, next)) v = project(v, next.intent)
    this.publish({ view: v, signal, sending: !!next && lock(next.intent) })
  }

  private accept({ view: incoming }: Reply, afterConflict = false) {
    if (incoming.match !== this.connection.match) {
      this.close(true)
      return
    }
    const prev = this.truth
    if (!prev || incoming.revision > prev.revision ||
        incoming.revision === prev.revision && incoming.now >= prev.now) {
      // A late sample cannot run a footfall backwards on screen.
      const estimate = prev?.stage === incoming.stage ? this.now() : incoming.now
      this.ref = performance.now()
      this.refTime = Math.max(estimate, incoming.now)
      this.truth = incoming
      if (this.queued && !pending(incoming, this.queued)) this.queued = undefined
      const flight = this.flight
      if (flight && flight.stage !== incoming.stage) {
        // A poll can overtake a private draft POST as the last booth opens.
        // Discard the old envelope. Only an unlocked guide sketch can cross
        // this boundary. A later gesture, especially an explicit lock made
        // on the revealed map, must survive the old POST's eventual 409.
        if (pending(incoming,flight) && !this.queued && flight.intent.kind === 'route' &&
            flight.intent.value.join() !== incoming.path.join()) {
          this.queued = { turn:flight.turn, stage:incoming.stage, intent:flight.intent }
        }
        this.flight = undefined
      }
    }
    if (this.syncing && !this.sending && (afterConflict || this.queued?.stage !== this.truth?.stage)) {
      // A GET already in flight before the 409 might still contain the
      // private map. Only a fresh read can resolve a same-stage conflict.
      this.syncing = false
      if (this.queued?.stage === this.truth?.stage) {
        this.queued = undefined
        this.refresh('stale')
        return
      }
    }
    this.backoff = 0
    this.refresh(this.screen.signal === 'stale' && this.truth?.stage === prev?.stage ? 'stale' : null)
  }

  private close(roundChanged = false) {
    // When the last vote arrives the portal enters its countdown before
    // every tab has polled the room. Keep the approved scorecard until the
    // portal swaps it for that countdown. Never send to the new round.
    const retain = roundChanged && this.truth?.phase === 'end' && this.truth.approved[this.truth.me]
    if (!retain) this.truth = null
    this.queued = this.flight = undefined
    this.refresh(retain ? null : 'closed')
    window.clearTimeout(this.sendTimer)
    window.clearTimeout(this.pollTimer)
    this.alive = false
  }

  private failed(error: unknown, writing: boolean) {
    const { status, code } = (error || {}) as { status?: number; code?: string }
    if (code === 'LIVE_SCOPE_MISMATCH' || (code === 'MATCH_NOT_STARTED' && this.truth)) {
      this.close(true)
    } else if (status === 403 || status === 401 || status === 404 || code === 'ROOM_CLOSED') {
      this.close()
    } else if (writing && status && status < 500 && status !== 429) {
      // When the last booth locks while the guide draws, a private bid
      // sketch can become a visible draft, but never a confirmed route.
      const s = this.queued ?? this.flight
      const keep = s && s.intent.kind === 'route' && !s.intent.lock && code === 'REVISION_CONFLICT' &&
        this.truth?.phase === 'bid' && this.truth.stage === s.stage
      this.syncing = !!keep
      this.queued = keep ? s : undefined
      this.flight = undefined
      this.refresh(keep ? null : 'stale')
      this.pollSoon(0)
    } else {
      this.backoff = status === 429 ? 5000 : Math.min(4000, this.backoff * 1.6 + 550)
      this.refresh(status === 429 ? 'limited' : 'offline')
    }
  }

  private visible() { return this.alive && !document.hidden }

  private pollSoon(delay: number) {
    window.clearTimeout(this.pollTimer)
    if (this.visible()) this.pollTimer = window.setTimeout(this.poll, delay)
  }
  private poll = async () => {
    if (!this.visible() || this.fetching) return
    const token = this.generation
    this.fetching = true
    const afterConflict = this.syncing
    try {
      const reply = await this.connection.request<Reply>(this.connection.path + '/match')
      if (token === this.generation && this.alive) this.accept(reply, afterConflict)
    } catch (e) {
      if (token === this.generation && this.alive) this.failed(e, false)
    } finally {
      if (this.generation === token && this.alive) {
        this.fetching = false
        const v = this.truth
        let wait = 850
        if (v?.phase === 'end') wait = 1500
        else if (v) {
          // Follow an open route (or the imminent reveal) more closely.
          // During the fixed film there is nothing new to draw from a poll.
          const watching = v.phase === 'route' || (v.phase === 'bid' && (v.me === guide(v.city) || v.ready[v.me]))
          const cadence = v.phase === 'show' ? 1900 : watching ? 550 : 850
          wait = Math.max(80, Math.min(cadence, v.until - this.now() + 10))
        }
        this.pollSoon(Math.max(this.syncing ? 0 : wait, this.backoff))
        this.schedule()
      }
    }
  }

  private schedule() {
    window.clearTimeout(this.sendTimer)
    if (this.syncing || (!this.flight && !this.queued) || !this.visible() || this.sending || !this.truth) return
    // A turn is usually three quick edits and one confirmation. Let short
    // bursts through, then replenish at 80 sends/minute. Replacing the next
    // sketch may not postpone its send indefinitely while an arrow is held.
    const urgent = this.flight || (this.queued && lock(this.queued.intent))
    const now = performance.now()
    const refill = this.lastEdit + (1 - this.credit) * 750 - now
    const due = this.truth.until - this.now() - 230
    const delay = urgent ? 0 : Math.max(0, this.firstQueued + 48 - now, this.lastEdit + 150 - now, Math.min(due,refill))
    this.sendTimer = window.setTimeout(this.flush, Math.max(delay, this.backoff))
  }
  private flush = async () => {
    const v = this.truth
    if (this.sending || !this.visible() || !v) return
    if (!this.flight && this.queued) {
      const s = this.queued
      this.queued = undefined
      if (!pending(v, s)) { this.refresh('stale'); return }
      this.flight = {
        ...s, stage:v.stage,
        body: {
          actionId: crypto.randomUUID(), expectedRevision: v.revision,
          payload: { match: this.connection.match, move: s.intent },
        },
      }
    }
    const item = this.flight
    if (!item) return
    const stamp = performance.now()
    this.credit = Math.max(0, Math.min(5, this.credit + (stamp - this.lastEdit)/750) - 1)
    this.lastEdit = stamp
    const token = this.generation
    this.sending = true
    try {
      const reply = await this.connection.request<Reply>(this.connection.path + '/actions', item.body)
      if (token !== this.generation || !this.alive) return
      if (this.flight === item) this.flight = undefined
      this.accept(reply)
      if (!this.fetching) this.pollSoon(360)
    } catch (e) {
      if (token === this.generation && this.alive && this.flight === item) this.failed(e, true)
    } finally {
      if (token === this.generation) {
        this.sending = false
        this.schedule()
      }
    }
  }
  send = (intent: Intent) => {
    const v = this.truth
    if (!v || this.screen.sending || !this.visible() || (v.phase !== 'end' && this.now() > v.until)) return false
    const sketch = v.phase === 'bid' && intent.kind === 'route' && !intent.lock
    // Keep responding to the guide's keys while the next poll resolves
    // a crossed POST. A lock may never ride along with this retry.
    if (this.syncing && !sketch) return false
    if (sketch && this.checkedStage !== v.stage) {
      this.checkedStage = v.stage
      // One early read per offering phase can catch an imminent reveal
      // during the existing draft debounce, without delaying any input.
      if (!this.fetching && !this.backoff) this.pollSoon(0)
    }
    if (!this.queued) this.firstQueued = performance.now()
    this.queued = { turn: v.city.turn, stage: v.stage, intent }
    this.refresh(this.screen.signal === 'stale' ? null : this.screen.signal)
    this.schedule()
    return true
  }
  pause = () => { /* Online clocks and presence belong to the server. */ }
  retry = () => {
    this.backoff = 0
    if (!this.alive) return
    this.refresh()
    this.pollSoon(0)
    this.schedule()
  }
  start = () => {
    this.alive = true
    document.addEventListener('visibilitychange', this.retry)
    window.addEventListener('pageshow', this.retry)
    window.addEventListener('online', this.retry)
    this.retry()
    return () => {
      this.alive = false
      this.generation++
      this.fetching = this.sending = false
      window.clearTimeout(this.sendTimer)
      window.clearTimeout(this.pollTimer)
      document.removeEventListener('visibilitychange', this.retry)
      window.removeEventListener('pageshow', this.retry)
      window.removeEventListener('online', this.retry)
    }
  }
}
