import { useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

// A pointer can stay down while a response replaces the command under it.
// A fresh press in the new phase is valid immediately, including with touch.
export function usePhaseInput(phase: string) {
  const press = useRef<string | null>(null)
  return {
    onPointerDownCapture(e: PointerEvent) {
      if (e.isPrimary) press.current = phase
    },
    onPointerCancelCapture() { press.current = null },
    onClickCapture(e: MouseEvent) {
      if (e.detail === 0) return // keyboard or assistive activation
      if (press.current !== phase) {
        e.preventDefault()
        e.stopPropagation()
      }
      press.current = null
    },
    onKeyDownCapture(e: KeyboardEvent) {
      if (e.repeat && (e.key === 'Enter' || e.code === 'Space')) e.preventDefault()
    },
  }
}
