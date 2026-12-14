import type { Snapshot } from './stage'
import { forecast, guide, head } from '../core/city'
import { coordinate } from '../core/board'
import { contacts, arc, clamp, foldAt, hotelHeight, mix, ramp } from './motion'
import { ink, pi } from './kit'
import { obstruction } from './sightline'
import type { ScreenPoint } from './camera'

type Project = (tile: number, height?: number, dx?: number, dz?: number) => ScreenPoint
type Context = CanvasRenderingContext2D

function glint(ctx: Context, { x, y }: ScreenPoint, size: number, tint = '#fff4bd') {
  if (size < 0.6) return
  const bloom = ctx.createRadialGradient(x, y, 0, x, y, size)
  bloom.addColorStop(0, '#fff')
  bloom.addColorStop(0.23, tint + 'eb')
  bloom.addColorStop(1, tint + '00')
  ctx.fillStyle = bloom
  ctx.fillRect(x - size, y - size, size * 2, size * 2)
  ctx.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = i * pi / 8
    const l = size * (i % 2 ? 0.142 : i % 4 ? 0.42 : 0.92)
    ctx.lineTo(x + l * Math.sin(a), y + l * Math.cos(a))
  }
  ctx.closePath()
  ctx.fillStyle = '#fffef3'
  ctx.fill()
}

function souvenir(ctx: Context, x: number, y: number, owner: number, amount: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.shadowColor = '#47211456'
  ctx.shadowOffsetY = 3
  ctx.shadowBlur = 7
  ctx.beginPath()
  ctx.roundRect(-26, -14, 52, 28, 14)
  ctx.fillStyle = ink[owner]
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff6cf'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(-11, 0, 9.5, 0, pi*2)
  ctx.fillStyle = '#ffc13f'
  ctx.fill()
  ctx.strokeStyle = '#ffe187'
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.font = '900 13px "Manrope Variable", sans-serif'
  ctx.fillStyle = '#a65323'
  ctx.fillText('✦', -11, 4)
  ctx.font = '850 17px "Manrope Variable", sans-serif'
  ctx.fillStyle = '#fff6db'
  ctx.fillText('+' + amount, 10.5, 5)
  ctx.restore()
}

// Compositing over the same camera keeps these glints on the actual shutter,
// even as the lens lowers. The values in flight are the public deal split.
export function exposure(canvas: HTMLCanvasElement, project: Project, state: Snapshot) {
  const { time, path, offers, city, reduced } = state
  // Keep the small receipt and glint overlay on the software path. In
  // Chromium/D3D11 the first non-empty accelerated 2D composite stalled
  // the 3D canvas for ~200 ms even with a fully primed sound bank.
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || path.length !== 3 || time < 0) return
  const w = canvas.clientWidth, h = canvas.clientHeight
  const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3_200_000 / (w*h)))
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const scale = clamp(Math.min(w/810, h/571)) * 0.4 + 0.659
  const shown = contacts.filter((ms) => ms <= time).length
  if (shown === 0) return
  const active = path.slice(0, shown)
  const { items } = forecast(city, active, offers)
  const step = shown - 1
  const tile = path[step], centre = project(tile)
  const elapsed = time - contacts[step]
  if (!reduced) {
    for (const hotel of city.hotels) {
      const row = items.find((a) => a.source === 'hotel' && a.tile === hotel.tile)
      if (!row || row.reason !== 'view') continue
      for (let i = 0; i < 3; i++) {
        const height = hotelHeight(hotel) - (hotel.floors === 2 && i === 1 ? 0.543 : 0.236)
        const delay = time - contacts[row.step] - i * 95 - 246
        glint(ctx, project(row.tile, height, (i - 1) * 0.143, 0.458), arc(delay / 148) * scale * 28)
      }
    }
  }
  const drivers = guide(city)
  const deals = offers.filter((o) => o.tile === tile)
  const hit = city.hotels.find((a) => a.tile === tile)
  if (deals.length) {
    const corner = hit ? 0.396 : 0.274
    if (!reduced) deals.forEach((bid, i) => {
      const origin = project(tile, 0.216, i === 1 ? -corner : corner, (i === 2 ? -corner : corner) + 0.122)
      glint(ctx, origin, scale * 52 * arc(elapsed / 254))
    })
    const shares = [{ i: drivers, v: deals.reduce((a,b) => a+b.tip,0) }, ...deals.map((o) => ({ i:o.owner, v:5-o.tip }))]
    const air = ramp(elapsed, 0, 493)
    const display = reduced ? 1 : ramp(elapsed, 0, 125) * (1 - ramp(elapsed, 1060, 1420))
    if (display > 0) {
      ctx.globalAlpha = elapsed > 1430 ? 0 : display
      shares.forEach((s, j) => {
        const x = (j - (shares.length - 1) / 2) * 58 * scale * (reduced ? 1 : 0.7 + 0.3 * air)
        const y = centre.y + (hit ? 98 : 71) * scale - (reduced ? 0 : arc(air) * 19)
        souvenir(ctx, centre.x + x, y, s.i, s.v, scale * (reduced ? 1 : 0.8 + display*0.2))
      })
      ctx.globalAlpha = 1
    }
  }
  if (hit && elapsed < 1580) {
    const window = reduced ? 1 : 1 - ramp(elapsed, 1340, 1580)
    const height = mix(hotelHeight(hit), 0.065, foldAt(step,time,reduced))
    const impact = project(tile,height)
    const crowded = state.lens === 'island' && city.hotels.some((h) => obstruction(h,tile) > 0)
    const was = project(path[step - 1] ?? head(city))
    const side = centre.x >= was.x ? 1 : -1
    const edge = crowded ? project(tile,height,side*0.3,-side*0.125) : impact
    const x = Math.max(43, Math.min(w - 43, edge.x + side * (crowded ? 78 : 86) * scale))
    const y = Math.max(38,edge.y + (crowded ? -32 : 15) * scale)
    if (!reduced) {
      const spread = ramp(elapsed, 0, 520)
      for (let i = 0; i < 13; i++) {
        const angle = i * 2.4
        const dx = (54 + spread * 69) * Math.sin(angle)
        const dy = (34 + spread * 53) * Math.cos(angle) - arc(spread) * 18
        glint(ctx, { x:impact.x + dx*scale, y:impact.y + dy*scale }, scale * (1 - spread) * (i % 3 ? 9 : 16))
      }
    }
    ctx.save()
    ctx.globalAlpha = window
    if (crowded) {
      ctx.lineCap = 'round'
      for (const outer of [true,false]) {
        ctx.beginPath()
        ctx.moveTo(edge.x,edge.y)
        ctx.lineTo(x,y)
        ctx.strokeStyle = outer ? '#fff7dc' : ink[hit.owner]
        ctx.lineWidth = (outer ? 6 : 3) * scale
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(edge.x,edge.y,(outer ? 6 : 3.75)*scale,0,2*pi)
        ctx.fillStyle = ctx.strokeStyle
        ctx.fill()
      }
    }
    ctx.translate(x,y)
    ctx.rotate(reduced ? 0 : -0.084 + 0.37 * arc(elapsed / 219))
    ctx.scale(scale,scale)
    ctx.beginPath()
    ctx.roundRect(-34,-15,68,30,7)
    ctx.fillStyle = '#fff4d8'
    ctx.strokeStyle = ink[hit.owner]
    ctx.lineWidth = 3
    ctx.fill()
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.fillStyle = ink[hit.owner]
    ctx.font = '900 15px "Unbounded Variable", sans-serif'
    ctx.fillText(coordinate(tile) + '  0',0,5)
    ctx.restore()
  }
  if (!reduced && step === 2 && elapsed > 1390 && elapsed < 1600) {
    const camera = project(tile, 1.282, 0.274, 0.604)
    glint(ctx, camera, scale * 62 * arc((elapsed - 1390) / 210))
  }
}
