import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { ChessCameraRig, KeyboardSquare } from '@iva-games/chess-table/fiber-camera'
import { BoardSampling } from '@iva-games/chess-table/fiber-sampling'
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { CanvasTexture, Group, Mesh, LinearFilter, Object3D, PMREMGenerator, SRGBColorSpace, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { network } from '../core'
import { visibleEdges } from './networkView'
import type { Piece } from '../core'
import { Board2D } from './Board2D'
import type { BoardProps } from './Board2D'
import { markerCanvas, markerKind } from './markers'
import type { MarkerKind } from './markers'
const brass = '#bb995e'
const ringRadius = { pawn: 122, knight: 132, bishop: 137, rook: 147, queen: 145, king: 146 }
const ground = (n: number): [number, number, number] => [
  (n % 8) - 3.5,
  0.085,
  3.5 - Math.floor(n / 8),
]
function PieceModel({
  piece,
  connected,
  master,
  reducedMotion,
  onClick,
}: {
  piece: Piece
  connected: boolean
  master: Object3D
  reducedMotion: boolean
  onClick: () => void
}) {
  const target = useMemo(() => new Vector3(...ground(piece.square)), [piece.square])
  const initialPosition = useRef(target)
  const group = useRef<Group>(null)
  const origin = useRef(target.clone())
  const startedAt = useRef(0)
  const invalidate = useThree((s) => s.invalidate)
  const model = useMemo(() => {
    const instance = master.clone(true)
    instance.traverse(node => {
      if (node instanceof Mesh) { node.castShadow = true; node.receiveShadow = true }
    })
    return instance
  }, [master])
  useLayoutEffect(() => {
    if (!group.current) return
    const position = group.current.position
    if (reducedMotion) position.copy(target)
    origin.current.copy(position)
    startedAt.current = performance.now()
    invalidate()
  }, [target, reducedMotion, invalidate])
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
    invalidate()
  })
  return (
    <group
      ref={group}
      scale={piece.kind === 'pawn' ? pawnScale('signal', '3d') : 1}
      position={initialPosition.current}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      <primitive object={model} rotation-y={piece.color === 'black' ? Math.PI : 0} />
      <group position={[0, .104, 0]}>
        {(connected ? [0] : [-.28, Math.PI - .28]).map(start => (
          <group key={start} rotation-y={start}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[(ringRadius[piece.kind] - 4.5) * .00209, .009, 10, 64, connected ? Math.PI * 2 : Math.PI * .72]} />
              <meshBasicMaterial color={connected ? '#81dae2' : '#ddaf76'} toneMapped={false}/>
            </mesh>
          </group>
        ))}
      </group>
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
  onClick,
}: {
  piece: Piece
  onClick: () => void
}) {
  const texture = useMarkerTexture('source-flag')
  const at = ground(piece.square)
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
  const models = useLoader(GLTFLoader, chessArtUrl('/assets/signal/atelier/pieces.glb')).scene
  const { gl, scene } = useThree()
  useLayoutEffect(() => {
    const studio = new RoomEnvironment()
    const pmrem = new PMREMGenerator(gl)
    const reflection = pmrem.fromScene(studio)
    scene.environment = reflection.texture
    scene.environmentIntensity = .31
    studio.dispose()
    pmrem.dispose()
    return () => { scene.environment = null; reflection.dispose() }
  }, [gl, scene])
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
      <ChessCameraRig flipped={flipped} reduced={props.reducedMotion} />
      <KeyboardSquare host=".board-frame" />
      <ambientLight intensity={.16} />
      <hemisphereLight color="#f2f5ee" groundColor="#394b60" intensity={.50} />
      <directionalLight
        position={[-4.8, 8, -2.2]}
        intensity={1.85}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-radius={2.2}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[4, 3, 5]} intensity={.47} color="#fff0cf" />
      <mesh receiveShadow position={[0, -0.34, 0]}>
        <boxGeometry args={[9.18, 0.48, 9.18]} />
        <meshStandardMaterial color="#1d3c51" roughness={0.42} metalness={0.3} />
      </mesh>
      <mesh receiveShadow position={[0, -0.075, 0]}>
        <boxGeometry args={[8.55, 0.1, 8.55]} />
        <meshStandardMaterial color={brass} metalness={0.7} roughness={0.42} />
      </mesh>
      {Array.from({ length: 64 }, (_, n) => {
        const point = ground(n),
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
                      ? '#b3bfae'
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
        <group key={'coord' + i} rotation-y={flipped ? Math.PI : 0}>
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
          connected={active.includes(piece.id)}
          master={models.getObjectByName((piece.color === 'white' ? 'w_' : 'b_') + piece.kind)!}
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
              onClick={() => onSquare(piece.square)}
            />
          ))}
      {showNetwork &&
        p &&
        edges.map(([a, b]) => {
          const first = state.pieces.find((p) => p.id === a)!,
            second = state.pieces.find((p) => p.id === b)!,
            u = ground(first.square),
            v = ground(second.square)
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
  const [density, setDensity] = useState(1)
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
          frameloop="demand"
          shadows
          orthographic
          camera={{ position: [0, 12, 7], zoom: 60, near: 0.1, far: 50 }}
          dpr={density}
          gl={{ antialias: true, alpha: true }}
        >
          <BoardSampling onDensity={setDensity}/>
          <Suspense fallback={null}>
            <Scene {...props} />
            <FirstFrame onReady={onReady} />
          </Suspense>
        </Canvas>
      </WebGLBoundary>
    </>
  )
}
