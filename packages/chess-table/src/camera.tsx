import { useCallback, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { OrthographicCamera } from 'three'
import {
  cameraHeights, cameraPitch, cameraSides, cameraYaw, defaultCameraHeight, defaultCameraSide, fitChessOrbit,
  type CameraFraming, type CameraHeight, type CameraSide,
} from './camera-geometry'
import { read, write } from './room'
import './camera.css'

type BoardView = '2d' | '3d'

// The WebGL loss event does not bubble and a lost context need not throw.
// Capture it on the board host, including canvases mounted through Suspense.
// Only an explicit choice may replace the preferred view in storage.
export function useBoardView(preferred: BoardView, save: (view: BoardView) => void) {
  const [unavailable, setUnavailable] = useState(false)
  const host = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    const lost = (event: Event) => {
      if (!(event.target instanceof HTMLCanvasElement) || !node.contains(event.target)) return
      event.preventDefault()
      setUnavailable(true)
    }
    node.addEventListener('webglcontextlost', lost, true)
    return () => node.removeEventListener('webglcontextlost', lost, true)
  }, [])
  const view = unavailable ? '2d' : preferred
  function select(next: BoardView) {
    setUnavailable(false)
    if (preferred !== next) save(next)
  }
  return { host, view, select, toggle: () => select(view === '3d' ? '2d' : '3d'), fallback: () => setUnavailable(true) }
}

// All chess variants share one origin. Load before the first canvas is fitted,
// and persist only explicit choices, never the transient turn for Black.
const cameraKey = 'iva.chess.camera.v1'
function savedView() {
  const view = read<{ side?: unknown; height?: unknown }>(cameraKey, {})
  return {
    side: cameraSides.find(value => value === view.side) ?? defaultCameraSide,
    height: cameraHeights.find(value => value === view.height) ?? defaultCameraHeight,
  }
}
let { side: currentSide, height: currentHeight } = savedView()
let memoryOnly = false
const listeners = new Set<() => void>()

function applyView(side: CameraSide, height: CameraHeight) {
  if (side === currentSide && height === currentHeight) return
  currentSide = side
  currentHeight = height
  for (const listener of listeners) listener()
}
function choose(side: CameraSide, height: CameraHeight) {
  memoryOnly = !write(cameraKey, { side, height })
  applyView(side, height)
}
function restoreView() {
  if (memoryOnly) return
  const { side, height } = savedView()
  applyView(side, height)
}
function syncView(event: StorageEvent) {
  if (event.key === cameraKey || event.key === null) restoreView()
}
function subscribe(update: () => void) {
  if (!listeners.size) {
    // Another tab can change the view while this board is in 2D or in the back-forward cache.
    restoreView()
    window.addEventListener('storage', syncView)
    window.addEventListener('pageshow', restoreView)
  }
  listeners.add(update)
  return () => {
    listeners.delete(update)
    if (!listeners.size) {
      window.removeEventListener('storage', syncView)
      window.removeEventListener('pageshow', restoreView)
    }
  }
}
export function useChessCameraSide() {
  return useSyncExternalStore(subscribe, () => currentSide, () => defaultCameraSide)
}
export function useChessCameraHeight() {
  return useSyncExternalStore(subscribe, () => currentHeight, () => defaultCameraHeight)
}
export type ViewOptions = CameraFraming & { reduced?: boolean }

interface Axis { value: number; speed: number; target: number }

/** Exact critically damped step. Changing target preserves both pose and velocity. */
function step(axis: Axis, dt: number) {
  const offset = axis.value - axis.target, rate = 19, decay = Math.exp(-rate * dt)
  const tangent = axis.speed + rate * offset
  axis.value = axis.target + (offset + tangent * dt) * decay
  axis.speed = (axis.speed - rate * tangent * dt) * decay
  if (Math.abs(axis.value - axis.target) < .00008 && Math.abs(axis.speed) < .0015) {
    axis.value = axis.target
    axis.speed = 0
  }
}

/** Per-canvas orbit. A view change only invalidates camera frames. */
export function createChessCameraOrbit(camera: OrthographicCamera, invalidate: () => void) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const side: Axis = {value:0, speed:0, target:0}
  const tilt: Axis = {value:0, speed:0, target:0}
  const turn: Axis = {value:0, speed:0, target:0}
  const axes = [side, tilt, turn]
  let width = 0, height = 0, options: ViewOptions = {}
  let moving = false, previousTime = 0

  function apply() {
    fitChessOrbit(camera, width, height, side.value + turn.value, tilt.value, options)
  }
  function advance(now: number) {
    if (moving) {
      // A stalled frame still shows part of the movement on return.
      const dt = Math.max(0, Math.min(.064, (now - previousTime) / 1000))
      previousTime = now
      for (const axis of axes) step(axis, dt)
      moving = axes.some(axis => axis.value !== axis.target || axis.speed !== 0)
      apply()
      if (moving) invalidate()
    }
    return turn.value
  }
  function target(initial = false) {
    side.target = cameraYaw(currentSide)
    tilt.target = cameraPitch(options.height ?? currentHeight)
    turn.target = options.flipped ? Math.PI : 0
    if (initial || options.reduced || preference.matches || document.hidden) {
      for (const axis of axes) {
        axis.value = axis.target
        axis.speed = 0
      }
      moving = false
    } else if (!moving && axes.some(axis => axis.value !== axis.target)) {
      previousTime = performance.now()
      moving = true
    }
  }
  function change() {
    target()
    apply()
    invalidate()
  }
  const unsubscribe = subscribe(change)
  preference.addEventListener('change', change)
  document.addEventListener('visibilitychange', change)
  return {
    advance,
    fit(w: number, h: number, framing: ViewOptions = {}) {
      const initial = width <= 0 || height <= 0
      width = w
      height = h
      options = framing
      target(initial)
      apply()
      if (moving) invalidate()
      return turn.value
    },
    dispose() {
      preference.removeEventListener('change', change)
      document.removeEventListener('visibilitychange', change)
      unsubscribe()
    },
  }
}

/** Standalone Three.js boards draw on demand. The displayed board turn also
 * lets front-facing sculptures stay aligned with the actual camera. */
export function connectChessCamera(camera: OrthographicCamera, redraw: (turn: number) => void) {
  let frame = 0
  const orbit = createChessCameraOrbit(camera, () => {
    if (!frame) frame = requestAnimationFrame(now => {
      frame = 0
      redraw(orbit.advance(now))
    })
  })
  return {
    fit: orbit.fit,
    dispose() { cancelAnimationFrame(frame); orbit.dispose() },
  }
}

function CameraChoice<T extends string>({axis, label, value, options, names, onChange, children}: {
  axis: string; label: string; value: T; options: readonly T[]; names: readonly string[]
  onChange: (choice: T) => void; children: ReactNode
}) {
  return <label className={'chess-camera-choice chess-camera-' + axis} title={label + ' · ' + names[options.indexOf(value)]}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {children}
    </svg>
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value as T)}>
      {options.map((choice, i) => <option key={choice} value={choice}>{names[i]}</option>)}
    </select>
    <svg className="chess-camera-chevron" viewBox="0 0 10 8" aria-hidden="true"><path d="m2 2 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3"/></svg>
  </label>
}

export function ChessCameraControl({ ru, onChoose }: { ru: boolean; onChoose?: () => void }) {
  const side = useChessCameraSide(), height = useChessCameraHeight()
  return <span className="chess-camera-controls">
    <CameraChoice axis="side" label={ru ? 'Ракурс доски' : 'Board angle'} value={side} options={cameraSides}
      names={ru ? ['Прямо', 'Чуть справа', 'Ещё правее'] : ['Straight on', 'Slightly right', 'Further right']}
      onChange={value => { onChoose?.(); choose(value, height) }}>
      <path d="M3 9h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="14" r="3.1"/>
    </CameraChoice>
    <CameraChoice axis="height" label={ru ? 'Высота камеры' : 'Camera height'} value={height} options={cameraHeights}
      names={ru ? ['Низкая', 'Средняя', 'Высокая'] : ['Low', 'Medium', 'High']}
      onChange={value => { onChoose?.(); choose(side, value) }}>
      <path d="M5 19V5m-3 3 3-3 3 3m-6 8 3 3 3-3M11 19h10"/>
      <path d={'M11 15l9-' + ({low:2,medium:6,high:11}[height])}/>
    </CameraChoice>
  </span>
}
