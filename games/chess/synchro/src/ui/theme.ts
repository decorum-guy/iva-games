import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'
export const theme: TableTheme = {
  id: 'synchro',
  palette: {
    inlay: '#b78455',
    sculptures: { url: sculptures, units: 'squares' },
    reflectionIntensity: .46, shadowIntensity: .68,
    light: '#827169', dark: '#5d4e54', fog: '#423c38', fogLight: '#5d554c',
    frame: '#3b2b2c', rim: '#e3cfb4', white: '#e5c494', black: '#69403a',
    whiteTrim: '#f4ac41', blackTrim: '#82c8da', signal: '#eeba69', target: '#ffcb63',
    danger: '#ff9879', key: '#e8d2ba', fill: '#a1aaa9', facets: 12, profile: 'chamfer', roughness: .4,
  },
  notes: [123.47, 369.99, 277.18, 739.99], timbre: 'triangle',
}
