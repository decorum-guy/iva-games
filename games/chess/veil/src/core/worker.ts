import { choose } from './engine'
import type { View } from './veil'
self.onmessage = ({ data }: MessageEvent<{ map: View; level: number; seed: number }>) => {
  self.postMessage(choose(data.map, data.level, data.seed) ?? null)
}
