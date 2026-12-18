export type Pattern = 'A' | 'B' | 'C'
export type Player = 1 | 2
export type Side = 'left' | 'right'
export type Action = { type: 'cut'; gap: number } | { type: 'choose'; side: Side }
export type Command = (Action & { revision: number; player: Player })
  | { type: 'timeout' | 'continue'; revision: number }
type Pair<T> = [T, T]
export type State = {
  version: 1; revision: number; deck: Pattern[][]; round: number
  phase: 'cut' | 'choose' | 'pause' | 'finished'; gap: number | null
  ends: Pair<Pattern>; scores: Pair<number>; auto: Pair<number>; winners: Player[]
}
export type Seam = {
  player: Player; side: Side; fragment: Pattern[]; before: Pattern; cutEnd: Pattern
  opened: Pattern; length: number; bonus: number; total: number
}
export type Event =
  | { type: 'cut'; round: number; player: Player; gap: number; left: Pattern[]; right: Pattern[]; automatic: boolean }
  | ({ type: 'sew'; round: number; automaticChoice: boolean } & Seam)
  | { type: 'round-end'; round: number; scores: Pair<number> }
  | { type: 'pause'; player: Player }
  | { type: 'continue' }
  | { type: 'round-start'; round: number; cutter: Player; ribbon: Pattern[]; next: Pattern[] | null }
  | { type: 'finish'; winners: Player[]; scores: Pair<number> }
export type Result = { state: State; events: Event[]; status: 'applied' | 'stale' | 'illegal' }
export const TIMEOUT_MS = 45000
const patterns: Pattern[] = ['A', 'B', 'C']
const sides: Side[] = ['left', 'right']
const order: Player[] = [1, 2, 2, 1, 1, 2, 2, 1]
const gaps = [1, 2, 3, 4, 5, 6]

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
const other = (player: Player): Player => player === 1 ? 2 : 1
const opposite = (side: Side): Side => side === 'left' ? 'right' : 'left'
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export function init(seed: number): State {
  if (!Number.isSafeInteger(seed)) throw new RangeError('dragon.init')
  let cursor = seed >>> 0
  const draw = (): Pattern => {
    let word: number
    do {
      cursor = (cursor + 0x9e3779b9) >>> 0
      word = cursor
      word = Math.imul(word ^ (word >>> 16), 0x21f0aaad)
      word = Math.imul(word ^ (word >>> 15), 0x735a2d97)
      word = (word ^ (word >>> 15)) >>> 0
    } while (word === 4294967295)
    return patterns[word % 3]
  }
  return {
    version: 1, revision: 0, deck: order.map(() => Array.from({ length: 7 }, draw)),
    round: 1, phase: 'cut', gap: null, ends: ['A', 'B'], scores: [0, 0], auto: [0, 0], winners: []
  }
}
export function cleanInput(raw: unknown): Command | null {
  if (!record(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 0) return null
  const revision = raw.revision
  if (raw.type === 'timeout' || raw.type === 'continue') return { type: raw.type, revision }
  if (raw.player !== 1 && raw.player !== 2) return null
  if (raw.type === 'cut' && typeof raw.gap === 'number' && gaps.includes(raw.gap)) {
    return { type: 'cut', revision, player: raw.player, gap: raw.gap }
  }
  if (raw.type === 'choose' && (raw.side === 'left' || raw.side === 'right')) {
    return { type: 'choose', revision, player: raw.player, side: raw.side }
  }
  return null
}
export function publicView(state: State) {
  const { deck, ...visible } = state
  const cutter = order[state.round - 1]
  const actor = state.phase === 'cut' ? cutter : state.phase === 'choose' ? other(cutter) : null
  return copy({
    ...visible, cutter, actor,
    nextCutter: order[state.round] ?? null,
    ribbon: state.phase === 'finished' ? null : deck[state.round - 1],
    next: state.phase === 'finished' ? null : deck[state.round] ?? null
  })
}
export type View = ReturnType<typeof publicView>
function sew(ribbon: Pattern[], gap: number, cutter: Player, choice: Side, ends: Pair<Pattern>): Pair<Seam> {
  const forPlayer = (player: Player): Seam => {
    const side = player === cutter ? opposite(choice) : choice
    const fragment = side === 'left' ? ribbon.slice(0, gap) : ribbon.slice(gap)
    const [cutEnd, opened] = side === 'left'
      ? [fragment[fragment.length - 1], fragment[0]]
      : [fragment[0], fragment[fragment.length - 1]]
    const before = ends[player - 1]
    const bonus = before === cutEnd ? 4 : 0
    return { player, side, fragment, before, cutEnd, opened, length: fragment.length, bonus, total: fragment.length + bonus }
  }
  return [forPlayer(1), forPlayer(2)]
}
function roundStart(state: State): Event {
  return {
    type: 'round-start', round: state.round, cutter: order[state.round - 1],
    ribbon: state.deck[state.round - 1], next: state.deck[state.round] ?? null
  }
}
export function step(state: State, raw: unknown): Result {
  const command = cleanInput(raw)
  if (!command) return { state, events: [], status: 'illegal' }
  if (command.revision !== state.revision) return { state, events: [], status: 'stale' }
  if (command.type === 'continue' && state.phase === 'pause') {
    const next = { ...state, phase: state.gap === null ? 'cut' as const : 'choose' as const, revision: state.revision + 1 }
    const events: Event[] = [{ type: 'continue' }]
    if (next.phase === 'cut') events.push(roundStart(next))
    return { state: copy(next), events: copy(events), status: 'applied' }
  }
  if ((state.phase !== 'cut' && state.phase !== 'choose') || command.type === 'continue') {
    return { state, events: [], status: 'illegal' }
  }
  const cutter = order[state.round - 1]
  const actor = state.phase === 'cut' ? cutter : other(cutter)
  const automatic = command.type === 'timeout'
  if ('player' in command && (command.player !== actor || command.type !== state.phase)) {
    return { state, events: [], status: 'illegal' }
  }
  const next = copy(state)
  next.revision++
  next.auto[actor - 1] = automatic ? next.auto[actor - 1] + 1 : 0
  const ribbon = next.deck[next.round - 1]
  const events: Event[] = []
  if (state.phase === 'cut') {
    const gap = command.type === 'cut' ? command.gap : 3
    next.gap = gap
    next.phase = 'choose'
    events.push({ type: 'cut', round: next.round, player: actor, gap, left: ribbon.slice(0, gap), right: ribbon.slice(gap), automatic })
  } else {
    const gap = state.gap as number
    const choice = command.type === 'choose' ? command.side : gap >= 4 ? 'left' : 'right'
    for (const seam of sew(ribbon, gap, cutter, choice, next.ends)) {
      next.ends[seam.player - 1] = seam.opened
      next.scores[seam.player - 1] += seam.total
      events.push({ type: 'sew', round: next.round, automaticChoice: automatic, ...seam })
    }
    events.push({ type: 'round-end', round: next.round, scores: [...next.scores] })
    next.gap = null
    if (next.round === order.length) {
      next.phase = 'finished'
      const [a, b] = next.scores
      next.winners = a === b ? [1, 2] : [a > b ? 1 : 2]
      events.push({ type: 'finish', winners: [...next.winners], scores: [...next.scores] })
    } else {
      next.round++
      next.phase = 'cut'
    }
  }
  if (next.phase !== 'finished' && next.auto[actor - 1] >= 2) {
    next.phase = 'pause'
    next.auto[actor - 1] = 0
    events.push({ type: 'pause', player: actor })
  } else if (next.phase === 'cut') {
    events.push(roundStart(next))
  }
  return { state: next, events: copy(events), status: 'applied' }
}

export type Forecast = { action: Action; gains: Pair<number>; margin: number }

type ForecastNode = {
  cutter: Player; ribbon: Pattern[]; ends: Pair<Pattern>; gap: number | null
  following: { cutter: Player; ribbon: Pattern[] } | null
}

function forecastOptions(node: ForecastNode): Forecast[] {
  const { cutter, ribbon, ends, gap, following } = node
  const actor = gap === null ? cutter : other(cutter)
  const evaluate = (cut: number, side: Side, action: Action): Forecast => {
    const [a, b] = sew(ribbon, cut, cutter, side, ends)
    const gains: Pair<number> = [a.total, b.total]
    if (following) {
      const reply = bestForecast(forecastOptions({
        ...following, ends: [a.opened, b.opened], gap: null, following: null
      }))
      gains[0] += reply.gains[0]
      gains[1] += reply.gains[1]
    }
    return { action, gains, margin: gains[actor - 1] - gains[other(actor) - 1] }
  }
  if (gap !== null) return sides.map(side => evaluate(gap, side, { type: 'choose', side }))
  return gaps.map(cut => {
    const [left, right] = sides.map(side => evaluate(cut, side, { type: 'cut', gap: cut }))
    return left.margin <= right.margin ? left : right
  })
}

function bestForecast(options: Forecast[]): Forecast {
  return options.reduce((best, candidate) => candidate.margin > best.margin ? candidate : best)
}

export function forecast(view: View): Forecast[] {
  if (!view.ribbon || view.actor === null) return []
  const following = view.next && view.nextCutter ? { cutter: view.nextCutter, ribbon: view.next } : null
  return forecastOptions({ cutter: view.cutter, ribbon: view.ribbon, ends: view.ends, gap: view.gap, following })
}

export function bot(view: View, player: Player): Command | null {
  if (player !== view.actor) return null
  const options = forecast(view)
  return options.length ? { ...bestForecast(options).action, player, revision: view.revision } : null
}

type LessonStage = 'match-left' | 'match-right' | 'fair-cut'
export type Lesson = {
  version: 1; revision: number; stage: LessonStage; position: State
  phase: 'playing' | 'passed' | 'retry' | 'finished'
}
export type LessonCommand = Extract<Command, { player: Player }> | { type: 'retry' | 'next'; revision: number }

const lessonStages: LessonStage[] = ['match-left', 'match-right', 'fair-cut']

function lessonPosition(stage: LessonStage): State {
  const state = init(0)
  // The final round isolates one ribbon and keeps the lesson's actor explicit.
  state.round = 8
  state.deck[7] = stage === 'fair-cut'
    ? ['A', 'B', 'A', 'B', 'A', 'B', 'A'] : ['A', 'B', 'C', 'C', 'C', 'A', 'A']
  state.ends = stage === 'fair-cut' ? ['C', 'C'] : ['A', stage === 'match-left' ? 'B' : 'C']
  return stage === 'fair-cut' ? state : step(state, { type: 'cut', revision: 0, player: 1, gap: 2 }).state
}

export function initLesson(): Lesson {
  const stage = lessonStages[0]
  return { version: 1, revision: 0, stage, phase: 'playing', position: lessonPosition(stage) }
}

export function lessonView({ position, stage, ...lesson }: Lesson) {
  const key = lesson.phase === 'playing' ? position.phase : lesson.phase
  return { ...lesson, stage: lessonStages.indexOf(stage) + 1, hint: `dragon.lesson.${key}`, board: publicView(position) }
}

export function stepLesson(state: Lesson, raw: unknown): { state: Lesson; events: Event[]; status: Result['status'] } {
  if (!record(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 0) {
    return { state, events: [], status: 'illegal' }
  }
  if (raw.revision !== state.revision) return { state, events: [], status: 'stale' }
  const revision = state.revision + 1
  if (raw.type === 'retry' && state.phase !== 'finished') {
    return { state: { ...state, revision, phase: 'playing', position: lessonPosition(state.stage) }, events: [], status: 'applied' }
  }
  if (raw.type === 'next' && state.phase === 'passed') {
    const stage = lessonStages[lessonStages.indexOf(state.stage) + 1]
    const next: Lesson = stage ? { ...state, revision, stage, phase: 'playing', position: lessonPosition(stage) }
      : { ...state, revision, phase: 'finished' }
    return { state: next, events: [], status: 'applied' }
  }
  if (state.phase !== 'playing' || (raw.type !== 'cut' && raw.type !== 'choose')) {
    return { state, events: [], status: 'illegal' }
  }
  const result = step(state.position, { ...raw, revision: state.position.revision })
  if (result.status !== 'applied') return { state, events: [], status: result.status }

  const { position } = state
  const ribbon = position.deck[position.round - 1]
  if (state.stage === 'fair-cut') {
    const gap = result.state.gap as number
    const [left, right] = sides.map(side => sew(ribbon, gap, 1, side, position.ends)[0].total)
    const reply = step(result.state, {
      type: 'choose', player: 2, side: left <= right ? 'left' : 'right', revision: result.state.revision
    })
    const passed = Math.min(left, right) >= 3
    return {
      state: { ...state, revision, phase: passed ? 'passed' : 'retry', position: reply.state },
      events: [...result.events, ...reply.events], status: 'applied'
    }
  }
  const gap = position.gap as number
  const best = Math.max(...sides.map(side => sew(ribbon, gap, 1, side, position.ends)[1].total))
  const passed = result.events.some(event => event.type === 'sew' && event.player === 2 && event.total === best)
  return {
    state: { ...state, revision, phase: passed ? 'passed' : 'retry', position: result.state },
    events: result.events, status: 'applied'
  }
}
