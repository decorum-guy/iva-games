import { useSyncExternalStore } from 'react'
import { cameraSides, defaultCameraSide, type CameraSide } from './camera-geometry'
import './camera.css'

const key = 'iva-chess.camera-side.v1'
const changed = 'iva-chess-camera-changed'
let fallback = defaultCameraSide

function snapshot(): CameraSide {
  try {
    const saved = window.localStorage.getItem(key)
    return cameraSides.find(side => side === saved) ?? fallback
  } catch { return fallback }
}
function subscribe(update: () => void) {
  const storage = (event: StorageEvent) => { if (!event.key || event.key === key) update() }
  window.addEventListener(changed, update)
  window.addEventListener('storage', storage)
  return () => { window.removeEventListener(changed, update); window.removeEventListener('storage', storage) }
}
export function useChessCameraSide() {
  return useSyncExternalStore(subscribe, snapshot, () => defaultCameraSide)
}
function choose(side: CameraSide) {
  fallback = side
  try { window.localStorage.setItem(key, side) } catch { /* Still available for this page. */ }
  window.dispatchEvent(new Event(changed))
}

export function ChessCameraControl({ ru }: { ru: boolean }) {
  const side = useChessCameraSide()
  const label = ru ? 'Ракурс доски' : 'Board angle'
  const names = ru ? ['Прямо', 'Чуть справа', 'Ещё правее'] : ['Straight on', 'Slightly right', 'Further right']
  return <label className="chess-camera-choice" title={label}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="14" r="3.1"/>
    </svg>
    <select aria-label={label} value={side} onChange={event => choose(event.target.value as CameraSide)}>
      {cameraSides.map((value, i) => <option key={value} value={value}>{names[i]}</option>)}
    </select>
    <svg className="chess-camera-chevron" viewBox="0 0 10 8" aria-hidden="true"><path d="m2 2 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3"/></svg>
  </label>
}
