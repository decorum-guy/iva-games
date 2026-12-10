import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { useChessCameraSide } from '@iva-games/chess-table/camera'
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { CanvasTexture, Group, LinearFilter, Shape, SRGBColorSpace, Vector2, Vector3 } from 'three'
import { network } from '../core'
import { visibleEdges } from './networkView'
import type { Piece } from '../core'
import { Board2D } from './Board2D'
import type { BoardProps } from './Board2D'
import { markerCanvas, markerKind } from './markers'
import type { MarkerKind } from './markers'
const brass = '#bb995e',
  ink = '#16405b',
  ivory = '#ede4cc'
const ground = (n: number, flip: boolean): [number, number, number] => [
  flip ? 3.5 - (n % 8) : (n % 8) - 3.5,
  0.14,
  flip ? Math.floor(n / 8) - 3.5 : 3.5 - Math.floor(n / 8),
]
function Ceramic({ color, emissive = '#000000' }: { color: string; emissive?: string }) {
  return (
    <meshStandardMaterial
      color={color}
      roughness={0.31}
      metalness={0.22}
      emissive={emissive}
      emissiveIntensity={0.18}
    />
  )
}
function PieceModel({
  piece,
  flipped,
  connected,
  reducedMotion,
  onClick,
}: {
  piece: Piece
  flipped: boolean
  connected: boolean
  reducedMotion: boolean
  onClick: () => void
}) {
  const target = useMemo(() => new Vector3(...ground(piece.square, flipped)), [piece.square, flipped])
  const initialPosition = useRef(target)
  const group = useRef<Group>(null)
  const origin = useRef(target.clone())
  const startedAt = useRef(0)
  const previousFlip = useRef(flipped)
  const body = piece.color === 'white' ? ivory : ink
  const height =
    piece.kind === 'pawn'
      ? 0.5
      : piece.kind === 'king'
        ? 1.08
        : piece.kind === 'queen'
          ? 0.93
          : 0.79
  const profile = useMemo(
    () =>
      [
        [0, 0],
        [0.29, 0],
        [0.33, 0.035],
        [0.33, 0.105],
        [0.28, 0.14],
        [0.27, 0.18],
        [0.22, 0.205],
        [0.16, 0.28],
        [0.13, height - 0.06],
        [0.23, height],
        [0.23, height + 0.055],
        [0, height + 0.055],
      ].map(([x, y]) => new Vector2(x, y)),
    [height],
  )
  const knight = useMemo(() => {
    const s = new Shape()
    s.moveTo(-0.19, 0)
    s.lineTo(-0.14, 0.28)
    s.lineTo(-0.25, 0.3)
    s.lineTo(-0.29, 0.39)
    s.lineTo(-0.21, 0.56)
    s.lineTo(0.02, 0.71)
    s.lineTo(0.12, 0.72)
    s.lineTo(0.1, 0.82)
    s.lineTo(0.21, 0.76)
    s.lineTo(0.23, 0.56)
    s.lineTo(0.16, 0.37)
    s.lineTo(0.2, 0)
    s.closePath()
    return s
  }, [])
  useLayoutEffect(() => {
    if (!group.current) return
    const position = group.current.position
    if (reducedMotion || flipped !== previousFlip.current) position.copy(target)
    previousFlip.current = flipped
    origin.current.copy(position)
    startedAt.current = performance.now()
  }, [target, flipped, reducedMotion])
  useFrame(() => {
    const position = group.current?.position
    if (!position || position.equals(target)) return
    const t = Math.min(1, (performance.now() - startedAt.current) / 330)
    if (t === 1) {
      position.copy(target)
      return
    }
    position.lerpVectors(origin.current, target, t * t * (3 - 2 * t))
    position.y += Math.sin(t * Math.PI) * 0.2
  })
  return (
    <group
      ref={group}
      position={initialPosition.current}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      <mesh castShadow receiveShadow>
        <latheGeometry args={[profile, 48]} />
        <Ceramic color={body} />
      </mesh>
      <mesh position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.275, 0.019, 8, 48]} />
        <meshStandardMaterial color={brass} metalness={0.82} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.34, 0.014, 8, 48, connected ? Math.PI * 2 : Math.PI * 1.15]} />
        <meshStandardMaterial
          color={connected ? '#96dde5' : '#b88e65'}
          emissive={connected ? '#71b3bc' : '#000000'}
          emissiveIntensity={0.65}
        />
      </mesh>
      {piece.kind === 'pawn' && (
        <mesh castShadow position={[0, height + 0.18, 0]}>
          <sphereGeometry args={[0.19, 24, 16]} />
          <Ceramic color={body} />
        </mesh>
      )}
      {piece.kind === 'rook' && (
        <>
          <mesh castShadow position={[0, height + 0.16, 0]}>
            <cylinderGeometry args={[0.255, 0.21, 0.28, 32]} />
            <Ceramic color={body} />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh
              castShadow
              key={i}
              position={[
                Math.cos((i * Math.PI) / 3) * 0.2,
                height + 0.35,
                Math.sin((i * Math.PI) / 3) * 0.2,
              ]}
              rotation={[0, (-i * Math.PI) / 3, 0]}
            >
              <boxGeometry args={[0.12, 0.18, 0.12]} />
              <Ceramic color={body} />
            </mesh>
          ))}
          <mesh position={[0, height + 0.32, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.035, 32]} />
            <meshStandardMaterial color={brass} metalness={0.8} roughness={0.3} />
          </mesh>
        </>
      )}
      {piece.kind === 'knight' && (
        <group
          position={[0, height - 0.04, 0]}
          rotation={[0, piece.color === 'white' ? 0 : Math.PI, 0]}
        >
          <mesh castShadow position={[0, 0, -0.105]}>
            <extrudeGeometry
              args={[
                knight,
                {
                  depth: 0.21,
                  bevelEnabled: true,
                  bevelSegments: 3,
                  steps: 1,
                  bevelSize: 0.035,
                  bevelThickness: 0.025,
                },
              ]}
            />
            <Ceramic color={body} />
          </mesh>
          {[-1, 1].map((sign) => (
            <mesh key={sign} position={[-0.14, 0.54, sign * 0.14]}>
              <sphereGeometry args={[0.028, 12, 8]} />
              <meshStandardMaterial color={brass} />
            </mesh>
          ))}
          <mesh position={[0.15, 0.28, 0]} rotation={[0, 0, -0.12]}>
            <boxGeometry args={[0.045, 0.45, 0.29]} />
            <meshStandardMaterial color={brass} metalness={0.75} roughness={0.35} />
          </mesh>
        </group>
      )}
      {piece.kind === 'bishop' && (
        <group position={[0, height + 0.27, 0]}>
          <mesh castShadow scale={[0.7, 1.18, 0.7]}>
            <sphereGeometry args={[0.26, 32, 20]} />
            <Ceramic color={body} />
          </mesh>
          <mesh position={[0.02, 0.07, 0.172]} rotation={[0, 0, -0.5]}>
            <boxGeometry args={[0.045, 0.28, 0.032]} />
            <meshStandardMaterial color={ink} />
          </mesh>
          <mesh position={[0, 0.32, 0]}>
            <sphereGeometry args={[0.045, 16, 10]} />
            <meshStandardMaterial color={brass} metalness={0.8} roughness={0.25} />
          </mesh>
        </group>
      )}
      {piece.kind === 'queen' && (
        <group position={[0, height + 0.12, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.24, 0.15, 0.22, 32]} />
            <Ceramic color={body} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <group
              key={i}
              position={[
                Math.cos((i * Math.PI * 2) / 7) * 0.2,
                0.15,
                Math.sin((i * Math.PI * 2) / 7) * 0.2,
              ]}
            >
              <mesh castShadow>
                <coneGeometry args={[0.055, 0.2, 12]} />
                <Ceramic color={body} />
              </mesh>
              <mesh position={[0, 0.12, 0]}>
                <sphereGeometry args={[0.04, 12, 8]} />
                <meshStandardMaterial color={brass} metalness={0.7} roughness={0.25} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {piece.kind === 'king' && (
        <group position={[0, height + 0.19, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.19, 0.17, 0.25, 32]} />
            <Ceramic color={body} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <boxGeometry args={[0.075, 0.3, 0.075]} />
            <meshStandardMaterial color={brass} metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.25, 0.065, 0.075]} />
            <meshStandardMaterial color={brass} metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]} position={[0, 0.09, 0]}>
            <torusGeometry args={[0.28, 0.018, 8, 48, Math.PI * 1.7]} />
            <meshStandardMaterial color={brass} metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  )
}
function useMarkerTexture(kind: MarkerKind) {
  const texture = useMemo(() => {
    const map = new CanvasTexture(markerCanvas(kind))
    map.colorSpace = SRGBColorSpace
    map.generateMipmaps = false
    map.minFilter = LinearFilter
    return map
  }, [kind])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}
function SourceFlag({
  piece,
  flipped,
  onClick,
}: {
  piece: Piece
  flipped: boolean
  onClick: () => void
}) {
  const texture = useMarkerTexture('source-flag')
  const at = ground(piece.square, flipped)
  at[1] = piece.kind === 'pawn' ? 1.45 : 2
  return (
    <sprite
      position={at}
      scale={[0.48, 0.48, 1]}
      renderOrder={4}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      <spriteMaterial
        map={texture}
        transparent
        toneMapped={false}
        depthTest={false}
        depthWrite={false}
      />
    </sprite>
  )
}
function SquareMarker({ kind }: { kind: MarkerKind }) {
  const texture = useMarkerTexture(kind)
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.104, 0]}
      renderOrder={kind === 'selected' || kind === 'source' ? 0 : 3}
    >
      <planeGeometry args={[0.99, 0.99]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  )
}
function Coordinate({ label, position }: { label: string; position: [number, number, number] }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#d9c394'
    ctx.font = '600 86px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 64, 64)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    return map
  }, [label])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.25, 0.25]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}
function CameraFit() {
  const { camera, size, invalidate } = useThree()
  const side = useChessCameraSide()
  useLayoutEffect(() => {
    if ('isOrthographicCamera' in camera) fitChessCamera(camera, size.width, size.height, side)
    invalidate()
  }, [camera, size, side, invalidate])
  return null
}
function FirstFrame({ onReady }: { onReady: () => void }) {
  const ready = useRef(false)
  useFrame(() => {
    if (!ready.current) {
      ready.current = true
      requestAnimationFrame(onReady)
    }
  })
  return null
}
function Scene(props: BoardProps) {
  const { state, selected, targets, onSquare, flipped, showNetwork, reducedMotion, guidance } =
    props
  const last = state.history.at(-1)?.move
  const nets = {
      white: network(state, 'white'),
      black: network(state, 'black'),
    },
    active = [...nets.white.connected, ...nets.black.connected],
    p = state.pieces.find((p) => p.square === selected),
    edges = p ? visibleEdges(state, p, nets[p.color]) : []
  return (
    <>
      <CameraFit />
      <color attach="background" args={['#b6c9cf']} />
      <ambientLight intensity={0.9} />
      <hemisphereLight color="#f2f5ee" groundColor="#637d88" intensity={1.3} />
      <directionalLight
        position={[-3, 8, 4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[5, 5, -5]} intensity={1.1} color="#fff0cf" />
      <mesh receiveShadow position={[0, -0.34, 0]}>
        <boxGeometry args={[9.18, 0.48, 9.18]} />
        <meshStandardMaterial color="#1d3c51" roughness={0.42} metalness={0.3} />
      </mesh>
      <mesh receiveShadow position={[0, -0.075, 0]}>
        <boxGeometry args={[8.55, 0.1, 8.55]} />
        <meshStandardMaterial color={brass} metalness={0.7} roughness={0.42} />
      </mesh>
      {Array.from({ length: 64 }, (_, n) => {
        const point = ground(n, flipped),
          marker = markerKind(
            n,
            selected,
            targets,
            state.pieces.some((p) => p.square === n),
            guidance,
          )
        return (
          <group key={n} position={[point[0], 0, point[2]]}>
            <mesh
              receiveShadow
              onClick={(e) => {
                e.stopPropagation()
                onSquare(n)
              }}
            >
              <boxGeometry args={[0.994, 0.17, 0.994]} />
              <meshStandardMaterial
                color={
                  props.checkedSquare === n ? '#da6056'
                    : selected === n ? '#93c7c9'
                    : last?.from === n || last?.to === n ? '#c1aa75'
                    : ((n % 8) + Math.floor(n / 8)) % 2
                      ? '#d1d7c7'
                      : '#51778a'
                }
                roughness={0.55}
                metalness={0.12}
              />
            </mesh>
            {marker && <SquareMarker kind={marker} />}
            {state.history.at(-1)?.move.to === n && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.093, 0]}>
                <ringGeometry args={[0.4, 0.43, 4]} />
                <meshBasicMaterial color="#efca7e" />
              </mesh>
            )}
          </group>
        )
      })}
      {Array.from({ length: 8 }, (_, i) => (
        <group key={'coord' + i}>
          <Coordinate
            label={String.fromCharCode(97 + (flipped ? 7 - i : i))}
            position={[i - 3.5, 0.02, 4.39]}
          />
          <Coordinate label={String(flipped ? i + 1 : 8 - i)} position={[-4.39, 0.02, i - 3.5]} />
        </group>
      ))}
      {state.pieces.map((piece) => (
        <PieceModel
          key={piece.id}
          piece={piece}
          flipped={flipped}
          connected={active.includes(piece.id)}
          reducedMotion={reducedMotion}
          onClick={() => onSquare(piece.square)}
        />
      ))}
      {guidance &&
        state.pieces
          .filter((piece) => piece.square === guidance.from)
          .map((piece) => (
            <SourceFlag
              key={'guide-' + piece.id}
              piece={piece}
              flipped={flipped}
              onClick={() => onSquare(piece.square)}
            />
          ))}
      {showNetwork &&
        p &&
        edges.map(([a, b]) => {
          const first = state.pieces.find((p) => p.id === a)!,
            second = state.pieces.find((p) => p.id === b)!,
            u = ground(first.square, flipped),
            v = ground(second.square, flipped)
          u[1] = 0.21
          v[1] = 0.21
          const linked = active.includes(a)
          const stroke = {
            points: [u, v],
            dashed: !linked,
            dashSize: 0.22,
            gapSize: 0.14,
            // Sort both strokes with the square overlays while retaining depth testing against pieces.
            transparent: true,
            toneMapped: false,
            depthWrite: false,
          }
          return (
            <group key={a + ':' + b}>
              <Line {...stroke} color="#103449" lineWidth={7} renderOrder={1} />
              <Line {...stroke} color={linked ? '#adfbff' : '#ffd17c'} lineWidth={3} renderOrder={2} />
            </group>
          )
        })}
    </>
  )
}
class WebGLBoundary extends Component<
  { children: ReactNode; fallback: () => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.fallback()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
export function Board3D(props: BoardProps & { fallback: () => void }) {
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  return (
    <>
      {!ready && (
        <div className="three-loading">
          <Board2D {...props} />
        </div>
      )}
      <WebGLBoundary fallback={props.fallback}>
        <Canvas
          frameloop="always"
          shadows
          orthographic
          camera={{ position: [0, 12, 7], zoom: 60, near: 0.1, far: 50 }}
          dpr={[1, 3]}
          gl={{ antialias: true, alpha: false }}
        >
          <FirstFrame onReady={onReady} />
          <Scene {...props} />
        </Canvas>
      </WebGLBoundary>
    </>
  )
}
