import { createSearchHandler } from '@chess-2/engine-sdk'
import { choose, engineVersion, presets, presetVersion } from './engine'
import { actor, validView } from './rules'
import { opposite } from '@chess-2/engine-sdk/geometry'
import type { Game, View } from './types'

function handler(game: Game) {
  return createSearchHandler({
    rulesVersion: game + '-v1', engineVersion, presetVersion,
    getPreset: id => presets[id - 1],
    decodeState(raw): View {
      if (!validView(raw) || raw.special.game !== game || 'repetitions' in raw) throw Error('invalid view')
      const d = raw.special, other = opposite(actor(raw))
      if (d.game === 'impostor' && (raw.publicCounts || (!raw.result && !d.revealed[other] && d.picks[other] !== null))) throw Error('private')
      return raw
    },
    search: (state, preset) => choose(state, preset.id),
  })
}
self.onmessage = event => {
  const game = event.data?.publicState?.special?.game
  if (game === 'market' || game === 'seam' || game === 'impostor') self.postMessage(handler(game)(event.data))
}
