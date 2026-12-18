import { land, impulse, possible } from './rules'
import type { Cat, Height, Heights, Level, Landing } from './rules'
import { yards } from './levels'
export type { Cat, Height, Heights, Level } from './rules'
export type EdgeInput = { height?: Height; ready?: boolean }
export type Command = { type: 'input'; revision: number; inputs: [EdgeInput | null, EdgeInput | null] }
  | { type: 'timeout'; revision: number; window: number }
export type State = {
  version: 1; revision: number; phase: 'playing' | 'finished'
  levels: Level[]; index: number; window: number; shots: number
  heights: Heights; pending: Heights; ready: [boolean, boolean]
  cats: Cat[]; blankets: number[]; score: number; won: boolean | null
}
export type Event =
  | { type: 'setup'; window: number; heights: Heights; ready: [boolean, boolean] }
  | { type: 'throw'; window: number; shot: number; heights: Heights; automatic: boolean; shift: number; high: boolean }
  | { type: 'arc'; cat: 1 | 2; from: number; intended: number; to: number; high: boolean }
  | { type: 'wall' | 'blanket' | 'window' | 'return'; cat: 1 | 2; column: number }
  | { type: 'wave-end'; yard: number; wave: number; saved: number; points: number; score: number }
  | { type: 'wave-start'; yard: number; wave: number; window: number; cats: Cat[]; blankets: number[]; heights: Heights }
  | { type: 'finish'; score: number; won: boolean }
export type Result = { state: State; events: Event[]; status: 'applied' | 'stale' | 'illegal' }
export const TIMEOUT_MS = 8000

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function position(index: number) {
  return { yard: Math.floor(index / 6) + 1, wave: index % 6 + 1 }
}
function startWave(state: State): void {
  const level = state.levels[state.index]
  state.heights = [1, 1]
  state.pending = [1, 1]
  state.ready = [false, false]
  state.shots = 0
  state.cats = level.cats.map((cat, i) => ({ ...cat, id: i === 0 ? 1 : 2, status: 'sheet' }))
  state.blankets = [...level.blankets]
}
export function initLevels(levels: Level[]): State {
  const column = (value: number) => Number.isInteger(value) && value >= 1 && value <= 7
  for (const { cats, blankets } of levels) {
    const starts = new Set(cats.map(cat => cat.x))
    const windows = new Set(cats.map(cat => cat.window))
    if (cats.length < 1 || cats.length > 2 || starts.size !== cats.length || windows.size !== cats.length ||
        cats.some(cat => !column(cat.x) || !column(cat.window) || cat.x === cat.window) ||
        blankets.length > 2 || new Set(blankets).size !== blankets.length ||
        blankets.some(x => !column(x) || windows.has(x))) throw new RangeError('cats.levels')
  }
  if (levels.length === 0) throw new RangeError('cats.levels')
  const state: State = {
    version: 1, revision: 0, phase: 'playing', levels: copy(levels), index: 0, window: 1,
    shots: 0, heights: [1, 1], pending: [1, 1], ready: [false, false],
    cats: [], blankets: [], score: 0, won: null
  }
  startWave(state)
  return state
}
export function init(seed: number): State {
  if (!Number.isSafeInteger(seed)) throw new RangeError('cats.init')
  let word = seed >>> 0
  const draw = (max: number) => {
    word = (Math.imul(word, 1664525) + 1013904223) >>> 0
    return Math.floor((word / 4294967296) * max)
  }
  const shuffle = (levels: Level[]) => {
    const result = [...levels]
    for (let i = result.length - 1; i > 0; i--) {
      const j = draw(i + 1)
      ;[result[i], result[j]] = [result[j], result[i]]
    }
    return result
  }
  const levels = yards.flatMap(yard => {
    const reflect = draw(2) === 1
    const arranged = [...shuffle(yard.slice(0, 2)), ...shuffle(yard.slice(2))]
    if (!reflect) return arranged
    return arranged.map(level => ({
      cats: level.cats.map(cat => ({ x: 8 - cat.x, window: 8 - cat.window })).reverse(),
      blankets: level.blankets.map(x => 8 - x).reverse()
    }))
  })
  return initLevels(levels)
}
export function cleanInput(raw: unknown): Command | null {
  if (!record(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 0) return null
  const revision = raw.revision
  if (raw.type === 'timeout' && typeof raw.window === 'number' && Number.isSafeInteger(raw.window) && raw.window > 0) {
    return { type: 'timeout', revision, window: raw.window }
  }
  if (raw.type !== 'input' || !Array.isArray(raw.inputs) || raw.inputs.length !== 2) return null
  const inputs: [EdgeInput | null, EdgeInput | null] = [null, null]
  for (const i of [0, 1] as const) {
    const input: unknown = raw.inputs[i]
    if (input === null) continue
    if (!record(input)) return null
    const { height, ready } = input
    if (height !== undefined && height !== 0 && height !== 1 && height !== 2) return null
    if (ready !== undefined && typeof ready !== 'boolean') return null
    inputs[i] = { height, ready }
  }
  return { type: 'input', revision, inputs }
}
export function publicView(state: State) {
  const { levels: _levels, index, ...visible } = state
  void _levels
  return copy({ ...visible, ...position(index) })
}
export type View = ReturnType<typeof publicView>
function launch(state: State, events: Event[], automatic: boolean): void {
  state.shots++
  state.heights = [...state.pending]
  const heights = state.heights
  events.push({ type: 'throw', window: state.window, shot: state.shots, heights, automatic, ...impulse(heights) })
  const landings: Landing[] = []
  state.cats = state.cats.map(cat => {
    const result = land(cat, heights, state.blankets)
    if (!result) return cat
    landings.push(result)
    return result.cat
  })
  for (const { cat, from, intended, to, high } of landings) {
    events.push({ type: 'arc', cat: cat.id, from, intended, to, high })
  }
  for (const { cat, to, wall } of landings) {
    if (wall) events.push({ type: 'wall', cat: cat.id, column: to })
    const type = cat.status === 'saved' ? 'window' : cat.status === 'stuck' ? 'blanket' : 'return'
    events.push({ type, cat: cat.id, column: to })
  }
  state.ready = [false, false]
  state.window++
  if (state.shots < 3 && state.cats.some(cat => cat.status === 'sheet')) return
  const saved = state.cats.filter(cat => cat.status === 'saved').length
  const points = [0, 1, 3][saved]
  state.score += points
  events.push({ type: 'wave-end', ...position(state.index), saved, points, score: state.score })
  if (state.index + 1 === state.levels.length) {
    state.phase = 'finished'
    state.won = state.score >= 66
    events.push({ type: 'finish', score: state.score, won: state.won })
    return
  }
  state.index++
  startWave(state)
  events.push({
    type: 'wave-start', ...position(state.index), window: state.window,
    cats: state.cats, blankets: state.blankets, heights: state.heights
  })
}
export function step(state: State, raw: unknown): Result {
  const command = cleanInput(raw)
  if (!command) return { state, events: [], status: 'illegal' }
  if (command.revision !== state.revision || (command.type === 'timeout' && command.window !== state.window)) {
    return { state, events: [], status: 'stale' }
  }
  if (state.phase !== 'playing') return { state, events: [], status: 'illegal' }
  const next = copy(state)
  const events: Event[] = []
  if (command.type === 'input') {
    for (const i of [0, 1] as const) {
      const height = command.inputs[i]?.height
      if (height === undefined) continue
      if (Math.abs(height - state.heights[i]) > 1) return { state, events: [], status: 'illegal' }
      next.pending[i] = height
    }
    const changed = next.pending.some((height, i) => height !== state.pending[i])
    if (changed) next.ready = [false, false]
    for (const i of [0, 1] as const) {
      const ready = command.inputs[i]?.ready
      if (ready !== undefined) next.ready[i] = ready
    }
    if (!changed && next.ready.every((ready, i) => ready === state.ready[i])) {
      return { state, events: [], status: 'illegal' }
    }
    events.push({ type: 'setup', window: next.window, heights: [...next.pending], ready: [...next.ready] })
  }
  if (command.type === 'timeout' || next.ready.every(Boolean)) launch(next, events, command.type === 'timeout')
  next.revision++
  return { state: next, events: copy(events), status: 'applied' }
}

const lessonStages = ['first-window', 'over-blanket', 'two-windows', 'under-blanket'] as const
type LessonStage = typeof lessonStages[number]
export type Lesson = {
  version: 1; revision: number; stage: LessonStage; position: State
  phase: 'playing' | 'passed' | 'retry' | 'finished'
  lowPractice?: true
  wentUnder?: boolean
}
export type LessonCommand = Command | { type: 'retry' | 'next'; revision: number }

function lessonPosition(stage: LessonStage): State {
  if (stage === 'under-blanket') {
    const state = initLevels([{ cats: [{ x: 3, window: 5 }], blankets: [4] }])
    state.heights = [0, 0]
    state.pending = [0, 0]
    return state
  }
  if (stage === 'two-windows') {
    return initLevels([{ cats: [{ x: 3, window: 4 }, { x: 6, window: 5 }], blankets: [1] }])
  }
  const first = stage === 'first-window'
  const state = initLevels([{ cats: [{ x: 3, window: first ? 4 : 5 }], blankets: first ? [] : [4] }])
  if (first) {
    state.heights = [2, 1]
    state.pending = [2, 1]
  }
  return state
}

export function initLesson(lowPractice = false): Lesson {
  const stage = lessonStages[0]
  return { version: 1, revision: 0, stage, phase: 'playing', position: lessonPosition(stage), ...(lowPractice ? { lowPractice: true as const } : {}) }
}

export function lessonView({ position, lowPractice: _lowPractice, ...lesson }: Lesson) {
  void _lowPractice
  const hint = 'cats.lesson.' + (lesson.phase === 'playing' ? lesson.stage : lesson.phase)
  return { ...lesson, hint, board: publicView(position) }
}

export function stepLesson(state: Lesson, raw: unknown): { state: Lesson; events: Event[]; status: Result['status'] } {
  if (!record(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 0) {
    return { state, events: [], status: 'illegal' }
  }
  if (raw.revision !== state.revision) return { state, events: [], status: 'stale' }
  const revision = state.revision + 1
  if (raw.type === 'retry' && state.phase !== 'finished') {
    const next = { ...state, revision, phase: 'playing' as const, position: lessonPosition(state.stage) }
    delete next.wentUnder
    return { state: next, events: [], status: 'applied' }
  }
  if (raw.type === 'next' && state.phase === 'passed') {
    const following = lessonStages[lessonStages.indexOf(state.stage) + 1]
    const stage = following === 'under-blanket' && !state.lowPractice ? undefined : following
    const next: Lesson = stage ? { ...state, revision, stage, phase: 'playing', position: lessonPosition(stage) }
      : { ...state, revision, phase: 'finished' }
    return { state: next, events: [], status: 'applied' }
  }
  if (state.phase !== 'playing') return { state, events: [], status: 'illegal' }
  const result = step(state.position, { ...raw, revision: state.position.revision })
  if (result.status !== 'applied') return { state, events: [], status: result.status }

  const end = result.events.find(event => event.type === 'wave-end')
  const wentUnder = state.stage === 'under-blanket' && (state.wentUnder || result.events.some(event =>
    event.type === 'arc' && !event.high && state.position.blankets.includes(event.to)))
  const passed = end?.saved === result.state.cats.length && (state.stage !== 'under-blanket' || wentUnder)
  const phase = end ? passed ? 'passed' : 'retry' : 'playing'
  return { state: { ...state, revision, phase, position: result.state, ...(wentUnder ? { wentUnder: true } : {}) }, events: result.events, status: 'applied' }
}

function shotValue(cats: Cat[], blankets: number[], heights: Heights, shots: number): number {
  const after = cats.map(cat => land(cat, heights, blankets)?.cat ?? cat)
  const saved = after.filter(cat => cat.status === 'saved').length
  if (shots === 1 || after.every(cat => cat.status !== 'sheet')) return saved
  return Math.max(...possible(heights).map(pair => shotValue(after, blankets, pair, shots - 1)))
}

export function bot(view: View, edge?: 'left' | 'right'): Command | null {
  if (view.phase !== 'playing') return null
  const partner = edge === 'left' ? 1 : edge === 'right' ? 0 : null
  let best = view.pending
  let value = shotValue(view.cats, view.blankets, best, 3 - view.shots)
  for (const pair of possible(view.heights)) {
    if (partner !== null && pair[partner] !== view.pending[partner]) continue
    const score = shotValue(view.cats, view.blankets, pair, 3 - view.shots)
    if (score > value) {
      best = pair
      value = score
    }
  }

  const changed = best.some((height, i) => height !== view.pending[i])
  const inputs: [EdgeInput | null, EdgeInput | null] = [null, null]
  for (const i of [0, 1] as const) {
    if (i !== partner && (changed || !view.ready[i])) inputs[i] = { height: best[i], ready: true }
  }
  return inputs.some(Boolean) ? { type: 'input', revision: view.revision, inputs } : null
}
