import type { SculptureFactory, TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id: 'doubles',
  palette: {
    light: '#d8d8ae', dark: '#7fa38b', fog: '#456958', fogLight: '#9da78c', frame: '#173e38', rim: '#d6c18b',
    white: '#fff3ce', black: '#185a50', whiteTrim: '#aa7942', blackTrim: '#c4b878', signal: '#e5c581',
    target: '#fcdda1', targetEdge: '#243c33', danger: '#c95137', key: '#fff4da', fill: '#c8e4de',
    facets: 36, profile: 'obelisk', roughness: .40,
  },
  notes: [196.0, 246.94, 392, 493.88], timbre: 'sine',
}
let models: Promise<SculptureFactory> | undefined
export function loadSculptures() { return models ??= import('./figures').then(module => module.sculpture) }
