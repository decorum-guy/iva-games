import type { SculptureFactory, TableTheme } from '@iva-games/chess-table/theme'

export const theme: TableTheme = {
  id:'borrowed-strike',
  palette: {
    light:'#cbdae2', dark:'#6a91a8', fog:'#344e69', fogLight:'#93b0c1', frame:'#24344e', rim:'#c1d9e7',
    white:'#f0f3f6', black:'#303e64', whiteTrim:'#5387a1', blackTrim:'#adc2dc',
    signal:'#ffbc73', target:'#ffd594', targetEdge:'#293d52', danger:'#ff7960', key:'#fff5de', fill:'#b7dafa',
    facets:32, profile:'obelisk', roughness:.37,
  },
  notes:[164.81,329.63,493.88,659.26], timbre:'triangle',
}
let models: Promise<SculptureFactory> | undefined
export function loadSculptures() { return models ??= import('./figures').then(module => module.sculpture) }
