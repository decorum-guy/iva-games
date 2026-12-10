import { choose } from './engine'
import type { State } from './umbra'
self.onmessage = ({ data }: MessageEvent<{ state: State; level: number; seed: number }>) =>
  self.postMessage(choose(data.state, data.level, data.seed) ?? null)
