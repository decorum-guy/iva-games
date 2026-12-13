import { draft, bet, award, reminder, prompt } from './act'
import rail from './nightline/rules'
import { series, type Id } from './meta'
import { w, pick, type Game, type Table, type Seat, type View } from './table'
import house from './hungry-house/rules'
import luggage from './carry-on/rules'
import resort from './first-line/rules'
import studio from './on-air/rules'
import devil from './fine-print/rules'
export const rules: Record<Id, Game<unknown>> = {
  nightline: rail,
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
    used: seats.map(() => 0),
  }
  const g = rules[id]
  s.data = g.setup(s)
  g.deal(s)
  begin(s, now)
  return s
}
const recapOptions = (s: Table, i: number) => rules[s.id].recapOptions?.(s, i) ?? draft(s)
const allowed = (s: Table, i: number) =>
  s.end ? 0 : s.recap ? (recapOptions(s, i)?.length ?? 1) : rules[s.id].options(s, i).options.length
function special(s: Table, i: number) {
  const effect = rules[s.id].special
  return !s.recap && !s.end && s.used?.[i] === 0 && effect?.offered(s, i) ? effect.description : undefined
}
// Keep old saves and commands intact. A second bank of indices arms the single-use action.
export function planBot(s: Table, i: number, level: NonNullable<Seat['bot']>) {
  const game = rules[s.id],
    n = game.bot(s, i, level)
  return level !== 'easy' && special(s, i) && game.special?.bot(s, i, n) ? n + allowed(s, i) : n
}
function begin(s: Table, now: number) {
  s.opened = now
  s.votes = s.seats.map(() => -1)
  // Deliberately decide before any human input. Bots never react to a sealed ballot.
  s.votes = s.seats.map(({ bot }, i) =>
    !allowed(s, i) ? -2 : !bot ? -1 : s.recap ? bet(s) : planBot(s, i, bot),
  )
  if (!s.votes.includes(-1)) advance(s, now)
}
function advance(s: Table, now: number) {
  const g = rules[s.id]
  s.step++
  if (s.recap) {
    award(s)
    s.recap = undefined
    s.phase = 0
    s.round++
    g.deal(s)
  } else {
    if (g.special && s.used) {
      for (const [i, n] of s.votes.entries()) {
        if (n < 0 || !special(s, i)) continue
        const base = allowed(s, i)
        if (n >= base) {
          s.used[i] = s.round
          s.votes[i] -= base
        }
      }
    }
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
  if (
    s.step !== step ||
    s.end ||
    s.votes[i] !== -1 ||
    !Number.isInteger(n) ||
    n < 0 ||
    n >= allowed(s, i) * (special(s, i) ? 2 : 1)
  )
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
  if (s.id === 'nightline')
    s.railCover = {
      step: s.step + 1,
      night: s.round,
      seats: before.flatMap((vote, j) => (vote === -1 ? [j] : [])),
    }
  s.votes = before.map((v, j) =>
    v !== -1 ? v : s.recap ? bet(s) : planBot({ ...s, votes: s.votes.map(() => -1) }, j, 'normal'),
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
        options: s.end ? [] : (recapOptions(s, i) ?? [pick(g.action, w('Дальше', 'Continue'), '→')]),
      }
    : g.options(s, i)
  const removePrivate = (r: NonNullable<typeof s.recap>) => {
    const copy = { ...r }
    delete copy.feedback
    return copy
  }
  const offer = special(s, i),
    active = !!offer && s.votes[i] >= panel.options.length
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
    selected: s.votes[i] - (active ? panel.options.length : 0),
    special: offer,
    active,
    legacy: !s.used,
    review: r?.feedback?.[i],
    trait: reminder(s, i),
    draft: draft(s) ? prompt(s.id) : undefined,
    waiting: s.votes[i] !== -1 && !s.end,
    result: r && removePrivate(r),
    end: s.end,
    history: s.history.map(removePrivate),
    world: g.world(s, i),
  })
}
