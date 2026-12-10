/** The same opaque, dual-tone artwork is used on the 2D board and unlit 3D planes. */
export type MarkerKind = 'move' | 'capture' | 'selected' | 'source' | 'destination' | 'source-flag'
export type Guidance = { from: number; to: number }
const canvases = new Map<MarkerKind, HTMLCanvasElement>()
const images = new Map<MarkerKind, string>()
const ink = '#082c42',
  paper = '#fffdf1',
  cyan = '#00bbc5',
  coral = '#c44827'
export function markerKind(
  cell: number,
  selected: number | null,
  targets: number[],
  occupied: boolean,
  guidance?: Guidance,
): MarkerKind | undefined {
  if (guidance?.from === cell) return 'source'
  if (guidance?.to === cell) return 'destination'
  if (selected === cell) return 'selected'
  if (targets.includes(cell)) return occupied ? 'capture' : 'move'
}
export function markerCanvas(kind: MarkerKind): HTMLCanvasElement {
  const cached = canvases.get(kind)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const disc = (x: number, y: number, radius: number, fill: string) => {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (kind === 'source-flag') {
    disc(64, 64, 60, paper)
    disc(64, 64, 50, ink)
    ctx.font = 'bold 80px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = paper
    ctx.fillText('1', 64, 67)
  } else if (kind === 'move') {
    disc(64, 64, 25, ink)
    disc(64, 64, 16, paper)
  } else {
    const corners = kind === 'capture' || kind === 'destination'
    ctx.beginPath()
    if (corners) {
      for (const [x, y, sx, sy] of [
        [16, 16, 1, 1],
        [112, 16, -1, 1],
        [112, 112, -1, -1],
        [16, 112, 1, -1],
      ]) {
        ctx.moveTo(x + sx * 30, y)
        ctx.lineTo(x, y)
        ctx.lineTo(x, y + sy * 30)
      }
    } else ctx.rect(16, 16, 96, 96)
    for (const [color, width] of [
      [paper, 31],
      [ink, 21],
      [corners ? coral : cyan, 9],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.stroke()
    }
    if (kind === 'source' || kind === 'destination') {
      // A numbered corner remains visible around tall figures and at phone scale.
      const x = kind === 'source' ? 23 : 105,
        y = 105
      disc(x, y, 20, paper)
      disc(x, y, 17, ink)
      ctx.font = 'bold 25px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = paper
      ctx.fillText(kind === 'source' ? '1' : '2', x, y + 1)
    }
  }
  canvases.set(kind, canvas)
  return canvas
}
export function markerImage(kind: MarkerKind): string {
  if (!images.has(kind)) images.set(kind, markerCanvas(kind).toDataURL())
  return images.get(kind)!
}
