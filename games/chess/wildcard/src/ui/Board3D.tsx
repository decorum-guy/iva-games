import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { BoardSampling } from '@iva-games/chess-table/fiber-sampling'
import { ChessCameraRig, KeyboardSquare } from '@iva-games/chess-table/fiber-camera'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import finish from "../../art/effect-materials.json";
import { file, frozen, marked, pieceAt, rank, squareAt } from "../core";
import type { Piece } from "../core";
import type { BoardProps } from "./Board2D";
const sculptureUrl = chessArtUrl('/assets/wildcard/atelier/pieces.glb')

function Figure({piece, master, ice, blood, selected, onClick}: {
  piece: Piece
  master: THREE.Object3D
  ice: boolean
  blood: boolean
  selected: boolean
  onClick(): void
}) {
  const group = useRef<THREE.Group>(null)
  const invalidate=useThree(store=>store.invalidate)
  const goal = useMemo(() => new THREE.Vector3(file(piece.square) - 3.5, .065, 3.5 - rank(piece.square)), [piece.square])
  const initial = useRef(goal.clone())
  const {body, surfaces} = useMemo(()=>{
    const body = master.clone(true)
    const surfaces: {material:THREE.MeshStandardMaterial; color:THREE.Color; roughness:number}[]=[]
    body.traverse(node=>{
      if (!(node instanceof THREE.Mesh)) return
      const material=(node.material as THREE.MeshStandardMaterial).clone()
      node.castShadow=true
      node.receiveShadow=true
      node.material=material
      surfaces.push({material,color:material.color.clone(),roughness:material.roughness})
    })
    return {body,surfaces}
  },[master])
  useLayoutEffect(()=>{
    for(const {material,color,roughness} of surfaces){
      material.color.copy(color)
      material.roughness=roughness
      material.emissive.set(0)
      material.emissiveIntensity=0
      if(ice && ['body','lacquer'].includes(material.name)){
        material.color.set(finish.frost[piece.side])
        material.roughness=finish.frost.roughness
      }
      if(ice && ['edge','mahogany edge'].includes(material.name)){
        material.color.set(piece.side==='white'?finish.frost.whiteEdge:finish.frost.blackEdge)
        material.roughness=finish.frost.roughness
      }
      if(blood && ['copper','gold'].includes(material.name)){
        material.color.set(finish.debt.metal)
        material.emissive.set(finish.debt.emissive)
        material.emissiveIntensity=finish.debt.strength
      }
      if(selected && ['body','lacquer'].includes(material.name)){
        material.emissive.set('#a27527')
        material.emissiveIntensity=.15
      }
    }
    invalidate()
  },[ice,blood,selected,piece.side,surfaces,invalidate])
  useEffect(()=>()=>{for(const {material} of surfaces)material.dispose()},[surfaces])
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  useFrame((_,dt)=>{
    if(!group.current)return
    if(reduced || group.current.position.distanceToSquared(goal)<1e-8)group.current.position.copy(goal)
    else { group.current.position.lerp(goal,1-Math.exp(-dt*15)); invalidate() }
  })
  return (
    <group ref={group} position={initial.current} name={'piece-'+piece.id} onClick={event=>{event.stopPropagation();onClick()}}>
      <primitive object={body} rotation-y={piece.type==='knight'&&piece.side==='black'?Math.PI:0}/>
      {ice && (
        <mesh position={[0, 0.45, 0]} rotation={[0, Math.PI / 4, 0]}>
          <octahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial
            color="#b4eaf3"
            transparent
            opacity={0.17}
            depthWrite={false}
            wireframe
          />
        </mesh>
      )}
      {blood && (
        <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.24, 0.025, 8, 32]} />
          <meshStandardMaterial
            color="#dc7876"
            emissive="#752a35"
            emissiveIntensity={0.4}
          />
        </mesh>
      )}
    </group>
  );
}
function BoardLabel({
  text,
  position,
  flipped,
}: {
  text: string;
  position: [number, number, number];
  flipped: boolean;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#e5cd9a";
    ctx.font = "80px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 67);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh
      position={position}
      rotation={[-Math.PI / 2, 0, flipped ? Math.PI : 0]}
    >
      <planeGeometry args={[0.28, 0.28]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}
/** Unlit, opaque two-tone marks remain readable on either tile and in shadow.
 * Occupied targets use the square's perimeter, outside the figure's base. */
function TileMarker({
  shape,
  color,
}: {
  shape: "dot" | "diamond" | "frame";
  color: string;
}) {
  const frame = shape === "frame",
    segments = shape === "dot" ? 40 : 4;
  return (
    <group>
      <mesh
        position={[0, 0.024, 0]}
        rotation={[-Math.PI / 2, 0, frame ? Math.PI / 4 : 0]}
      >
        {frame ? (
          <ringGeometry args={[0.48, 0.665, 4]} />
        ) : (
          <circleGeometry args={[shape === "dot" ? 0.22 : 0.28, segments]} />
        )}
        <meshBasicMaterial
          color="#071f25"
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
      <mesh
        position={[0, 0.025, 0]}
        rotation={[-Math.PI / 2, 0, frame ? Math.PI / 4 : 0]}
      >
        {frame ? (
          <ringGeometry args={[0.535, 0.615, 4]} />
        ) : (
          <circleGeometry args={[shape === "dot" ? 0.14 : 0.18, segments]} />
        )}
        <meshBasicMaterial
          color={color}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
function Scene(props: BoardProps) {
  const { gl, scene } = useThree();
  const sculpted=useGLTF(sculptureUrl)
  useLayoutEffect(()=>{
    const board=gl.domElement.closest<HTMLElement>('.wc-board-3d')
    if(board)board.dataset.model='sculpted'
    const studio=new RoomEnvironment()
    const processor=new THREE.PMREMGenerator(gl)
    const reflection=processor.fromScene(studio)
    scene.environment=reflection.texture
    scene.environmentIntensity=.52
    studio.dispose();processor.dispose()
    return ()=>{scene.environment=null;reflection.dispose();if(board)delete board.dataset.model}
  },[gl,scene,sculpted.scene])


  return (
    <>
      <ChessCameraRig flipped={props.flipped} />
      <KeyboardSquare host=".board-wrap" />
      <ambientLight intensity={0.65} />
      <hemisphereLight args={["#fff4d8", "#294a45", 0.85]} />
      <directionalLight
        position={[-5, 10, 5]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-normalBias={0.014}
      />
      <directionalLight
        position={[6, 5, -3]}
        intensity={0.75}
        color="#8ac9bc"
      />
      <group>
        <RoundedBox
          args={[9, 0.35, 9]}
          radius={0.16}
          position={[0, -0.24, 0]}
          receiveShadow
        >
          <meshStandardMaterial color="#3c2924" roughness={0.34} />
        </RoundedBox>
        <RoundedBox
          args={[8.45, 0.12, 8.45]}
          radius={0.04}
          position={[0, -0.02, 0]}
        >
          <meshStandardMaterial
            color="#b38a52"
            roughness={0.45}
            metalness={0.5}
          />
        </RoundedBox>
        {Array.from({ length: 64 }, (_, i) => {
          const x = i % 8,
            y = Math.floor(i / 8),
            s = squareAt(x, y)!,
            piece = pieceAt(props.view, s),
            chosen =
              props.selected === piece?.id || props.chosenSquares?.includes(s),
            target = props.targets.includes(s),
            last = props.lastSquares.includes(s),
            checked = s === props.checkedSquare,
            quarantine = props.view.effects.some((e) => e.square === s);
          return (
            <group key={s} position={[x - 3.5, 0.065, 3.5 - y]}>
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                receiveShadow
                onClick={(e) => {
                  e.stopPropagation();
                  if (!props.disabled) props.onSquare(s);
                }}
              >
                <planeGeometry args={[0.995, 0.995]} />
                <meshStandardMaterial
                  color={checked ? "#b8434e" : last && props.cardPlayed ? "#8c6481" : last ? "#a58a50" : (x + y) % 2 ? "#ddc6a1" : "#395b4d"}
                  roughness={0.8}
                />
              </mesh>
              {checked && !chosen && !target && <TileMarker shape="frame" color="#ff8781" />}
              {chosen ? (
                <TileMarker shape="frame" color="#ffc45b" />
              ) : (
                target && (
                  <TileMarker
                    shape={
                      piece
                        ? "frame"
                        : props.targetMode === "card"
                          ? "diamond"
                          : "dot"
                    }
                    color={props.targetMode === "card" ? "#8eeeff" : "#fff4ca"}
                  />
                )
              )}
              {quarantine && (
                <mesh
                  position={[0, 0.018, 0]}
                  rotation={[-Math.PI / 2, 0, Math.PI / 4]}
                >
                  <ringGeometry args={[0.29, 0.34, 4]} />
                  <meshBasicMaterial color="#c86677" side={THREE.DoubleSide} />
                </mesh>
              )}
            </group>
          );
        })}
        {Array.from({ length: 8 }, (_, i) => (
          <group key={"label" + i}>
            <BoardLabel
              text={String.fromCharCode(97 + i)}
              position={[i - 3.5, 0.065, 4.29]}
              flipped={props.flipped}
            />
            <BoardLabel
              text={String(i + 1)}
              position={[-4.29, 0.065, 3.5 - i]}
              flipped={props.flipped}
            />
          </group>
        ))}
        {props.view.pieces.map((p) => (
          <Figure
            key={p.id}
            piece={p}
            master={sculpted.scene.getObjectByName((p.side==='white'?'w_':'b_')+p.type)!}
            ice={frozen(props.view, p.id)}
            blood={marked(props.view, p.id)}
            selected={props.selected === p.id}
            onClick={() => {
              if (!props.disabled) props.onSquare(p.square);
            }}
          />
        ))}
      </group>
    </>
  );
}
export default function Board3D(props: BoardProps) {
  const [density, setDensity] = useState(1)
  // React DOM commits the card selection before the canvas reconciles.
  // A quick tap on the existing mesh must use the current card and targets.
  const pick = useRef(props.onSquare)
  useLayoutEffect(() => { pick.current = props.onSquare }, [props.onSquare])
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = host.current!
    const onContextLost = (event: Event) => {
      event.preventDefault()
      node.dispatchEvent(new CustomEvent("wildcard-context-lost", { bubbles: true }))
    }
    node.addEventListener("webglcontextlost", onContextLost, true)
    return () => node.removeEventListener("webglcontextlost", onContextLost, true)
  }, [])
  return (
    <div ref={host} className="wc-board-3d">
      <Canvas
        frameloop="demand"
        orthographic
        shadows
        dpr={density}
        camera={{ position: [0, 10.7, 7.6], zoom: 50, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true }}
      >
        <BoardSampling onDensity={setDensity}/>
        <Suspense fallback={null}>
          <Scene {...props} onSquare={square => pick.current(square)} />
        </Suspense>
      </Canvas>
    </div>
  );
}
