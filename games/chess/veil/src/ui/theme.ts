import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id: 'veil',
  palette: {
    inlay: '#ac895e',
    sculptures: { url: sculptures, units: 'squares', exposure: 1.0 },
    reflectionIntensity: .34, shadowIntensity: .69,
    light: '#607a76', dark: '#3e595d', fog: '#213844', fogLight: '#2c4955',
    frame: '#23383e', rim: '#d6c9ad', white: '#e8e1cd', black: '#38536b',
    whiteTrim: '#cda36a', blackTrim: '#82c6c5', signal: '#9cddd7', target: '#ffe2a1',
    danger: '#ff9c81', key: '#fff2db', fill: '#8ebbe2', facets: 28, profile: 'watchtower', roughness: .42,
  },
  notes: [98, 196, 293.66, 440], timbre: 'sine',
}
