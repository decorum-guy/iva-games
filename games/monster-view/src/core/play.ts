import { branches, includes, onBoard } from './board'
import {
  allowed, build, day, forecast, guide, leaders, openCity, random, seats, settle, start, walks,
  type Booth, type Change, type City, type Offer, type Order,
} from './city'
import { asOffers, renovate, sell, steer, type Difficulty } from './bots'

export const windows = { bid: 34_000, route: 42_000, show: 7_600, night: 48_000, end: 0 }
export const awayAfter = 14_000
export type Phase = keyof typeof windows
export type Member = { name: string; bot?: Difficulty }
export type Proposal = 'same' | 'new'
export type Intent =
  | { kind: 'bid'; value: Booth | null; lock: boolean }
  | { kind: 'route'; value: number[]; lock: boolean }
  | { kind: 'ping'; tile: number }
  | { kind: 'night'; value: Order | null; lock: boolean }
  | { kind: 'again'; value: Proposal }
export type Trip = {
  city: City
  path: number[]
  offers: Offer[]
  covered: number[]
  timedOut: number[]
}
export type Summary = {
  turn: number; guide: number; net: number[]; path: number[]
  folded: { owner: number; tile: number }[]
  deals: Offer[]
}
export type Night = { day: number; changes: Change[] }

type Common = {
  people: Member[]
  startTime: number
  phase: Phase
  since: number
  until: number
  stage: number
  city: City
  ready: boolean[]
  pings: (number | null)[]
  proposal: Proposal | null
  approved: boolean[]
  nights: Night[]
}
export type Match = Common & {
  seed: number
  map: number
  edits: number[]
  lastSeen: number[]
  booths: (Booth | null)[]
  orders: (Order | null)[]
  draft: number[]
  trips: Trip[]
  covered: number[]
  timedOut: number[]
  // A bot uses a public prefix. The rest of its planned turn is never projected.
  plan: number[] | null
  nextStep: number
}
export type View = Common & {
  now: number
  revision: number
  me: number
  offer: Booth | null
  order: Order | null
  offers: Offer[]
  path: number[]
  substitutes: boolean[]
  last: Trip | null
  history: Summary[]
  film: Trip[]
}

export function createMatch(people: Member[], seed: number, now: number, map = seed, priorLead?: number): Match {
  const city = start(people.length, map)
  // A return ticket keeps plots and festivals. Pass the leash for the rematch.
  if (priorLead !== undefined) {
    const shift = (priorLead + 1 - guide(city) + people.length) % people.length
    city.guides = city.guides.map((i) => (i + shift) % people.length)
  }
  return {
    people, seed, map, city, stage: 1, startTime: now, phase: 'bid', since: now, until: now + windows.bid,
    lastSeen: people.map(() => now), ready: people.map(() => false), edits: people.map(() => 0),
    pings: people.map(() => null), booths: people.map(() => null), orders: people.map(() => null),
    proposal: null, approved: people.map(() => false), draft: [], trips: [], nights: [], timedOut: [],
    plan: null, nextStep: 0, covered: [],
  }
}

export function summary(trip: Trip): Summary {
  const { city, path, offers } = trip
  const { net, items } = forecast(city, path, offers)
  return {
    turn: city.turn, guide: guide(city), net, path,
    folded: items.filter((a) => a.reason === 'fold').map(({ owner, tile }) => ({ owner, tile })),
    deals: offers.filter((b) => path.includes(b.tile)),
  }
}
export function decisive(trips: Trip[]) {
  // Prefer the last change that put the eventual winner in front.
  // Otherwise show their biggest relative gain, including a tie at the finish.
  const final = trips.at(-1)
  if (!final) return 0
  const winners = leaders(settle(final.city, final.path, final.offers).next.cash)
  let index = 0, high = -Infinity
  trips.forEach((trip, i) => {
    const { net, next } = settle(trip.city, trip.path, trip.offers)
    const after = leaders(next.cash)
    if (i > 0 && after.join() === winners.join() && leaders(trip.city.cash).join() !== winners.join()) {
      index = i
      high = Infinity
    }
    const gain = Math.max(...winners.map((w) => net[w])) - Math.max(0, ...net.filter((_, j) => !winners.includes(j)))
    if (gain >= high) { high = gain; index = i }
  })
  return index
}

export const active = (m: Common, i: number) =>
  m.phase === 'night' || (m.phase === 'bid' && i !== guide(m.city)) ||
  (m.phase === 'route' && i === guide(m.city))
const away = (m: Match, i: number, now: number) => !m.people[i].bot && now - m.lastSeen[i] >= awayAfter
export const revision = (m: Match, i: number) => m.stage * 100_000 + m.edits[i]

// Explicit allowlist. Neither the seed nor other players' in-progress data
// (including how often they edit it) can be inferred from this revision.
export function view(m: Match, me: number, now: number): View {
  const visible = m.phase === 'route' || m.phase === 'show'
  const last = m.trips.at(-1) ?? null
  return {
    now, me, revision: revision(m, me), stage: m.stage, people: m.people, startTime: m.startTime,
    phase: m.phase, since: m.since, until: m.until, city: openCity(m.city),
    pings: m.pings, ready: m.ready, proposal: m.proposal, approved: m.approved, nights: m.nights,
    offer: m.booths[me], order: m.orders[me], offers: visible ? asOffers(m.booths) : [],
    path: visible || (m.phase === 'bid' && guide(m.city) === me) ? m.draft : [],
    substitutes: m.people.map((_, i) => away(m, i, now)),
    last,
    history: m.trips.slice(0, m.phase === 'show' ? -1 : undefined).map(summary),
    film: m.phase === 'end' ? m.trips : [],
  }
}

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const shape = (a: Record<string, unknown>, keys: string[]) =>
  Object.keys(a).length === keys.length && keys.every((k) => Object.hasOwn(a, k))
const id = (v: unknown) => Number.isInteger(v) && Number(v) >= 0 && Number(v) < 12

export function legal(m: Match, i: number, action: unknown): action is Intent {
  if (!object(action) || !m.people[i] || m.people[i].bot) return false
  if (action.kind === 'again') {
    return m.phase === 'end' && shape(action, ['kind', 'value']) && !m.approved[i] &&
      (action.value === 'same' || action.value === 'new') && (!m.proposal || action.value === m.proposal)
  }
  const driver = i === guide(m.city)
  if (action.kind === 'ping') {
    return m.phase === 'route' && !driver && m.pings[i] === null && shape(action, ['kind', 'tile']) &&
      onBoard(action.tile) && includes(branches(m.city.trail, []).targets, action.tile)
  }
  if (m.ready[i] || !shape(action, ['kind', 'lock', 'value']) || typeof action.lock !== 'boolean') return false
  const v = action.value
  switch (action.kind) {
    case 'bid':
      return m.phase === 'bid' && !driver && (v === null ||
        (object(v) && shape(v, ['tile', 'tip']) && onBoard(v.tile) && [1, 2, 3, 4].includes(v.tip as number)
          && includes(branches(m.city.trail, []).targets, v.tile)))
    case 'route':
      return driver && (m.phase === 'route' || (m.phase === 'bid' && !action.lock)) &&
        Array.isArray(v) && v.length <= 3 && (!action.lock || v.length === 3) &&
        v.every(onBoard) && branches(m.city.trail, v).count > 0
    case 'night':
      if (m.phase !== 'night') return false
      if (v === null) return true
      if (!object(v) || !id(v.hotel)) return false
      if (v.kind === 'floor') return shape(v, ['kind', 'hotel']) && allowed(m.city, i, v as Order)
      return v.kind === 'move' && onBoard(v.to) &&
        Object.keys(v).every((k) => ['kind', 'hotel', 'to', 'spare', 'fallback'].includes(k)) &&
        (!('spare' in v) || onBoard(v.spare)) && (!('fallback' in v) || id(v.fallback)) &&
        allowed(m.city, i, v as Order)
    default: return false
  }
}

function enter(m: Match, phase: Phase, now: number) {
  m.stage++
  m.edits = m.people.map(() => 0)
  m.ready = m.people.map(() => false)
  m.phase = phase
  m.since = now
  m.until = now + windows[phase]
  if (phase === 'bid' || phase === 'night' || phase === 'end') {
    m.pings = m.people.map(() => null)
    m.booths = m.people.map(() => null)
    m.orders = m.people.map(() => null)
    m.draft = []
    m.plan = null
    m.nextStep = 0
    m.covered = []
    m.timedOut = []
  }
}

function finishPhase(m: Match, now: number) {
  for (const i of seats(m.people.length)) {
    if (active(m, i) && !m.ready[i]) m.timedOut.push(i)
  }
  switch (m.phase) {
    case 'bid':
      enter(m, 'route', now)
      break
    case 'route':
      m.draft = branches(m.city.trail, m.draft).preview.slice()
      m.trips.push({
        city: openCity(m.city), path: m.draft, offers: asOffers(m.booths),
        timedOut: m.timedOut, covered: m.covered,
      })
      enter(m, 'show', now)
      break
    case 'show':
      m.city = settle(m.city, m.draft, asOffers(m.booths)).next
      enter(m, m.city.turn === walks ? 'end' : m.city.turn % 4 === 0 ? 'night' : 'bid', now)
      break
    case 'night': {
      const construction = build(m.city, m.orders)
      m.city = construction.next
      m.nights.push({ day: day(m.city), changes: construction.changes })
      enter(m, 'bid', now)
      break
    }
  }
}

function lock(m: Match, i: number, now: number) {
  m.ready[i] = true
  if (m.ready.every((v, j) => v || !active(m, j))) finishPhase(m, now)
}

// The caller advances authoritative time first and verifies the match,
// actor, action id and that player's revision in the same transaction.
export function act(m: Match, i: number, command: unknown, now: number) {
  if (!legal(m, i, command)) return false
  m.edits[i]++
  m.lastSeen[i] = now
  switch (command.kind) {
    case 'again':
      m.proposal = command.value
      m.approved[i] = true
      return true
    case 'ping':
      m.pings[i] = command.tile
      return true
    case 'bid':
      m.booths[i] = command.value
      break
    case 'route':
      m.draft = command.value
      m.plan = null
      m.nextStep = 0
      break
    case 'night':
      m.orders[i] = command.value
      break
  }
  if (command.lock) lock(m, i, now)
  return true
}

function botClock(m: Match, i: number) {
  const start = m.people[i].bot ? m.since : Math.max(m.since, m.lastSeen[i] + awayAfter)
  if (m.phase === 'route' && m.nextStep) return Math.max(start, m.nextStep)
  const jitter = random(m.seed ^ Math.imul(m.stage, 97213) ^ Math.imul(i, 3253))()
  return start + Math.round(850 + jitter * 1050 + (m.phase === 'night' ? 850 : 0))
}

function automatic(m: Match, i: number, now: number) {
  const person = m.people[i]
  const difficulty = person.bot ?? 'normal'
  const roll = random(m.seed ^ Math.imul(m.stage, 19_997) ^ Math.imul(i, 2_371))
  const city = openCity(m.city)
  if (!person.bot && !m.covered.includes(i)) m.covered.push(i)
  m.edits[i]++
  if (m.phase === 'bid') {
    if (!m.booths[i] && m.edits[i] === 1) m.booths[i] = sell(city, i, difficulty, roll)
  } else if (m.phase === 'night') {
    if (!m.orders[i] && m.edits[i] === 1) m.orders[i] = renovate(city, i, difficulty, roll)
  } else if (m.phase === 'route') {
    if (!m.plan) m.plan = steer(city, asOffers(m.booths), difficulty, roll, m.draft)
    if (m.draft.length < 3) {
      m.draft = m.plan.slice(0, m.draft.length + 1)
      m.nextStep = now + (m.draft.length === 3 ? 1250 : 810)
      return
    }
  }
  lock(m, i, now)
}

// Drive the same logical clock during live play, a sleeping tab and restart.
// Deadlines advance from the PREVIOUS event, never from a delayed poll.
export function advance(m: Match, now: number) {
  let changed = false
  while (m.phase !== 'end') {
    let time = m.until, bot = -1
    for (let i = 0; i < m.people.length; i++) {
      if (m.ready[i] || !active(m, i)) continue
      const due = botClock(m, i)
      if (due < time) { time = due; bot = i }
    }
    if (time > now) break
    if (bot < 0) finishPhase(m, time)
    else automatic(m, bot, time)
    changed = true
  }
  return changed
}
