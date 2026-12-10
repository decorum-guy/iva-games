export type Palette = {
  light: string; dark: string; fog: string; fogLight: string; frame: string; rim: string
  white: string; black: string; whiteTrim: string; blackTrim: string
  signal: string; target: string; danger: string; key: string; fill: string
  facets: number; profile: 'watchtower' | 'chamfer' | 'crystal' | 'obelisk'
  inlay?: string
  sculptures?: string
  roughness: number
}
export type PieceStyle = { color: string; trim: string }
export type TableTheme = { id: string; palette: Palette; notes: readonly number[]; timbre: OscillatorType }
