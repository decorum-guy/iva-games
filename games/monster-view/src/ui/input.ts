import { neighbours } from '../core/board'
const shift: Record<string, number> = { ArrowUp: -5, ArrowDown: 5, ArrowLeft: -1, ArrowRight: 1 }
export function direction(tile: number, key: string) {
  const next = tile + shift[key]
  return neighbours[tile].includes(next) ? next : null
}
export function gameKey(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return false
  if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select'))) return false
  if (e.key === 'Enter' && e.target instanceof Element && e.target.closest('button,a')) return false
  return true
}
