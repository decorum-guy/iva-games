import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'
export const theme: TableTheme = {
  id: 'umbra',
  palette: {
    sculptures,
    inlay: '#ac8064',
    light: '#c6c1ac',
    dark: '#788979',
    fog: '#27404a',
    fogLight: '#455b61',
    frame: '#2d4039',
    rim: '#ded3b6',
    white: '#eee4c6',
    black: '#254647',
    whiteTrim: '#c7ac75',
    blackTrim: '#85bdba',
    signal: '#abd8ce',
    target: '#f1cf82',
    danger: '#ffb49a',
    key: '#fff0cc',
    fill: '#b1d5e0',
    facets: 40,
    profile: 'obelisk',
    roughness: 0.48,
  },
  notes: [123.47, 185, 246.94, 369.99],
  timbre: 'triangle',
}
