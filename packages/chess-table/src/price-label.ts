import { CanvasTexture, SpriteMaterial, SRGBColorSpace } from 'three'

/** Screen-facing quote on an occupied square. Its ink stays above the figure and the capture brackets. */
export function priceLabel(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = text.length > 2 ? 200 : 158
  canvas.height = 100
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#17392f'
  ctx.strokeStyle = '#f6d893'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.roundRect(3, 3, canvas.width - 6, 94, 24)
  ctx.fill()
  ctx.stroke()
  ctx.font = 'bold 70px system-ui'
  ctx.fillStyle = '#fff5ce'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, canvas.width / 2, 52, canvas.width - 22)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new SpriteMaterial({ map, transparent:true, depthTest:false, depthWrite:false, toneMapped:false })
}
