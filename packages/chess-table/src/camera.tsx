import { useLayoutEffect, useSyncExternalStore } from 'react'
import type { OrthographicCamera } from 'three'
import { cameraSides, cameraYaw, defaultCameraSide, fitChessOrbit, type CameraFraming, type CameraSide } from './camera-geometry'
import './camera.css'

let currentSide = defaultCameraSide
const listeners = new Set<() => void>()

function choose(side: CameraSide) {
  if (side === currentSide) return
  currentSide = side
  for (const listener of listeners) listener()
}
function subscribe(update: () => void) {
  listeners.add(update)
  return () => { listeners.delete(update) }
}
export function useChessCameraSide() {
  return useSyncExternalStore(subscribe, () => currentSide, () => defaultCameraSide)
}
export type ViewOptions = CameraFraming & { reduced?: boolean }

/** Per-canvas orbit. Only camera frames are invalidated, so a change of view
 * never rebuilds the scene or cancels an ongoing piece movement. */
export function createChessCameraOrbit(camera: OrthographicCamera, invalidate: () => void) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  let angle = cameraYaw(currentSide), velocity = 0
  let width = 0, height = 0, options: ViewOptions = {}
  let moving = false, previousTime = 0

  function settle() {
    moving = false
    angle = cameraYaw(currentSide)
    velocity = 0
  }
  function apply() { fitChessOrbit(camera, width, height, angle, options) }
  function advance(now: number) {
    if (!moving) return
    // Exact critically damped response. A second choice retains the current
    // position and velocity. Bound a stalled frame so the whole turn stays visible.
    const dt = Math.max(0, Math.min(.064, (now - previousTime) / 1000))
    previousTime = now
    const target = cameraYaw(currentSide), offset = angle - target
    const rate = 19, decay = Math.exp(-rate * dt)
    const tangent = velocity + rate * offset
    angle = target + (offset + tangent * dt) * decay
    velocity = (velocity - rate * tangent * dt) * decay
    if (Math.abs(angle - target) < .00008 && Math.abs(velocity) < .0015) settle()
    else invalidate()
    apply()
  }
  function change() {
    if (!width || !height || options.reduced || preference.matches || document.hidden) {
      settle()
      apply()
      invalidate()
    } else if (!moving && angle !== cameraYaw(currentSide)) {
      previousTime = performance.now()
      moving = true
      invalidate()
    }
  }
  const unsubscribe = subscribe(change)
  preference.addEventListener('change', change)
  document.addEventListener('visibilitychange', change)
  return {
    advance,
    fit(w: number, h: number, framing: ViewOptions = {}) {
      width = w
      height = h
      options = framing
      if (options.reduced || preference.matches) settle()
      apply()
    },
    dispose() {
      preference.removeEventListener('change', change)
      document.removeEventListener('visibilitychange', change)
      unsubscribe()
    },
  }
}

/** The standalone Three.js boards draw only when their scene or camera changes. */
export function connectChessCamera(camera: OrthographicCamera, redraw: () => void) {
  let frame = 0
  const orbit = createChessCameraOrbit(camera, () => {
    if (!frame) frame = requestAnimationFrame(now => {
      frame = 0
      orbit.advance(now)
      redraw()
    })
  })
  return {
    fit: orbit.fit,
    dispose() { cancelAnimationFrame(frame); orbit.dispose() },
  }
}

/** A fresh home screen, match or lesson opens like the catalogue. Moves keep the player's choice. */
export function useChessCameraOpening(screen: string | boolean | undefined) {
  useLayoutEffect(() => { choose(defaultCameraSide) }, [screen])
}

export function ChessCameraControl({ ru, onChoose }: { ru: boolean; onChoose?: () => void }) {
  const side = useChessCameraSide()
  const label = ru ? 'Ракурс доски' : 'Board angle'
  const names = ru ? ['Прямо', 'Чуть справа', 'Ещё правее'] : ['Straight on', 'Slightly right', 'Further right']
  return <label className="chess-camera-choice" title={label}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="14" r="3.1"/>
    </svg>
    <select aria-label={label} value={side} onChange={event => { onChoose?.(); choose(event.target.value as CameraSide) }}>
      {cameraSides.map((value, i) => <option key={value} value={value}>{names[i]}</option>)}
    </select>
    <svg className="chess-camera-chevron" viewBox="0 0 10 8" aria-hidden="true"><path d="m2 2 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3"/></svg>
  </label>
}
