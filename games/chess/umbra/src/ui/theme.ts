import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'
export const theme: TableTheme = {
  id: 'umbra',
  palette: {
    sculptures: { url: sculptures, units: 'squares' },
    inlay: '#ac8064',
    light: '#938d82',
    dark: '#64716b',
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
    key: '#b8aba0',
    fill: '#61747b',
    facets: 40,
    profile: 'obelisk',
    roughness: 0.48,
  },
  notes: [123.47, 185, 246.94, 369.99],
  timbre: 'triangle',
}
