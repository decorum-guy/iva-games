import { afterEach, expect, it, vi } from 'vitest'
import { releaseOnExit } from './rendering'

function surface(connected = true, lost = false) {
  const page = new EventTarget()
  vi.stubGlobal('window', page)
  const canvas = { width: 720, height: 1280, isConnected: connected } as HTMLCanvasElement
  const hide = (persisted: boolean) => page.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }))
  const context = { isContextLost: () => lost, viewport: vi.fn(), flush: vi.fn() }
  const dispose = vi.fn()
  const close = releaseOnExit(canvas, context as unknown as WebGL2RenderingContext, dispose)
  return { canvas, hide, context, dispose, close }
}
afterEach(() => {
  vi.unstubAllGlobals()
})

it('preserves a cached page but releases its scene and shrinks the buffer on final departure', () => {
  const { canvas, dispose, context, close, hide } = surface()
  hide(true)
  expect(dispose).not.toHaveBeenCalled()
  expect(canvas.width).toBe(720)
  hide(false)
  close()
  expect(dispose).toHaveBeenCalledTimes(1)
  expect([canvas.width, canvas.height]).toEqual([1, 1])
  expect(context.viewport).toHaveBeenCalledWith(0, 0, 1, 1)
  expect(context.flush).toHaveBeenCalledTimes(1)
})

it('leaves a replacement renderer on the same canvas alone', () => {
  const { canvas, dispose, context, close, hide } = surface()
  close()
  hide(false)
  expect(dispose).toHaveBeenCalledOnce()
  expect([canvas.width, canvas.height]).toEqual([720, 1280])
  expect(context.flush).not.toHaveBeenCalled()
})

it('also frees the cover and map on local unmount, without commands to a lost context', () => {
  for (const lost of [true, false]) {
    const { canvas, dispose, context, close, hide } = surface(false, lost)
    close()
    hide(false)
    expect(dispose).toHaveBeenCalledOnce()
    expect(canvas.width).toBe(lost ? 720 : 1)
    expect(context.flush).toHaveBeenCalledTimes(lost ? 0 : 1)
  }
})
