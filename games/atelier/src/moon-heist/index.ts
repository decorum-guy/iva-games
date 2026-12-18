export type Point = { x: number; y: number }
export type Direction = 0 | 1 | 2 | 3
export type Move = 'right' | 'down' | 'left' | 'up' | 'stay'
export type Input = { move?: Move; turn?: boolean }
export type Command =
  | { type: 'beat'; revision: number; inputs?: (Input | null)[] }
  | { type: 'continue'; revision: number }
export type Mouse = { id: number; at: Point; sixths: number; turnAvailable: boolean }
export type Star = {
  id: number; hook: Point; at: Point; points: 2 | 3
} & ({ status: 'hook' | 'paid' } | { status: 'thread'; owner: number; distance: number })
export type Hook = { at: Point; points: 2 | 3 }
export type State = {
  version: 1; revision: number; phase: 'playing' | 'pause' | 'finished'
  act: number; acts: 1 | 5; wave: number; beat: number
  direction: Direction; lock: number; mice: Mouse[]; stars: Star[]
  layout: Hook[][]; winners: number[]
}
export type Event =
  | { type: 'move' | 'wall'; mouse: number; from: Point; to: Point }
  | { type: 'turn'; from: Direction; to: Direction; mice: number[] }
  | { type: 'arc'; star: number; owner: number; center: Point; from: Point; to: Point }
  | { type: 'pull'; star: number; owner: number; from: Point; via: Point; to: Point; distance: number }
  | { type: 'break'; star: number; owner: number; from: Point; hook: Point; reason: 'step' | 'edge' }
  | { type: 'attach'; star: number; owner: number; from: Point; at: Point }
  | { type: 'contest'; star: number; mice: number[]; at: Point }
  | { type: 'intercept'; star: number; owner: number; mice: number[]; at: Point }
  | { type: 'pay'; star: number; at: Point; reason: 'delivery' | 'intercept'; awards: { mouse: number; sixths: number }[] }
  | { type: 'wave-end'; act: number; wave: number; remaining: number[] }
  | { type: 'wave-start'; act: number; wave: number; stars: Star[] }
  | { type: 'act-end'; act: number }
  | { type: 'act-start'; act: number; direction: Direction; mice: Mouse[] }
  | { type: 'finish'; winners: number[] }
export type Result = { state: State; events: Event[]; status: 'applied' | 'stale' | 'illegal' }
export const BEAT_MS = 600

const sites: Point[] = [{ x: 3, y: 6 }, { x: 9, y: 6 }, { x: 6, y: 3 }, { x: 6, y: 9 }]
const vectors: Point[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }]
const moves: Move[] = ['right', 'down', 'left', 'up', 'stay']
const waves = 30

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}
function inside({ x, y }: Point): boolean {
  return x >= 1 && x <= 11 && y >= 1 && y <= 11
}
function project(at: Point, direction: number, distance: number): Point {
  const vector = vectors[direction]
  return { x: at.x + vector.x * distance, y: at.y + vector.y * distance }
}
function rotate(at: Point, turns: number): Point {
  for (let i = 0; i < turns; i++) at = { x: 12 - at.y, y: at.x }
  return at
}
function makeLayout(seed: number, count: number): Hook[][] {
  let word = seed >>> 0
  const layout: Hook[][] = []
  const candidates = Array.from({ length: 25 }, (_, i) => ({ x: 4 + i % 5, y: 4 + Math.floor(i / 5) }))
  for (let wave = 0; wave < waves; wave++) {
    const previous = layout[wave - 1] ?? []
    const firstRotated = wave === waves - 1 ? layout[0].map(hook => rotate(hook.at, 1)) : []
    const available = candidates.filter(at =>
      !previous.some(hook => same(hook.at, at)) && !firstRotated.some(first => same(first, at)))
    layout.push(Array.from({ length: count }, (_, i) => {
      word = (Math.imul(word, 1664525) + 1013904223) >>> 0
      const index = Math.floor((word / 4294967296) * available.length)
      const [at] = available.splice(index, 1)
      return { at, points: i === 0 ? 3 : 2 }
    }))
  }
  return layout
}
function hooks(state: State, wave: number): Hook[] {
  return state.layout[wave - 1].map(hook => ({ at: rotate(hook.at, state.act - 1), points: hook.points }))
}
function startWave(state: State): void {
  state.beat = 0
  state.lock = 0
  for (const mouse of state.mice) mouse.turnAvailable = true
  state.stars = hooks(state, state.wave).map((hook, i) => ({
    id: ((state.act - 1) * waves + state.wave - 1) * state.mice.length + i + 1,
    at: hook.at, hook: hook.at, points: hook.points, status: 'hook'
  }))
}
export function init(seed: number, players = 2, acts: 1 | 5 = 5): State {
  if (!Number.isSafeInteger(seed) || ![2, 3, 4].includes(players) || (acts !== 1 && acts !== 5)) {
    throw new RangeError('moon.init')
  }
  const state: State = {
    version: 1, revision: 0, phase: 'playing', act: 1, acts, wave: 1, beat: 0,
    direction: 0, lock: 0, layout: makeLayout(seed, players), stars: [], winners: [],
    mice: sites.slice(0, players).map((at, i) => ({ id: i + 1, at: { ...at }, sixths: 0, turnAvailable: true }))
  }
  startWave(state)
  return state
}
export function cleanInput(value: unknown, players: number): Command | null {
  if (!record(value) || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 0) return null
  const revision = value.revision
  if (value.type === 'continue') return { type: 'continue', revision }
  if (value.type !== 'beat') return null
  if (value.inputs === undefined) return { type: 'beat', revision }
  if (!Array.isArray(value.inputs) || value.inputs.length > players) return null
  const inputs: (Input | null)[] = []
  for (const input of value.inputs) {
    if (input === null) {
      inputs.push(null)
      continue
    }
    if (!record(input) || (input.move !== undefined && !moves.includes(input.move as Move)) ||
      (input.turn !== undefined && typeof input.turn !== 'boolean')) return null
    inputs.push({ move: (input.move as Move | undefined) ?? 'stay', turn: input.turn === true })
  }
  return { type: 'beat', revision, inputs }
}
export function publicView(state: State) {
  const { layout: _layout, ...visible } = state
  void _layout
  const showNext = state.phase === 'playing' && (state.wave < waves || state.act < state.acts) &&
    (state.beat >= 12 || state.stars.every(star => star.status === 'paid'))
  const next = !showNext ? null : state.wave < waves ? hooks(state, state.wave + 1)
    : hooks({ ...state, act: state.act + 1 }, 1)
  return copy({ ...visible, next })
}
export type View = ReturnType<typeof publicView>

function finishWave(state: State, events: Event[]): void {
  events.push({ type: 'wave-end', act: state.act, wave: state.wave, remaining: state.stars
    .filter(star => star.status !== 'paid').map(star => star.id) })
  if (state.wave < waves) {
    state.wave++
    startWave(state)
    events.push({ type: 'wave-start', act: state.act, wave: state.wave, stars: copy(state.stars) })
    return
  }
  events.push({ type: 'act-end', act: state.act })
  if (state.act < state.acts) {
    state.phase = 'pause'
    return
  }
  state.phase = 'finished'
  const high = Math.max(...state.mice.map(mouse => mouse.sixths))
  state.winners = state.mice.filter(mouse => mouse.sixths === high).map(mouse => mouse.id)
  events.push({ type: 'finish', winners: [...state.winners] })
}

function playBeat(state: State, inputs: (Input | null)[], events: Event[]): void {
  state.beat++
  const oldThreads = state.stars.filter(star => star.status === 'thread')
  const occupied = new Set(oldThreads.map(star => star.owner))
  const moved = new Set<number>()
  const broken = new Set<number>()
  const turners = state.mice.filter((mouse, i) => mouse.turnAvailable && inputs[i]?.turn)
  const turned = state.lock === 0 && turners.length > 0
  if (turned) {
    const from = state.direction
    state.direction = ((from + 1) % 4) as Direction
    state.lock = 2
    for (const mouse of turners) mouse.turnAvailable = false
    events.push({ type: 'turn', from, to: state.direction, mice: turners.map(mouse => mouse.id) })
  } else {
    state.lock = Math.max(0, state.lock - 1)
  }
  for (const [i, mouse] of state.mice.entries()) {
    const direction = moves.indexOf(inputs[i]?.move ?? 'stay')
    if (direction === 4) continue
    const to = project(mouse.at, direction, 1)
    events.push({ type: inside(to) ? 'move' : 'wall', mouse: mouse.id, from: mouse.at, to })
    if (!inside(to)) continue
    mouse.at = to
    moved.add(mouse.id)
  }
  const pay = (star: Star, at: Point, recipients: number[], reason: 'delivery' | 'intercept') => {
    const awards = recipients.map(mouse => ({ mouse, sixths: star.points * 6 / recipients.length }))
    for (const award of awards) state.mice[award.mouse - 1].sixths += award.sixths
    state.stars[state.stars.indexOf(star)] = { id: star.id, at, hook: star.hook, points: star.points, status: 'paid' }
    events.push({ type: 'pay', star: star.id, at, reason, awards })
  }
  const reset = (star: typeof oldThreads[number], reason: 'step' | 'edge', from: Point) => {
    broken.add(star.id)
    state.stars[state.stars.indexOf(star)] = { id: star.id, at: star.hook, hook: star.hook, points: star.points, status: 'hook' }
    events.push({ type: 'break', star: star.id, owner: star.owner, from, hook: star.hook, reason })
  }
  for (const star of oldThreads) {
    if (moved.has(star.owner)) reset(star, 'step', star.at)
  }
  for (const star of oldThreads) {
    if (broken.has(star.id)) continue
    const mouse = state.mice[star.owner - 1]
    const via = project(mouse.at, state.direction, star.distance)
    const distance = star.distance - 1
    const to = project(mouse.at, state.direction, distance)
    if (turned) events.push({ type: 'arc', star: star.id, owner: star.owner, center: mouse.at, from: star.at, to: via })
    events.push({ type: 'pull', star: star.id, owner: star.owner, from: star.at, via, to, distance })
    if (!inside(to)) {
      reset(star, 'edge', to)
      continue
    }
    if (distance === 0) {
      pay(star, to, [star.owner], 'delivery')
      continue
    }
    const recipients = state.mice.filter(other => other.id !== star.owner && same(to, other.at)).map(other => other.id)
    if (recipients.length) {
      events.push({ type: 'intercept', star: star.id, owner: star.owner, mice: recipients, at: to })
      pay(star, to, recipients, 'intercept')
      continue
    }
    star.at = to
    star.distance = distance
  }
  if (state.beat <= 12) {
    for (const [index, star] of state.stars.entries()) {
      if (star.status !== 'hook' || broken.has(star.id)) continue
      const claimants = state.mice.filter(mouse => !occupied.has(mouse.id) && !moved.has(mouse.id) &&
        same(project(mouse.at, state.direction, 3), star.hook))
      if (claimants.length === 1) {
        const [mouse] = claimants
        state.stars[index] = { ...star, status: 'thread', owner: mouse.id, distance: 3 }
        events.push({ type: 'attach', star: star.id, owner: mouse.id, from: mouse.at, at: star.at })
      } else if (claimants.length > 1) {
        events.push({ type: 'contest', star: star.id, mice: claimants.map(mouse => mouse.id), at: star.at })
      }
    }
  }
  if (state.beat === 15) finishWave(state, events)
}

export function step(state: State, raw: unknown): Result {
  const input = cleanInput(raw, state.mice.length)
  if (!input) return { state, events: [], status: 'illegal' }
  if (input.revision !== state.revision) return { state, events: [], status: 'stale' }
  if ((input.type === 'beat' && state.phase !== 'playing') ||
      (input.type === 'continue' && state.phase !== 'pause')) return { state, events: [], status: 'illegal' }
  const next = copy(state)
  next.revision++
  const events: Event[] = []
  if (input.type === 'beat') playBeat(next, input.inputs ?? [], events)
  else {
    next.act++
    next.wave = 1
    next.phase = 'playing'
    next.direction = ((next.act - 1) % 4) as Direction
    for (const [i, mouse] of next.mice.entries()) mouse.at = { ...sites[(i + next.act - 1) % next.mice.length] }
    startWave(next)
    events.push({ type: 'act-start', act: next.act, direction: next.direction, mice: copy(next.mice) })
    events.push({ type: 'wave-start', act: next.act, wave: next.wave, stars: copy(next.stars) })
  }
  return { state: next, events: copy(events), status: 'applied' }
}

const distance = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

function moveToward(from: Point, to: Point): Move {
  if (to.x !== from.x) return to.x > from.x ? 'right' : 'left'
  if (to.y !== from.y) return to.y > from.y ? 'down' : 'up'
  return 'stay'
}

export function bot(view: View, player: number): Input | null {
  const mouse = view.mice.find(candidate => candidate.id === player)
  if (view.phase !== 'playing' || !mouse) return null
  const canTurn = view.lock === 0 && mouse.turnAvailable
  const rotated = (view.direction + 1) % 4
  const ownThread = view.stars.find(star => star.status === 'thread' && star.owner === player)
  const others = view.mice.filter(candidate => candidate.id !== player)
  if (ownThread?.status === 'thread') {
    const length = ownThread.distance - 1
    const safe = (direction: number) => {
      const to = project(mouse.at, direction, length)
      return inside(to) && (length === 0 || !others.some(other => same(other.at, to)))
    }
    return { move: 'stay', turn: canTurn && !safe(view.direction) && safe(rotated) }
  }

  let best: { input: Input; points: number; beats: number } | undefined
  const consider = (to: Point, turn: boolean, points: number, beats: number) => {
    if (!inside(to)) return
    if (!best || points * best.beats > best.points * beats) {
      best = { input: { move: moveToward(mouse.at, to), turn }, points, beats }
    }
  }
  for (const direction of canTurn ? [view.direction, rotated] : [view.direction]) {
    const turn = direction !== view.direction
    for (const star of view.stars) {
      if (star.status === 'paid') continue
      if (star.status === 'thread') {
        const owner = others.find(candidate => candidate.id === star.owner)
        if (!owner) continue
        for (let beats = 1; beats < star.distance; beats++) {
          const to = project(owner.at, direction, star.distance - beats)
          if (distance(mouse.at, to) <= beats) consider(to, turn, star.points, beats)
        }
      } else {
        const to = project(star.hook, direction, -3)
        const beats = distance(mouse.at, to) + 1
        if (view.beat + beats <= 12 && !others.some(other => same(other.at, to))) {
          consider(to, turn, star.points, beats + 3)
        }
      }
    }
  }
  return best?.input ?? { move: 'stay' }
}

type LessonStage = 'catch' | 'turn' | 'hold'
export type Lesson = {
  version: 1; revision: number; stage: LessonStage; position: State
  phase: 'playing' | 'passed' | 'retry' | 'finished'
  approach?: true
}
export type LessonCommand = { type: 'beat'; revision: number; input?: Input }
  | { type: 'retry' | 'next'; revision: number }

const lessonStages: LessonStage[] = ['catch', 'turn', 'hold']

function lessonPosition(stage: LessonStage): State {
  const state = init(0, 2, 1)
  state.wave = 30
  const hook = { x: 8, y: 5 }
  const second = { x: 8, y: 8 }
  state.stars = [
    stage === 'catch' ? { id: 59, points: 3, hook, at: hook, status: 'hook' }
      : { id: 59, points: 3, hook, at: hook, status: 'thread', owner: 1, distance: 3 },
    { id: 60, points: 2, hook: second, at: second, status: 'hook' }
  ]
  state.mice[0].at = { x: 5, y: 5 }
  state.mice[1].at = stage === 'turn' ? { x: 7, y: 4 } : stage === 'hold' ? { x: 4, y: 7 } : { x: 9, y: 8 }
  state.beat = stage === 'catch' ? 0 : 12
  return state
}

export function initLesson(walkIn = false): Lesson {
  const stage = lessonStages[0]
  const position = lessonPosition(stage)
  if (walkIn) {
    position.mice[0].at.y--
    return { version: 1, revision: 0, stage, phase: 'playing', position, approach: true }
  }
  return { version: 1, revision: 0, stage, phase: 'playing', position }
}

export function lessonView({ position, stage, approach: _approach, ...lesson }: Lesson) {
  void _approach
  const carrying = position.stars.some(star => star.status === 'thread' && star.owner === 1)
  const key = lesson.phase !== 'playing' ? lesson.phase
    : stage === 'catch' ? carrying ? 'wait' : 'catch' : 'watch-rival'
  return { ...lesson, stage: lessonStages.indexOf(stage) + 1, hint: `moon.lesson.${key}`, board: publicView(position), player: 1 }
}

export function stepLesson(state: Lesson, raw: unknown): { state: Lesson; events: Event[]; status: Result['status'] } {
  if (!record(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 0) {
    return { state, events: [], status: 'illegal' }
  }
  if (raw.revision !== state.revision) return { state, events: [], status: 'stale' }
  const revision = state.revision + 1
  if (raw.type === 'retry' && state.phase !== 'finished') {
    const position = lessonPosition(state.stage)
    if (state.approach && state.stage === 'catch') position.mice[0].at.y--
    return { state: { ...state, revision, phase: 'playing', position }, events: [], status: 'applied' }
  }
  if (raw.type === 'next' && state.phase === 'passed') {
    const stage = lessonStages[lessonStages.indexOf(state.stage) + 1]
    const next: Lesson = stage ? { ...state, revision, stage, phase: 'playing', position: lessonPosition(stage) }
      : { ...state, revision, phase: 'finished' }
    return { state: next, events: [], status: 'applied' }
  }
  if (state.phase !== 'playing' || raw.type !== 'beat' || (raw.input !== undefined && !record(raw.input))) {
    return { state, events: [], status: 'illegal' }
  }
  const { position } = state
  const rival: Input | null = position.beat === 12 && state.stage !== 'catch'
    ? { move: state.stage === 'turn' ? 'down' : 'right' } : null
  const result = step(position, { type: 'beat', revision: position.revision, inputs: [raw.input ?? null, rival] })
  if (result.status !== 'applied') return { state, events: [], status: result.status }
  const gold = position.stars.find(star => star.points === 3)
  const payment = result.events.find(event => event.type === 'pay' && event.star === gold?.id)
  const phase = payment?.type === 'pay' && payment.reason === 'delivery' && payment.awards[0]?.mouse === 1 ? 'passed'
    : payment || result.state.phase === 'finished' ? 'retry' : 'playing'
  return { state: { ...state, revision, phase, position: result.state }, events: result.events, status: 'applied' }
}
