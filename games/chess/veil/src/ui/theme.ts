import type { TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id: 'veil',
  palette: {
    light: '#a2b9ba', dark: '#4f7782', fog: '#213844', fogLight: '#2c4955',
    frame: '#182b37', rim: '#93afba', white: '#e8e1cd', black: '#243c54',
    whiteTrim: '#cda36a', blackTrim: '#82c6c5', signal: '#9cddd7', target: '#ffe2a1',
    danger: '#ff9c81', key: '#fff2db', fill: '#8ebbe2', facets: 28, profile: 'watchtower', roughness: .36,
  },
  notes: [98, 196, 293.66, 440], timbre: 'sine',
}
