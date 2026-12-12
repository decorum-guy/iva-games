import { series, type Id } from './meta'
import { w, pick, type Game, type Table, type Seat, type View } from './table'
import house from './hungry-house/rules'
import luggage from './carry-on/rules'
import resort from './first-line/rules'
import studio from './on-air/rules'
import devil from './fine-print/rules'
export const rules: Record<Id, Game<unknown>> = {
  'hungry-house': house,
  'carry-on': luggage,
  'first-line': resort,
  'on-air': studio,
  'fine-print': devil,
}
export function create(id: Id, seats: Seat[], seed: number, now: number): Table {
  const { min, max, rounds } = series[id]
  if (seats.length < min || seats.length > max || seats.every((s) => s.bot)) throw Error('Seats')
  const s: Table = {
    id,
    seats,
    round: 1,
    total: rounds,
    phase: 0,
    step: 1,
    opened: now,
    revision: 1,
    seed,
    data: null,
    scores: seats.map(() => 0),
    votes: [],
    history: [],
  }
  const g = rules[id]
  s.data = g.setup(s)
  g.deal(s)
  begin(s, now)
  return s
}
const allowed = (s: Table, i: number) => (s.end ? 0 : s.recap ? 1 : rules[s.id].options(s, i).options.length)
function begin(s: Table, now: number) {
  s.opened = now
  s.votes = s.seats.map(() => -1)
  // Deliberately decide before any human input. Bots never react to a sealed ballot.
  s.votes = s.seats.map(({ bot }, i) =>
    !allowed(s, i) ? -2 : !bot ? -1 : s.recap ? 0 : rules[s.id].bot(s, i, bot),
  )
  if (!s.votes.includes(-1)) advance(s, now)
}
function advance(s: Table, now: number) {
  const g = rules[s.id]
  s.step++
  if (s.recap) {
    s.recap = undefined
    s.phase = 0
    s.round++
    g.deal(s)
  } else {
    const result = g.resolve(s)
    if (result) {
      s.recap = result
      s.history.push(result)
      s.end = g.end(s)
      if (s.end) {
        s.votes = s.seats.map(() => -2)
        return
      }
    } else {
      s.phase++
    }
  }
  begin(s, now)
}
export function choose(s: Table, i: number, step: number, n: number, now: number) {
  if (s.step !== step || s.end || s.votes[i] !== -1 || !Number.isInteger(n) || n < 0 || n >= allowed(s, i))
    return false
  s.votes[i] = n
  s.revision++
  if (!s.votes.includes(-1)) advance(s, now)
  return true
}
// One phase at a time. An abandoned room cannot play itself to the end.
export const GRACE = 90000
export function passMissing(s: Table, i: number, step: number, now: number) {
  if (s.end || step !== s.step || s.votes[i] === -1 || now - s.opened < GRACE || !s.votes.includes(-1))
    return false
  const before = s.votes
  s.votes = before.map((v, j) =>
    v !== -1 ? v : s.recap ? 0 : rules[s.id].bot({ ...s, votes: s.votes.map(() => -1) }, j, 'normal'),
  )
  s.revision++
  advance(s, now)
  return true
}
export function view(s: Table, i: number): View {
  const g = rules[s.id],
    r = s.recap
  const panel = r
    ? {
        label: w('Развязка', 'Reveal'),
        headline: r.headline,
        help: r.help,
        notes: r.notes,
        labels: r.labels,
        options: s.end ? [] : [pick(g.action, w('Дальше', 'Continue'), '→')],
      }
    : g.options(s, i)
  return structuredClone({
    ...panel,
    id: s.id,
    round: s.round,
    total: s.total,
    step: s.step,
    revision: s.revision,
    opened: s.opened,
    seats: s.seats,
    scores: s.scores,
    locked: s.votes.map((v) => v !== -1),
    mine: i,
    selected: s.votes[i],
    waiting: s.votes[i] !== -1 && !s.end,
    result: r,
    end: s.end,
    history: s.history,
    world: g.world(s, i),
  })
}
