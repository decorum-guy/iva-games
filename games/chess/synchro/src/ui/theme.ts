import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'
export const theme: TableTheme = {
  id: 'synchro',
  palette: {
    sculptures,
    light: '#b8af97', dark: '#635b59', fog: '#423c38', fogLight: '#5d554c',
    frame: '#372c28', rim: '#9fd1da', white: '#e5c494', black: '#69403a',
    whiteTrim: '#f4ac41', blackTrim: '#82c8da', signal: '#eeba69', target: '#ffcb63',
    danger: '#ff9879', key: '#fff2dd', fill: '#9fbfdd', facets: 12, profile: 'chamfer', roughness: .4,
  },
  notes: [123.47, 369.99, 277.18, 739.99], timbre: 'triangle',
}
