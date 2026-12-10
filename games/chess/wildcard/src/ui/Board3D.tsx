import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { useChessCameraSide } from '@iva-games/chess-table/camera'
import { Suspense, useLayoutEffect, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { file, frozen, marked, pieceAt, rank, squareAt } from "../core";
import type { Piece } from "../core";
import type { BoardProps } from "./Board2D";
const profile = [
  [0, 0],
  [0.28, 0],
  [0.33, 0.04],
  [0.34, 0.09],
  [0.31, 0.14],
  [0.25, 0.18],
  [0.23, 0.22],
  [0.18, 0.27],
  [0.13, 0.36],
  [0.12, 0.52],
  [0.19, 0.55],
  [0.2, 0.6],
  [0.17, 0.64],
];
function Figure({
  piece,
  ice,
  blood,
  selected,
  onClick,
}: {
  piece: Piece;
  ice: boolean;
  blood: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  const group = useRef<THREE.Group>(null),
    goal = useMemo(
      () =>
        new THREE.Vector3(
          file(piece.square) - 3.5,
          0.1,
          3.5 - rank(piece.square),
        ),
      [piece.square],
    );
  const initial = useRef(goal.clone());
  const scale =
    piece.type === "pawn"
      ? 0.73
      : piece.type === "queen"
        ? 1.1
        : piece.type === "king"
          ? 1.16
          : 1;
  const body = useMemo(
    () =>
      new THREE.LatheGeometry(
        profile.map(([x, y]) => new THREE.Vector2(x, y)),
        32,
      ),
    [],
  );
  const horse = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.19, 0.54);
    shape.lineTo(-0.12, 0.83);
    shape.lineTo(-0.3, 0.88);
    shape.lineTo(-0.29, 1.0);
    shape.lineTo(-0.1, 1.15);
    shape.lineTo(0.02, 1.17);
    shape.lineTo(0.08, 1.33);
    shape.lineTo(0.2, 1.17);
    shape.quadraticCurveTo(0.32, 0.85, 0.25, 0.54);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.23,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.025,
    });
  }, []);
  useEffect(
    () => () => {
      body.dispose();
      horse.dispose();
    },
    [body, horse],
  );
  const reduced =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  useFrame((_, dt) => {
    if (group.current) {
      if (reduced) group.current.position.copy(goal);
      else group.current.position.lerp(goal, 1 - Math.exp(-dt * 15));
    }
  });
  const color = ice
      ? piece.side === "white"
        ? "#c4f1ee"
        : "#467c91"
      : piece.side === "white"
        ? "#c8b99a"
        : "#713148",
    metal = blood ? "#c86c63" : "#bc945c";
  const material = (
    <meshStandardMaterial
      color={color}
      roughness={ice ? 0.16 : 0.32}
      metalness={ice ? 0.15 : 0.12}
      emissive={selected ? "#a27527" : "#000000"}
      emissiveIntensity={selected ? 0.15 : 0}
    />
  );
  return (
    <group
      ref={group}
      position={initial.current}
      scale={scale}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <mesh geometry={body} castShadow receiveShadow>
        {material}
      </mesh>
      <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.29, 0.017, 8, 40]} />
        <meshStandardMaterial color={metal} metalness={0.75} roughness={0.25} />
      </mesh>
      {piece.type === "pawn" && (
        <mesh position={[0, 0.76, 0]} castShadow>
          <sphereGeometry args={[0.19, 24, 20]} />
          {material}
        </mesh>
      )}
      {piece.type === "knight" && (
        <group rotation={[0, piece.side === "white" ? -0.3 : Math.PI + 0.3, 0]}>
          <mesh geometry={horse} position={[0, 0, -0.115]} castShadow>
            {material}
          </mesh>
          <mesh position={[-0.09, 1.07, 0.15]}>
            <sphereGeometry args={[0.023, 10, 8]} />
            <meshStandardMaterial color="#d8b765" />
          </mesh>
          <mesh position={[-0.09, 1.07, -0.15]}>
            <sphereGeometry args={[0.023, 10, 8]} />
            <meshStandardMaterial color="#d8b765" />
          </mesh>
        </group>
      )}
      {piece.type === "rook" && (
        <group>
          <mesh position={[0, 0.74, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.21, 0.3, 24]} />
            {material}
          </mesh>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh
              key={i}
              position={[
                Math.sin((i * Math.PI) / 3) * 0.2,
                0.95,
                Math.cos((i * Math.PI) / 3) * 0.2,
              ]}
              rotation={[0, (i * Math.PI) / 3, 0]}
              castShadow
            >
              <boxGeometry args={[0.16, 0.18, 0.14]} />
              {material}
            </mesh>
          ))}
        </group>
      )}
      {piece.type === "bishop" && (
        <group>
          <mesh position={[0, 0.83, 0]} scale={[0.74, 1.25, 0.74]} castShadow>
            <sphereGeometry args={[0.22, 24, 20]} />
            {material}
          </mesh>
          <mesh position={[0.07, 0.91, 0.16]} rotation={[0, 0, -0.45]}>
            <boxGeometry args={[0.028, 0.27, 0.03]} />
            <meshStandardMaterial color={metal} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <sphereGeometry args={[0.055, 16, 12]} />
            <meshStandardMaterial color={metal} />
          </mesh>
        </group>
      )}
      {piece.type === "queen" && (
        <group>
          <mesh position={[0, 0.75, 0]} castShadow>
            <cylinderGeometry args={[0.25, 0.15, 0.25, 24]} />
            {material}
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <group
              key={i}
              position={[
                Math.sin((i * Math.PI * 2) / 7) * 0.2,
                0.9,
                Math.cos((i * Math.PI * 2) / 7) * 0.2,
              ]}
            >
              <mesh castShadow>
                <coneGeometry args={[0.07, 0.27, 8]} />
                {material}
              </mesh>
              <mesh position={[0, 0.15, 0]}>
                <sphereGeometry args={[0.038, 12, 10]} />
                <meshStandardMaterial color={metal} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {piece.type === "king" && (
        <group>
          <mesh position={[0, 0.77, 0]} castShadow>
            <sphereGeometry args={[0.21, 24, 18]} />
            {material}
          </mesh>
          <mesh position={[0, 1.08, 0]} castShadow>
            <boxGeometry args={[0.095, 0.38, 0.095]} />
            <meshStandardMaterial
              color={metal}
              metalness={0.6}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 1.12, 0]} castShadow>
            <boxGeometry args={[0.29, 0.085, 0.095]} />
            <meshStandardMaterial
              color={metal}
              metalness={0.6}
              roughness={0.25}
            />
          </mesh>
        </group>
      )}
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
  const { size, camera, gl, invalidate } = useThree();
  const side = useChessCameraSide();
  useLayoutEffect(() => {
    if ('isOrthographicCamera' in camera) fitChessCamera(camera, size.width, size.height, side);
    invalidate();
  }, [size, camera, side, invalidate]);
  useEffect(() => {
    const canvas = gl.domElement;
    const handler = (e: Event) => {
      e.preventDefault();
      canvas.dispatchEvent(
        new CustomEvent("wildcard-context-lost", { bubbles: true }),
      );
    };
    canvas.addEventListener("webglcontextlost", handler);
    return () => canvas.removeEventListener("webglcontextlost", handler);
  }, [gl]);
  return (
    <>
      <color attach="background" args={["#173d39"]} />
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
        shadow-normalBias={0.025}
      />
      <directionalLight
        position={[6, 5, -3]}
        intensity={0.75}
        color="#8ac9bc"
      />
      <group rotation={[0, props.flipped ? Math.PI : 0, 0]}>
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
  return (
    <div className="wc-board-3d">
      <Canvas
        orthographic
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 10.7, 7.6], zoom: 50, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: false }}
      >
        <Suspense fallback={null}>
          <Scene {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
}
