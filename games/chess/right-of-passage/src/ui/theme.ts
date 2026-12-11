import sculptures from '../../art/pieces.glb?url'
import { file, rank } from '@chess-2/engine-sdk/geometry'
import type { TableTheme } from '@iva-games/chess-table/theme'
import { gates, reserveGate } from '../core/rules'

export const theme: TableTheme = {
  id: 'right-of-passage',
  palette: {
    sculptures: { url: sculptures, units: 'squares' },
    light: '#d9d0b4',
    dark: '#71857e',
    fog: '#354d53',
    fogLight: '#7f9895',
    frame: '#182b30',
    rim: '#aa9373',
    inlay: '#76867a',
    white: '#f5e6bf',
    black: '#374e58',
    whiteTrim: '#ad8752',
    blackTrim: '#b2c3b0',
    signal: '#9cf0d1',
    target: '#ffe2a2',
    targetEdge: '#132932',
    danger: '#ffac87',
    key: '#f4e3c3',
    fill: '#93bac6',
    profile: 'chamfer',
    facets: 32,
    roughness: .55,
  },
  notes: [146.83, 220, 293.66, 440],
  timbre: 'triangle',
}

/** Border lamps and painted lane marks sit at the edge, clear of the pieces. */
export function drawFrame(ctx: CanvasRenderingContext2D, tile: number, edge: number,
  reserve?: 'open' | 'closed') {
  const size = 8 * tile
  ctx.save()
  ctx.lineWidth = tile * .012
  ctx.strokeStyle = '#78918a'
  ctx.strokeRect(edge * .23, edge * .23, size + edge * 1.54, size + edge * 1.54)
  for (const side of ['white', 'black'] as const) {
    for (const at of gates[side]) {
      const x = edge + (file(at) + .5) * tile
      const north = rank(at) === 7
      const wall = north ? edge : edge + size
      const inside = north ? 1 : -1
      const width = tile * .76
      ctx.fillStyle = '#132933'
      ctx.fillRect(x - width / 2, wall - tile * .075, width, tile * .15)
      ctx.fillStyle = side === 'white' ? '#9cf0d1' : '#f1bb79'
      ctx.fillRect(x - width / 2, wall - tile * .022, width, tile * .044)
      for (const offset of [-.25, 0, .25]) {
        ctx.fillRect(x + tile * (offset - .02), wall + inside * tile * .075, tile * .04, tile * .09 * inside)
      }
    }
  }
  if (reserve) for (const side of ['white', 'black'] as const) {
    const at = reserveGate[side], x = edge + file(at) * tile, y = edge + (7 - rank(at)) * tile
    ctx.strokeStyle = reserve === 'closed' ? '#293f3c' : side === 'white' ? '#bcffe4' : '#ffd28c'
    ctx.lineWidth = tile * (reserve === 'closed' ? .016 : .029)
    ctx.setLineDash(reserve === 'closed' ? [tile * .10, tile * .09] : [])
    ctx.strokeRect(x + tile * .08, y + tile * .08, tile * .84, tile * .84)
  }
  ctx.restore()
}
