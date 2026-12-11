import { expect, test as base } from '@playwright/test'
import type { Locator } from '@playwright/test'

export { expect }

export function expectBoardDensity(canvas: Locator) {
  return expect.poll(() => canvas.evaluate(element => {
    const { width, height } = element.getBoundingClientRect()
    const gl = (element as HTMLCanvasElement).getContext('webgl2')
    if (!gl || width <= 0 || height <= 0) return Infinity
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    const limit = /SwiftShader|llvmpipe|softpipe|software rasterizer/i.test(renderer) ? 1.5 : Infinity
    const density = Math.min(window.devicePixelRatio, limit)
    return Math.max(Math.abs(gl.drawingBufferWidth / density - width), Math.abs(gl.drawingBufferHeight / density - height))
  }), { message: 'actual WebGL buffer matches the board density on both axes' }).toBeLessThanOrEqual(1)
}

export function silenceWebAudio() {
  const nativeDestination = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination')?.get
  if (!nativeDestination) return
  const connect = AudioNode.prototype.connect
  const outputs = new WeakMap<AudioContext, GainNode>()
  // Keep native Web Audio active for the signal assertions and leave the
  // Mac speakers quiet, even when multiple browser cases run concurrently.
  Object.defineProperty(AudioContext.prototype, 'destination', {
    configurable: true,
    get(this: AudioContext) {
      const existing = outputs.get(this)
      if (existing) return existing
      const output = this.createGain()
      output.gain.value = 0
      outputs.set(this, output)
      Reflect.apply(connect, output, [nativeDestination.call(this)])
      return output
    },
  })
}

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(silenceWebAudio)
    await use(context)
  },
})
