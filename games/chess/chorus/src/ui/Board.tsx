import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { useChessCameraSide } from '@iva-games/chess-table/camera'
import { Component, Suspense, useLayoutEffect, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, useProgress } from "@react-three/drei";
import * as THREE from "three";
import { file, inCheck, rank, squareName } from "../core";
import type { Movement, Piece, State } from "../core";
import { PieceIcon } from "./PieceIcon";
import { pieceNames, text } from "./words";
import type { Language } from "./words";
for (const type of ["P", "N", "B", "R", "Q", "K"])
  useGLTF.preload("/assets/chorus/models/" + type + ".glb");
function LoadingModels({ language }: { language: Language }) {
  const { active, progress } = useProgress();
  return active && progress < 100 ? (
    <div className="model-loading" role="status">
      {text[language].loading3d}
    </div>
  ) : null;
}
interface Props {
  state: State;
  selected: string | null;
  preview: Movement[];
  targets: number[];
  captureTargets: number[];
  flip: boolean;
  view: "2d" | "3d";
  language: Language;
  hint: number[];
  onSquare: (square: number) => void;
  onHover: (square: number | null) => void;
  onFallback: () => void;
  disabled: boolean;
}
const world = (square: number): [number, number, number] => [
  file(square) - 3.5,
  0,
  3.5 - rank(square),
];
function Model({
  piece,
  selected,
  onSquare,
  reduce,
}: {
  piece: Piece;
  selected: boolean;
  onSquare: (square: number) => void;
  reduce: boolean;
}) {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.dataset.chorusPieces = String(
      Number(canvas.dataset.chorusPieces ?? 0) + 1,
    );
    return () => {
      canvas.dataset.chorusPieces = String(
        Math.max(0, Number(canvas.dataset.chorusPieces ?? 0) - 1),
      );
    };
  }, [gl]);
  const { scene } = useGLTF("/assets/chorus/models/" + piece.type + ".glb");
  const clone = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        const mat = (o.material as THREE.MeshStandardMaterial).clone();
        if (mat.name === "porcelain")
          mat.color.set(piece.side === "white" ? "#eee9da" : "#bd735e");
        if (mat.name === "brass")
          mat.color.set(piece.side === "white" ? "#c08b4c" : "#503c2c");
        o.material = mat;
      }
    });
    return c;
  }, [scene, piece.side]);
  useEffect(
    () => () => {
      clone.traverse((o) => {
        if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose();
      });
    },
    [clone],
  );
  useEffect(() => {
    clone.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        m.emissive.set(selected ? "#538c78" : "#000000");
        m.emissiveIntensity = selected ? 0.18 : 0;
      }
    });
  }, [clone, selected]);
  const group = useRef<THREE.Group>(null);
  const target = world(piece.square);
  useEffect(() => invalidate(), [piece.square, invalidate]);
  const initialPosition = useRef(world(piece.square)).current;
  useFrame((_, dt) => {
    if (!group.current) return;
    const rate = reduce ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 16);
    group.current.position.x = THREE.MathUtils.lerp(
      group.current.position.x,
      target[0],
      rate,
    );
    group.current.position.z = THREE.MathUtils.lerp(
      group.current.position.z,
      target[2],
      rate,
    );
    if (
      Math.abs(group.current.position.x - target[0]) +
        Math.abs(group.current.position.z - target[2]) >
      0.002
    )
      invalidate();
  });
  return (
    <group
      ref={group}
      position={initialPosition}
      onClick={(e) => {
        e.stopPropagation();
        onSquare(piece.square);
      }}
    >
      <primitive
        object={clone}
        rotation={[0, piece.side === "white" ? 0 : Math.PI, 0]}
        scale={0.84}
      />
    </group>
  );
}
function Camera() {
  const { camera, size, invalidate } = useThree()
  const side = useChessCameraSide()
  useLayoutEffect(() => {
    if ('isOrthographicCamera' in camera) fitChessCamera(camera, size.width, size.height, side)
    invalidate()
  }, [camera, size, side, invalidate])
  return null
}
function Coordinate({
  label,
  position,
}: {
  label: string;
  position: [number, number, number];
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#355a60";
    ctx.font = "44px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 32, 31);
    return new THREE.CanvasTexture(canvas);
  }, [label]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[0.2, 0.2, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
}
// Unlit, opaque two-tone geometry stays readable on either board colour.
// Draw above the tile/model base so a capture remains visible around its piece.
function GroundMarker({
  square,
  kind,
}: {
  square: number;
  kind: "tutorial" | "quiet" | "capture" | "preview";
}) {
  const pos = world(square);
  const frame = kind === "tutorial";
  const ring = kind === "capture" || kind === "preview";
  const outline = useMemo(() => {
    if (!frame) return null;
    const make = (outer: number, inner: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(-outer, -outer);
      shape.lineTo(outer, -outer);
      shape.lineTo(outer, outer);
      shape.lineTo(-outer, outer);
      shape.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-inner, -inner);
      hole.lineTo(-inner, inner);
      hole.lineTo(inner, inner);
      hole.lineTo(inner, -inner);
      hole.closePath();
      shape.holes.push(hole);
      return new THREE.ShapeGeometry(shape);
    };
    return [make(0.48, 0.35), make(0.445, 0.395)];
  }, [frame]);
  useEffect(() => () => outline?.forEach((g) => g.dispose()), [outline]);
  return (
    <group position={[pos[0], 0.06, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      {["#102f39", "#fff8df"].map((color, index) => (
        <mesh
          key={color}
          position={[0, 0, index * 0.003]}
          renderOrder={20 + index}
          raycast={() => null}
        >
          {outline ? (
            <primitive object={outline[index]} attach="geometry" />
          ) : ring ? (
            <ringGeometry
              args={index ? [0.385, 0.445, 48] : [0.34, 0.48, 48]}
            />
          ) : (
            <circleGeometry args={[index ? 0.14 : 0.21, 32]} />
          )}
          <meshBasicMaterial
            color={color}
            toneMapped={false}
            depthTest={false}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
function BoardScene(p: Props & { checkedSquare?: number; last: Set<number> }) {
  const reduce =
    typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <>
      <Camera />
      <ambientLight intensity={0.65} />
      <hemisphereLight color="#fff8e8" groundColor="#66868a" intensity={0.9} />
      <directionalLight
        castShadow
        position={[-5, 11, 7]}
        intensity={1.8}
        color="#fff4de"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[6, 5, -4]} intensity={0.9} color="#aeced5" />
      <group rotation={[0, p.flip ? Math.PI : 0, 0]}>
        <mesh position={[0, -0.27, 0]} receiveShadow>
          <boxGeometry args={[8.7, 0.42, 8.7]} />
          <meshStandardMaterial color="#d3cfbd" roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.49, 0]}>
          <boxGeometry args={[8.38, 0.1, 8.38]} />
          <meshStandardMaterial color="#203d47" roughness={0.4} />
        </mesh>
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i}>
            <Coordinate
              label={String.fromCharCode(97 + i)}
              position={[i - 3.5, 0.04, 4.17]}
            />
            <Coordinate
              label={String(i + 1)}
              position={[-4.17, 0.04, 3.5 - i]}
            />
          </group>
        ))}
        {Array.from({ length: 64 }, (_, square) => {
          const pos = world(square),
            selected = p.state.pieces.find((x) => x.id === p.selected),
            group =
              selected &&
              p.state.pieces.some(
                (x) =>
                  x.square === square &&
                  x.side === selected.side &&
                  x.type === selected.type,
              ),
            destination = p.preview.find((m) => m.to === square),
            from = p.preview.some((m) => m.from === square),
            hint = p.hint.includes(square);
          return (
            <group key={square}>
              <mesh
                position={[pos[0], -0.025, pos[2]]}
                receiveShadow
                onClick={(e) => {
                  e.stopPropagation();
                  p.onSquare(square);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  p.onHover(square);
                }}
                onPointerOut={() => p.onHover(null)}
              >
                <boxGeometry args={[0.986, 0.08, 0.986]} />
                <meshStandardMaterial
                  color={
                    square === p.checkedSquare ? "#d35b50"
                      : from
                      ? "#739d89"
                      : p.last.has(square) ? "#c4ab70"
                      : (file(square) + rank(square)) % 2 === 0
                        ? "#345763"
                        : "#d8decf"
                  }
                  roughness={0.68}
                />
              </mesh>
              {group && !hint && (
                <mesh
                  position={[pos[0], 0.023, pos[2]]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <ringGeometry args={[0.34, 0.38, 40]} />
                  <meshBasicMaterial
                    color="#c4b371"
                    transparent
                    opacity={0.85}
                  />
                </mesh>
              )}
              {hint && <GroundMarker square={square} kind="tutorial" />}
              {(destination || p.targets.includes(square)) && (
                <GroundMarker
                  square={square}
                  kind={
                    destination?.captured || p.captureTargets.includes(square)
                      ? "capture"
                      : destination
                        ? "preview"
                        : "quiet"
                  }
                />
              )}
            </group>
          );
        })}
        {p.preview.map((m) => {
          const a = world(m.from),
            b = world(m.to),
            start = new THREE.Vector3(a[0], 0.065, a[2]),
            end = new THREE.Vector3(b[0], 0.065, b[2]),
            direction = end.clone().sub(start),
            len = direction.length();
          return (
            <primitive
              key={m.id}
              object={
                new THREE.ArrowHelper(
                  direction.normalize(),
                  start,
                  len,
                  "#e7ad65",
                  0.2,
                  0.12,
                )
              }
            />
          );
        })}
        <Suspense fallback={null}>
          {p.state.pieces.map((piece) => (
            <Model
              key={piece.id}
              piece={piece}
              selected={piece.id === p.selected}
              onSquare={p.onSquare}
              reduce={reduce}
            />
          ))}
        </Suspense>
      </group>
    </>
  );
}
class RenderBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function Board(props: Props) {
  const { state, selected, preview, targets, flip, view, language, disabled } =
    props;
  const selectedPiece = state.pieces.find((p) => p.id === selected);
  const last = new Set(state.history.at(-1)?.moves.flatMap(move => [move.from, move.to]));
  const checkedSquare = inCheck(state) ? state.pieces.find(p => p.side === state.turn && p.type === "K")?.square : undefined;
  return (
    <div className={"board-frame view-" + view} data-testid="chorus-board">
      <div className="board-inner">
        {view === "3d" && <LoadingModels language={language} />}
        {view === "3d" ? (
          <RenderBoundary onError={props.onFallback}>
            <Canvas
              frameloop="demand"
              shadows
              dpr={[1, 1.5]}
              orthographic
              camera={{ position: [0, 10, 9.3], near: 0.1, far: 70, zoom: 50 }}
              gl={{ antialias: true, alpha: true }}
              onCreated={({ gl }) => {
                gl.domElement.dataset.chorusRenderer = "webgl";
                gl.setClearColor("#b8c7c2", 1);
              }}
            >
              <BoardScene {...props} last={last} checkedSquare={checkedSquare} />
            </Canvas>
          </RenderBoundary>
        ) : (
          <div
            className="board-grid"
            role="grid"
            aria-label={text[language].about}
          >
            {Array.from({ length: 64 }, (_, i) => {
              const square = flip ? Math.floor(i / 8) * 8 + 7 - (i % 8) : (7 - Math.floor(i / 8)) * 8 + (i % 8),
                piece = state.pieces.find((p) => p.square === square),
                moving = preview.some((m) => m.from === square),
                dest = preview.find((m) => m.to === square),
                group =
                  selectedPiece &&
                  piece?.side === selectedPiece.side &&
                  piece?.type === selectedPiece.type;
              return (
                <button
                  key={square}
                  role="gridcell"
                  aria-label={`${squareName(square)}${piece ? " " + text[language][piece.side] + " " + pieceNames[language][piece.type] : ""}${square === checkedSquare ? (language === "ru" ? ", шах" : ", in check") : ""}`}
                  data-check={square === checkedSquare || undefined}
                  data-square={squareName(square)}
                  className={
                    "square " +
                    ((file(square) + rank(square)) % 2 === 0
                      ? "dark"
                      : "light") +
                    (selected === piece?.id ? " selected" : "") +
                    (group ? " group" : "") +
                    (moving ? " moving" : "") +
                    (dest ? " destination" : "") +
                    (last.has(square)
                      ? " last"
                      : "") +
                    (props.hint.includes(square) ? " hint" : "")
                  }
                  disabled={disabled}
                  onClick={() => props.onSquare(square)}
                  onMouseEnter={() => props.onHover(square)}
                  onMouseLeave={() => props.onHover(null)}
                >
                  {piece && <PieceIcon type={piece.type} side={piece.side} />}
                  <span className="square-coordinate">
                    {squareName(square)}
                  </span>
                  {props.hint.includes(square) && (
                    <span
                      className="tutorial-marker"
                      data-marker="tutorial"
                      aria-hidden="true"
                    />
                  )}
                  {targets.includes(square) && (
                    <span
                      className={
                        "target-marker " +
                        (props.captureTargets.includes(square)
                          ? "target-capture"
                          : "target-quiet")
                      }
                      data-marker={
                        props.captureTargets.includes(square)
                          ? "capture"
                          : "quiet"
                      }
                      aria-hidden="true"
                    />
                  )}
                  {dest && (
                    <span
                      className={
                        "destination-mark" + (dest.captured ? " capture" : "")
                      }
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
        {view === "2d" && preview.length > 0 && (
          <svg
            className="order-arrows"
            viewBox="0 0 800 800"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="chorus-arrow"
                markerWidth="5"
                markerHeight="5"
                refX="4"
                refY="2.5"
                orient="auto"
              >
                <path d="M0 0L5 2.5L0 5Z" fill="#e7ad65" />
              </marker>
            </defs>
            {preview.map((m) => {
              const coord = (s: number) => [
                flip ? (7 - file(s)) * 100 + 50 : file(s) * 100 + 50,
                flip ? rank(s) * 100 + 50 : (7 - rank(s)) * 100 + 50,
              ];
              const a = coord(m.from),
                b = coord(m.to);
              return (
                <line
                  key={m.id}
                  x1={a[0]}
                  y1={a[1]}
                  x2={b[0]}
                  y2={b[1]}
                  stroke="#e7ad65"
                  strokeWidth="6"
                  opacity=".8"
                  markerEnd="url(#chorus-arrow)"
                />
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
