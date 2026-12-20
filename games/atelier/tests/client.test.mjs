import {test, vi} from 'vitest'
import assert from 'node:assert/strict'
import { play } from '../src/client.ts'
import { Deadline, Journal, line, press } from '../src/runtime.ts'
import * as moon from '../src/moon-heist/index.ts'
import * as cats from '../src/catapult-cats/index.ts'
import * as dragon from '../src/dragon-by-the-yard/index.ts'

const pack = { init: cats.init, step: cats.step, clean: cats.cleanInput, view: cats.publicView }
const instrument = (target, type, attributes = {}) => {
  const event = new Event(type)
  Object.assign(event, attributes)
  target.dispatchEvent(event)
}
class Button extends EventTarget {
  disabled = false
  captures = []
  focus() {}
  setPointerCapture(id) { this.captures.push(id) }
  getBoundingClientRect() { return { left: 0, top: 0, right: 60, bottom: 44 } }
}

test('independent pointers commit inside the target and cancel on blur, lost capture, and abort', () => {
  const scope = new AbortController()
  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  try {
    const left = new Button(), right = new Button(), events = []
    press(left, scope.signal, () => events.push('L'))
    press(right, scope.signal, () => events.push('R'))
    const down = id => ({ button: 0, pointerId: id })
    const up = id => ({ pointerId: id, clientX: 24, clientY: 24 })
    // Cancelling touchstart would also suppress Safari's audio unlock.
    assert.equal(right.dispatchEvent(new Event('touchstart', {cancelable: true})), true)
    instrument(left, 'pointerdown', down(1))
    instrument(right, 'pointerdown', down(2))
    instrument(left, 'pointercancel', up(1))
    instrument(right, 'pointerup', up(2))
    instrument(right, 'click', { detail: 1 })
    assert.deepEqual(events, ['R'])
    instrument(left, 'pointerup', up(1))
    instrument(left, 'pointerdown', down(3))
    instrument(window, 'blur')
    instrument(left, 'pointerup', up(3))
    instrument(right, 'pointerdown', down(4))
    instrument(right, 'lostpointercapture', up(4))
    instrument(right, 'pointerup', up(4))
    instrument(left, 'click', { detail: 0 })
    instrument(left, 'click', { detail: 1 })
    scope.abort()
    instrument(right, 'click', { detail: 0 })
    assert.deepEqual(events, ['R', 'L'])
    assert.deepEqual(left.captures, [1, 3])
    assert.deepEqual(right.captures, [2, 4])
  } finally {
    delete globalThis.window
    delete globalThis.document
  }
})

test('first touch preserves iOS activation even if the command immediately disables the button', () => {
  const b = new Button(), scope = new AbortController()
  let taps = 0, cancel
  const touch = { pointerType: 'touch', button: 0, pointerId: 1, clientX: 24, clientY: 24 }
  const tap = () => {
    instrument(b, 'pointerdown', touch)
    instrument(b, 'pointerup', touch)
  }
  vi.useFakeTimers()
  vi.stubGlobal('navigator', {userActivation: {isActive: false}})
  try {
    press(b, scope.signal, () => { taps++; b.disabled=true }, fn => { cancel=fn })
    tap()
    assert.equal(b.disabled, false)
    instrument(b, 'click', {detail: 1})
    assert.equal(taps, 1)
    b.disabled = false
    vi.advanceTimersByTime(240)
    assert.equal(taps, 1)
    tap()
    cancel()
    vi.advanceTimersByTime(240)
    assert.equal(taps, 1)
    tap()
    vi.advanceTimersByTime(240)
    instrument(b, 'click', {detail: 1})
    assert.equal(taps, 2)
    b.disabled = false
    tap()
    scope.abort()
    vi.advanceTimersByTime(240)
    assert.equal(taps, 2)
  } finally {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})

test('a zero-position touch release uses the last point of that finger only', () => {
  const b = new Button(), scope = new AbortController()
  b.getBoundingClientRect = () => ({ left: 100, top: 700, right: 144, bottom: 744 })
  let taps = 0
  press(b, scope.signal, () => taps++, () => {})
  const send = (type, pointerId, x, y, pointerType = 'touch') =>
    instrument(b, type, {button: 0, pointerId, pointerType, clientX: x, clientY: y})
  send('pointerdown', 1, 112, 721)
  send('pointerdown', 2, 120, 721)
  send('pointermove', 2, 94, 721)
  send('pointerup', 2, 0, 0)
  assert.equal(taps, 0)
  send('pointerup', 1, 0, 0)
  assert.equal(taps, 1)
  send('pointerup', 1, 0, 0)
  send('pointerdown', 3, 112, 721, 'mouse')
  send('pointerup', 3, 0, 0, 'mouse')
  send('pointerdown', 4, 112, 721)
  send('pointerup', 4, 70, 721)
  assert.equal(taps, 1)
  scope.abort()
})

test('setup revisions leave the shot deadline intact and suspension freezes the remaining time', () => {
  const clock = new Deadline()
  clock.sync('1', cats.TIMEOUT_MS, 100)
  clock.sync('1', cats.TIMEOUT_MS, 2000)
  assert.equal(clock.remaining(2000), 6100)
  clock.pause(3200)
  assert.equal(clock.remaining(30000), 4900)
  assert.equal(clock.expired(30000), false)
  clock.resume(35000)
  assert.equal(clock.expired(39900), true)
  clock.sync('2', cats.TIMEOUT_MS, 39900)
  assert.equal(clock.remaining(39900), 8000)
})

test('journal restores by replay and rejects injected state, stale revisions and unsupported versions', () => {
  const journal = new Journal(pack, 37, 'solo')
  const command = { type: 'input', revision: 0, inputs: [{ height: 2, ready: true }, null] }
  assert.ok(journal.apply(command))
  assert.equal(journal.apply(command), null)
  const data = JSON.parse(journal.encode(810))
  data.state = { score: 90, won: true }
  const restored = Journal.restore(pack, ['solo'], JSON.stringify(data))
  assert.deepEqual(restored.journal.state, journal.state)
  assert.equal(restored.remaining, 810)
  assert.equal(Journal.restore(pack, ['solo'], JSON.stringify({ ...data, version: 2 })), null)
  data.commands.push(command)
  assert.equal(Journal.restore(pack, ['solo'], JSON.stringify(data)), null)
})

test('the theatre starts off the hook and requires a real step before a player-triggered attachment', () => {
  let lesson = moon.initLesson(true)
  const send = input => {
    const next = moon.stepLesson(lesson, { type: 'beat', revision: lesson.revision, input })
    lesson = next.state
    return next.events.map(event => event.type)
  }
  assert.deepEqual(send({ move: 'stay' }), [])
  assert.deepEqual(send({ move: 'down' }), ['move'])
  assert.deepEqual(send({ move: 'stay' }), ['attach'])
  send({ move: 'stay' }); send({ move: 'stay' }); send({ move: 'stay' })
  assert.equal(moon.lessonView(lesson).phase, 'passed')
})

test('the extra courtyard exercise records a low pass under laundry before rescue', () => {
  let lesson = cats.initLesson(true)
  const send = (left, right) => {
    const change = cats.stepLesson(lesson, { type: 'input', revision: lesson.revision,
      inputs: [{ height: left, ready: true }, { height: right, ready: true }] })
    assert.equal(change.status, 'applied')
    lesson = change.state
    return change.events
  }
  const next = () => {
    assert.equal(lesson.phase, 'passed')
    lesson = cats.stepLesson(lesson, { type: 'next', revision: lesson.revision }).state
  }
  send(2, 1); next()
  send(2, 0); next()
  send(2, 1); send(1, 1); send(0, 2); next()
  assert.equal(cats.lessonView(lesson).stage, 'under-blanket')
  assert.ok(send(1, 0).some(event => event.type === 'arc' && !event.high && event.to === 4))
  assert.equal(lesson.phase, 'playing')
  assert.ok(send(2, 1).some(event => event.type === 'window' && event.column === 5))
  next()
  assert.equal(lesson.phase, 'finished')
})

test('mount and repeated dispose release RAF, audio, input and the stage', () => {
  class Element extends Button {
    children = []
    attributes = new Map()
    append(...items) { this.children.push(...items); items.forEach(child => { child.parent = this }) }
    setAttribute(key, value) { this.attributes.set(key, value) }
    remove() { this.parent.children = this.parent.children.filter(child => child !== this) }
  }
  const root = new Element(), document = new EventTarget(), window = new EventTarget()
  document.createElement = () => new Element()
  const callbacks = new Map()
  let frames = 0, disposed = 0, closed = 0, suspended = 0, moves = 0
  const storage = new Map()
  Object.assign(globalThis, { document, window,
    matchMedia: () => Object.assign(new EventTarget(), { matches: true }),
    requestAnimationFrame: fn => { callbacks.set(++frames, fn); return frames },
    cancelAnimationFrame: id => callbacks.delete(id),
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    AudioContext: class {
      state = 'running'
      destination = {}
      createGain() { return { connect() {}, gain: { value: 0 } } }
      suspend() { suspended++; this.state = 'suspended'; return Promise.resolve() }
      close() { closed++; return Promise.resolve() }
    }
  })
  try {
    const destroy = play(root, {}, {
      id: 'test', title: line('Игра', 'Game'), place: line('Мастерская', 'Workshop'), modes: [['solo', line('Соло', 'Solo')]],
      core: { init: dragon.init, clean: dragon.cleanInput, step: dragon.step, view: dragon.publicView },
      startLesson: dragon.initLesson, lessonView: dragon.lessonView, stepLesson: dragon.stepLesson,
      scene: () => ({ available: true, duration: () => 0, draw() {}, dispose: () => { disposed++ } }),
      info: () => ({ score: '0', goal: line('Цель', 'Goal'), hint: line('Ход', 'Move') }), describe: () => '',
      controls: ctx => { ctx.keys(() => { moves++; return true }); return () => {} },
      clock: () => null, tick: () => null
    })
    instrument(window, 'keydown', { key: 'f' })
    instrument(window, 'blur')
    assert.equal(suspended, 1)
    assert.equal(callbacks.size, 1)
    assert.equal(root.children.length, 1)
    destroy(); destroy()
    instrument(window, 'keydown', { key: 'f' })
    assert.equal(moves, 1)
    assert.equal(disposed, 1)
    assert.equal(closed, 1)
    assert.equal(callbacks.size, 0)
    assert.equal(root.children.length, 0)
    assert.equal(storage.size, 0)
  } finally {
    for (const key of ['document', 'window', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'AudioContext']) delete globalThis[key]
  }
})
