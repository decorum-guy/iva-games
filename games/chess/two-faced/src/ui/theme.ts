import type { SculptureFactory, TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id: 'two-faced',
  palette: {
    light: '#ddc6a9', dark: '#95798e', frame: '#372b40', rim: '#eccea0',
    white: '#fff0d4', whiteTrim: '#c88c54', black: '#543553', blackTrim: '#c18ca5',
    signal: '#eccf9e', target: '#fff59d', targetEdge: '#322137', danger: '#fc867a',
    key: '#fff3da', fill: '#e5c7e9', fog: '#67536c', fogLight: '#b5a2ad',
    facets: 40, profile: 'crystal', roughness: .46,
  },
  notes: [146.83, 293.66, 369.99, 554.37], timbre: 'triangle',
}
let models: Promise<SculptureFactory> | undefined
export function loadSculptures() {
  return models ??= import('./figures').then(module => module.sculpture)
}
