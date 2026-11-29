import { search } from './search'
import type { GameState } from '../core'
self.onmessage = (event: MessageEvent<{ id: string; state: GameState; level: number }>) => {
  try {
    const { id, state, level } = event.data
    self.postMessage({ id, ...search(state, level) })
  } catch {
    self.postMessage({ id: event.data.id, error: true })
  }
}
