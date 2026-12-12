export type Palette = {
  light: string; dark: string; fog: string; fogLight: string; frame: string; rim: string
  white: string; black: string; whiteTrim: string; blackTrim: string
  signal: string; target: string; targetEdge?: string; danger: string; key: string; fill: string
  facets: number; profile: 'watchtower' | 'chamfer' | 'crystal' | 'obelisk'
  inlay?: string
  boardTint?: string
  reflectionIntensity?: number
  shadowIntensity?: number
  shadowMaterials?: Readonly<Record<string, string>>
  sculptedPortraits?: boolean
  sculptures?: string | {
    url: string
    units: 'squares'
    exposure?: number
    outline?: { kind: number; white: string; black: string }
  }
  roughness: number
}
export type PieceStyle = { color: string; trim: string }
export type TableTheme = { id: string; palette: Palette; notes: readonly number[]; timbre: OscillatorType }

export type SculptureFactory = (kind: number, white: boolean, style: Palette) => import('three').Group

export type Surface = 'body' | 'metal' | 'accent' | 'inset'
export type SurfacePalette<T> = Record<Surface,T> & Record<string,T>
export type BoardArt = {
  name: string; url: string; white: SurfacePalette<string>; black: SurfacePalette<string>
  cabinet: SurfacePalette<string>; roughness: SurfacePalette<number>; metalness: number; frontFacing?: boolean
  drawFrame(ctx: CanvasRenderingContext2D, tile: number, edge: number, row?: number | null): void
}
