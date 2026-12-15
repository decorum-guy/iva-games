import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { createChessCameraOrbit, type ViewOptions } from './camera'

export { KeyboardFrame, KeyboardSquare } from './KeyboardSquare'

/** Apply the matrix in Fiber's own frame. Demand-mode boards render every
 * intermediate view, and pointer picking uses the same camera as the pixels. */
export function ChessCameraRig({ flipped, height, rim, crown, reduced }: ViewOptions) {
  const { camera, size, invalidate } = useThree()
  const orbit = useRef<ReturnType<typeof createChessCameraOrbit> | null>(null)
  useLayoutEffect(() => {
    if (!('isOrthographicCamera' in camera)) return
    const view = createChessCameraOrbit(camera, invalidate)
    orbit.current = view
    return () => { view.dispose(); orbit.current = null }
  }, [camera, invalidate])
  useLayoutEffect(() => {
    orbit.current?.fit(size.width, size.height, { flipped, height, rim, crown, reduced })
    invalidate()
  }, [camera, invalidate, size.width, size.height, flipped, height, rim, crown, reduced])
  useFrame(() => orbit.current?.advance(performance.now()), -1)
  return null
}
