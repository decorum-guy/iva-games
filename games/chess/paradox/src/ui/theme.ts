import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'
export const theme: TableTheme = {
  id: 'paradox',
  palette: {
    inlay: '#ad8a9e',
    sculptures,
    light: '#c7c0c9',
    dark: '#82758a',
    fog: '#3f414f',
    fogLight: '#5a5865',
    frame: '#392c41',
    rim: '#e0cfe3',
    white: '#ede9f5',
    black: '#39315c',
    whiteTrim: '#90dce5',
    blackTrim: '#e8a4c9',
    signal: '#a2e3e3',
    target: '#f4d392',
    danger: '#fc9f9e',
    key: '#fff4ed',
    fill: '#b1c6e8',
    facets: 20,
    profile: 'crystal',
    roughness: 0.31,
  },
  notes: [164.81, 415.3, 622.25, 830.61],
  timbre: 'sine',
}
