import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id:'borrowed-strike',
  palette: {
    sculptures: { url: sculptures, units: 'squares', exposure: .92 },
    reflectionIntensity: .46,
    light:'#96aab7', dark:'#4b6c81', fog:'#344e69', fogLight:'#93b0c1', frame:'#24344e', rim:'#c1d9e7',
    white:'#f0f3f6', black:'#303e64', whiteTrim:'#5387a1', blackTrim:'#adc2dc',
    signal:'#ffbc73', target:'#ffd594', targetEdge:'#293d52', danger:'#ff7960', key:'#c1b19c', fill:'#7893ac',
    facets:32, profile:'obelisk', roughness:.37,
  },
  notes:[164.81,329.63,493.88,659.26], timbre:'triangle',
}
