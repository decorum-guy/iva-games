import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id: 'two-faced',
  palette: {
    sculptures: { url: sculptures, units: 'squares', exposure: .73 },
    light: '#bea897', dark: '#796076', frame: '#372b40', rim: '#eccea0',
    white: '#fff0d4', whiteTrim: '#c88c54', black: '#543553', blackTrim: '#c18ca5',
    signal: '#eccf9e', target: '#fff59d', targetEdge: '#322137', danger: '#fc867a',
    key: '#eed8c7', fill: '#927f93', fog: '#67536c', fogLight: '#b5a2ad',
    facets: 40, profile: 'crystal', roughness: .46,
  },
  notes: [146.83, 293.66, 369.99, 554.37], timbre: 'triangle',
}
