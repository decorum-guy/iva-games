import sculptures from '../../art/pieces.glb?url'
import type { TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id: 'doubles',
  palette: {
    sculptures: { url: sculptures, units: 'squares', exposure: .84 },
    reflectionIntensity: .34,
    light: '#b5b69a', dark: '#77947e', fog: '#456958', fogLight: '#9da78c', frame: '#173e38', rim: '#d6c18b',
    white: '#fff3ce', black: '#185a50', whiteTrim: '#aa7942', blackTrim: '#c4b878', signal: '#e5c581',
    target: '#fcdda1', targetEdge: '#243c33', danger: '#c95137', key: '#f5e6ca', fill: '#b6cbc4',
    facets: 36, profile: 'obelisk', roughness: .40,
  },
  notes: [196.0, 246.94, 392, 493.88], timbre: 'sine',
}
