import { choose } from './engine.ts'
import type { State } from './echo.ts'
self.onmessage = (event: MessageEvent<{ state: State; level: number }>) =>
  self.postMessage(choose(event.data.state, event.data.level))
