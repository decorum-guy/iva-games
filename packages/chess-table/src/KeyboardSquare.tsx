import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useState } from 'react'
import { keyBorders, squareRing } from './keyboard-frame'

const noPick = () => undefined

// These boards keep a native button per square for the keyboard and screen
// readers. Follow that grid on the same board the pointer uses, including
// while the camera is turning. Nothing is drawn when focus leaves the grid.
export function KeyboardSquare({ host }: { host: string }) {
  const { gl, invalidate } = useThree()
  const [square, setSquare] = useState<string>()
  useLayoutEffect(() => {
    const parent = gl.domElement.closest(host)
    if (!parent) return
    const update = () => {
      const current = parent.ownerDocument.activeElement
      const value = current && parent.contains(current) && current.matches('button[data-square]:focus-visible')
        ? current.getAttribute('data-square') : null
      setSquare(value && /^[a-h][1-8]$/.test(value) ? value : undefined)
    }
    const clear = () => setSquare(undefined)
    update()
    parent.addEventListener('focusin', update)
    parent.addEventListener('focusout', clear)
    return () => {
      parent.removeEventListener('focusin', update)
      parent.removeEventListener('focusout', clear)
    }
  }, [gl, host])
  useLayoutEffect(() => { invalidate() }, [invalidate, square])
  if (!square) return null
  const x = square.charCodeAt(0) - 'a'.charCodeAt(0) - 3.5
  const z = 4.5 - Number(square[1])
  return <KeyboardFrame x={x} z={z} />
}

export function KeyboardFrame({ x, z }: { x: number; z: number }) {
  return <group position={[x, .09, z]} rotation={[-Math.PI / 2, 0, 0]}>
    {keyBorders.map(([inside, outside, color, order]) => (
      <mesh key={order} renderOrder={order} raycast={noPick}>
        <ringGeometry args={squareRing(inside, outside)} />
        <meshBasicMaterial color={color} toneMapped={false} transparent depthTest={false} depthWrite={false} />
      </mesh>
    ))}
  </group>
}
