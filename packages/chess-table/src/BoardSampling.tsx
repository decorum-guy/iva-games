import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'

/** Report density to the owning Canvas. Fiber re-applies its dpr prop when
 * children change, so setting only the renderer/store loses density on a move. */
export function BoardSampling({ onDensity, supersample = true }: { onDensity: (density: number) => void; supersample?: boolean }) {
  const { gl, size } = useThree()
  useLayoutEffect(() => {
    let query: MediaQueryList | undefined
    const update = () => {
      const context = gl.getContext()
      const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS) as Int32Array | null
      // A move may resize the board between context loss and the fallback commit.
      if (!viewport || context.isContextLost()) return
      const limit = Math.min(context.getParameter(context.MAX_RENDERBUFFER_SIZE), ...viewport)
      if (!(limit > 0)) return
      const rendererInfo = context.getExtension('WEBGL_debug_renderer_info')
      const renderer = rendererInfo ? String(context.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)) : ''
      // On a software renderer the full phone buffer can stall camera motion.
      // Keep a stable sampling limit there while using display density on the GPU.
      const maxDensity = !supersample && /SwiftShader|llvmpipe|softpipe|software rasterizer/i.test(renderer) ? 1.5 : 4.5
      const display = window.devicePixelRatio || 1
      const area = Math.max(1, size.width * size.height)
      const budget = Math.max(8_000_000, Math.min(16_000_000, area * display ** 2))
      const target = supersample ? Math.max(2, display * 1.5) : display
      onDensity(Math.min(target, maxDensity, Math.sqrt(budget / area), limit / size.width, limit / size.height))
      query?.removeEventListener('change', update)
      query = matchMedia(`(resolution: ${display}dppx)`)
      query.addEventListener('change', update)
    }
    update()
    gl.domElement.addEventListener('webglcontextrestored', update)
    return () => {
      query?.removeEventListener('change', update)
      gl.domElement.removeEventListener('webglcontextrestored', update)
    }
  }, [gl, size.width, size.height, onDensity, supersample])
  return null
}
