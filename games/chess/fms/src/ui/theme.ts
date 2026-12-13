import sculptures from '../../art/pieces.glb?url'
import { file, rank } from '@chess-2/engine-sdk/geometry'
import type { TableTheme } from '@iva-games/chess-table/theme'
import { sites } from '../core/rules'

export const theme: TableTheme = {
  id: 'fms',
  palette: {
    sculptures: { url: sculptures, units: 'squares', exposure: .83 },
    reflectionIntensity: .39,
    light: '#bdb398', dark: '#708975', fog: '#354d49', fogLight: '#7d9384',
    frame: '#243c33', rim: '#e5c692', inlay: '#a27a43',
    white: '#f0dfc2', black: '#244942', whiteTrim: '#cba75d', blackTrim: '#d3ab64',
    signal: '#33baa1', target: '#ffce67', targetEdge: '#302314', danger: '#cf4338',
    key: '#f4e3c9', fill: '#a1b6bb', profile: 'chamfer', facets: 40, roughness: .48,
  },
  notes: [196, 293.66, 392, 493.88],
  timbre: 'triangle',
}

// Keep the seal outside the base and clear of the 3D destination brackets.
export function drawBadge(ctx: CanvasRenderingContext2D, tag: string) {
  ctx.translate(.36, .068)
  ctx.beginPath()
  ctx.arc(0, 0, .13, 0, 2 * Math.PI)
  ctx.fillStyle = '#0a3024'
  ctx.fill()
  ctx.strokeStyle = ctx.fillStyle = '#fff3ce'
  ctx.lineWidth = .013
  ctx.stroke()
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.lineWidth = .031
  ctx.beginPath()
  if (tag === '↔') {
    ctx.moveTo(-.091, 0); ctx.lineTo(.091, 0)
    for (const side of [-1, 1]) {
      ctx.moveTo(side * .044, -.054); ctx.lineTo(side * .091, 0); ctx.lineTo(side * .044, .054)
    }
    ctx.stroke()
  } else if (tag === '…') {
    for (const x of [-.074, 0, .074]) {
      ctx.beginPath(); ctx.arc(x, 0, .023, 0, 2 * Math.PI); ctx.fill()
    }
  } else if (tag === '✓') {
    ctx.moveTo(-.075, 0); ctx.lineTo(-.021, .055); ctx.lineTo(.075, -.056); ctx.stroke()
  } else if (tag === '★') {
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5, r = i % 2 ? .05 : .109
      ctx.lineTo(Math.sin(angle) * r, -Math.cos(angle) * r)
    }
    ctx.fill()
  }
}

// Gilt ruling, corner pins and paired ivory/green office plates.
export function drawFrame(ctx: CanvasRenderingContext2D, tile: number, edge: number) {
  ctx.save()
  ctx.scale(tile,tile)
  const e = edge / tile
  ctx.lineWidth = .013
  ctx.strokeStyle = '#d2b37e'
  for (const margin of [.065, e - .045]) {
    const inset = e - margin
    ctx.strokeRect(inset, inset, 8 + margin * 2, 8 + margin * 2)
  }
  ctx.fillStyle = '#dfba7c'
  for (const x of [e/2,8+e*1.5]) for (const y of [e/2,8+e*1.5]) {
    ctx.beginPath()
    ctx.arc(x,y,.067,0,Math.PI*2)
    ctx.fill()
    ctx.fillRect(x-.1,y-.009,.2,.018)
    ctx.fillRect(x-.009,y-.1,.018,.2)
  }
  for (const side of ['white','black'] as const) {
    for (const at of sites[side]) {
      const x = e + file(at), y = e + 7 - rank(at)
      ctx.fillStyle = side === 'white' ? '#fff1cb' : '#173e33'
      ctx.strokeStyle = side === 'white' ? '#253f35' : '#fff1cb'
      ctx.lineWidth = .022
      ctx.fillRect(x+.27,y+.045,.46,.115)
      ctx.strokeRect(x+.27,y+.045,.46,.115)
      ctx.strokeRect(x+.058,y+.058,.884,.884)
    }
  }
  ctx.restore()
}
