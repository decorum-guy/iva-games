export type Palette = {
  light: string; dark: string; fog: string; fogLight: string; frame: string; rim: string
  white: string; black: string; whiteTrim: string; blackTrim: string
  signal: string; target: string; targetEdge?: string; danger: string; key: string; fill: string
  facets: number; profile: 'watchtower' | 'chamfer' | 'crystal' | 'obelisk'
  roughness: number
}
export type PieceStyle = { color: string; trim: string }
export type TableTheme = { id: string; palette: Palette; notes: readonly number[]; timbre: OscillatorType }

export type SculptureFactory = (kind: number, white: boolean, style: Palette) => import('three').Group
