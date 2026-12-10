import type { TableTheme } from '@iva-games/chess-table/theme'
import type { Game } from './types'
export const titles = { market: ['Биржа','Market'], seam: ['Шов','Seam'], impostor: ['Самозванец','Impostor'] } as const
export const pitches = {
  market: ['Взятия повышают цену фигур. Удержите перевес в 8 очков или поставьте мат.',
    'Captures raise the price of pieces. Hold an eight-point lead or deliver checkmate.'],
  seam: ['Ход пешки соединяет края одного ряда. Проведите ладью или ферзя в обход защиты.',
    'A pawn move joins the ends of one rank. Send a rook or queen around the defence.'],
  impostor: ['Завербуйте чужого коня или слона. Подготовьте клетку под защитой и переманите его в нужный момент.',
    'Recruit an enemy knight or bishop. Prepare a guarded square and bring your agent across.'],
} as const
export const themes: Record<Game, TableTheme> = {
  market: { id: 'market', notes: [196, 392, 659.25, 783.99], timbre: 'sine',
    palette: { light: '#c4b995', dark: '#5e7568', frame: '#253e33', rim: '#ead89e',
      fog: '#314b40', fogLight: '#52665a', white: '#f1daa2', black: '#24483d',
      whiteTrim: '#e8b05d', blackTrim: '#9ed4ae', signal: '#e8c278', target: '#ffcf68',
      danger: '#ff9e84', key: '#fff2d6', fill: '#abbcb2', facets: 40, profile: 'watchtower', roughness: .34 } },
  seam: { id: 'seam', notes: [164.81, 246.94, 369.99, 493.88], timbre: 'triangle',
    palette: { light: '#c3c0c9', dark: '#746c8e', frame: '#343047', rim: '#e3d2ee',
      fog: '#51485f', fogLight: '#6e627e', white: '#f2e7ce', black: '#332951',
      whiteTrim: '#e8bc77', blackTrim: '#beabdc', signal: '#e8b678', target: '#ffe295',
      danger: '#ffb1b1', key: '#fff4ea', fill: '#bac1e2', facets: 36, profile: 'crystal', roughness: .46 } },
  impostor: { id: 'impostor', notes: [146.83, 293.66, 207.65, 440], timbre: 'sine',
    palette: { light: '#c6b4aa', dark: '#856d77', frame: '#392732', rim: '#edc7ac',
      fog: '#442f42', fogLight: '#684f5e', white: '#ebd6c6', black: '#412838',
      whiteTrim: '#d49e80', blackTrim: '#cc9bbe', signal: '#e5b29f', target: '#f3d37e',
      danger: '#ffaaa0', key: '#ffeade', fill: '#d4c0db', facets: 42, profile: 'obelisk', roughness: .48 } },
}
