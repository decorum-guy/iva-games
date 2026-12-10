import { useLayoutEffect, useSyncExternalStore } from 'react'
import { cameraSides, defaultCameraSide, type CameraSide } from './camera-geometry'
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
