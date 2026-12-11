import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'

/** Report density to the owning Canvas. Fiber re-applies its dpr prop when
 * children change, so setting only the renderer/store loses density on a move. */
export function BoardSampling({ onDensity, supersample = true }: { onDensity: (density: number) => void; supersample?: boolean }) {
  const { gl, size } = useThree()
  useLayoutEffect(() => {
    const context = gl.getContext()
    const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS) as Int32Array
    const limit = Math.min(context.getParameter(context.MAX_RENDERBUFFER_SIZE), ...viewport)
    let query: MediaQueryList
    const update = () => {
      const display = window.devicePixelRatio || 1
      const area = Math.max(1, size.width * size.height)
      const budget = Math.max(8_000_000, Math.min(16_000_000, area * display ** 2))
      const target = supersample ? Math.max(2, display * 1.5) : display
      onDensity(Math.min(target, 4.5, Math.sqrt(budget / area), limit / size.width, limit / size.height))
      query?.removeEventListener('change', update)
      query = matchMedia(`(resolution: ${display}dppx)`)
      query.addEventListener('change', update)
    }
    update()
    return () => query.removeEventListener('change', update)
  }, [gl, size.width, size.height, onDensity, supersample])
  return null
}
