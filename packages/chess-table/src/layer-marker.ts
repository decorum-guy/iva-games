export type LayerMarker = 'moon' | 'anchor' | 'both'

const crescent = 'M17 3.8A8.8 8.8 0 1 0 21 18a9 9 0 0 1-4-14.2Z'
const hook = 'M12 8v12M8 10.4h8M3.3 14.8C4 18.4 7.3 20.2 12 21c4.7-.8 8-2.6 8.7-6.2M3 17.7l.3-3.6 3.3 1.4m11 .1 3.2-1.5.3 3.6'
const stamps = new Map<LayerMarker, HTMLCanvasElement>()
const urls = new Map<LayerMarker, string>()

export function layerMarkerWidth(marker: LayerMarker) {
  return marker === 'both' ? 45 : 25
}

// Paint directly to pixels. Safari can display the SVG as a CSS image but
// may upload a transparent texture when the same SVG is used for a WebGL sprite.
export function layerMarkerCanvas(marker: LayerMarker) {
  const cached = stamps.get(marker)
  if (cached) return cached
  const width = layerMarkerWidth(marker)
  const canvas = document.createElement('canvas')
  canvas.width = width * 10
  canvas.height = 240
  const ctx = canvas.getContext('2d')!
  ctx.scale(10, 10)
  ctx.beginPath()
  ctx.roundRect(.7, .7, width - 1.4, 22.6, 5)
  ctx.fillStyle = '#1c3135'
  ctx.strokeStyle = '#dfd5ab'
  ctx.lineWidth = 1.4
  ctx.fill()
  ctx.stroke()
  if (marker !== 'anchor') {
    ctx.fillStyle = '#fff1ba'
    ctx.fill(new Path2D(crescent))
  }
  if (marker !== 'moon') {
    if (marker === 'both') ctx.translate(20, 0)
    ctx.strokeStyle = '#f4f4e8'
    ctx.lineWidth = 2.1
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.arc(12, 5.6, 2, 0, Math.PI * 2)
    ctx.stroke()
    ctx.stroke(new Path2D(hook))
  }
  stamps.set(marker, canvas)
  return canvas
}

export function layerMarkerUrl(marker: LayerMarker) {
  const cached = urls.get(marker)
  if (cached) return cached
  const url = layerMarkerCanvas(marker).toDataURL('image/png')
  urls.set(marker, url)
  return url
}
