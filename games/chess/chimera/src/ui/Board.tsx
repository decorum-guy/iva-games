import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { useSquareKeys } from '@iva-games/chess-guide/lesson'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { BoardSampling } from '@iva-games/chess-table/fiber-sampling'
import { ChessCameraRig, KeyboardSquare } from '@iva-games/chess-table/fiber-camera'
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  CanvasTexture,
  Mesh, Object3D, PMREMGenerator,
  Plane,
  Vector3,
  type Ray, type Sprite,
  Group,

  SRGBColorSpace,

} from "three";
import { file, inCheck, kingSquare, rank, squareName } from "../core";
import type { State, Unit } from "../core";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { PieceIcon, roleName } from "./PieceIcon";
import { names } from "./pieceNames";
import socket from "../../art/docking.json";
export interface BoardProps {
  state: State;
  selected: number | null;
  targets: number[];
  fusionTargets: number[];
  teaching?: boolean;
  lessonGuide?: { from: number; to: number };
  onSelect: (at: number) => void;
  view: "2d" | "3d";
  flipped: boolean;
  reduced: boolean;
  lang: "ru" | "en";
}
const sculptureUrl = chessArtUrl("/assets/chimera/atelier/pieces.glb");

function Sculpture({master}: {master: Object3D}) {
  const model = useMemo(() => {
    const copy = master.clone(true);
    copy.position.set(0, 0, 0);
    copy.traverse(node => {
      if (node instanceof Mesh) { node.castShadow = true; node.receiveShadow = true; }
    });
    return copy;
  }, [master]);
  return <primitive object={model}/>;
}

function DockedHead({master, index, animate, reduced}: {
  master: Object3D; index: number; animate: boolean; reduced: boolean;
}) {
  const group = useRef<Group>(null);
  const invalidate = useThree(state => state.invalidate);
  const target = index === 0 ? -socket.headOffset : socket.headOffset;
  const initial = useRef(animate && !reduced ? target * 2.8 : target);
  useFrame((_, delta) => {
    if (!group.current) return;
    const dx = target - group.current.position.x;
    if (reduced || Math.abs(dx) < .001) group.current.position.x = target;
    else { group.current.position.x += dx * (1 - Math.exp(-delta * 16)); invalidate(); }
  });
  return <group ref={group} position={[initial.current, socket.socketHeight, 0]} scale={socket.headScale}>
    <Sculpture master={master}/>
  </group>;
}
function SculptedUnit({
  unit,
  at,
  onSelect,
  reduced,
  spawnAt,
  docking,
  models,
}: {
  unit: Unit;
  at: number;
  onSelect: (ray: Ray) => void;
  reduced: boolean;
  spawnAt?: number;
  docking: boolean;
  models: Object3D;
}) {
  const group = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const side = unit.color === "white" ? "w_" : "b_";
  const components = [...unit.components].sort((a,b) => roleName[a.kind].localeCompare(roleName[b.kind]));
  const x = file(at) - 3.5,
    z = 3.5 - rank(at);
  const previous = useRef<[number, number]>(
    spawnAt === undefined || reduced
      ? [x, z]
      : [file(spawnAt) - 3.5, 3.5 - rank(spawnAt)],
  );
  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const k = reduced ? 1 : Math.min(1, Math.min(delta, 1 / 30) * 16);
    g.position.x += (x - g.position.x) * k;
    g.position.z += (z - g.position.z) * k;
    const remaining = Math.hypot(x - g.position.x, z - g.position.z);
    g.position.y = .065 + Math.min(0.22, remaining * 0.16);
    if (remaining > 0.001) invalidate();
  });
  return (
    <group
      ref={group}
      scale={components.length === 1 && components[0].kind === 'P' ? pawnScale('chimera', '3d') : 1}
      position={[previous.current[0], .065, previous.current[1]]}
      name={"chimera-unit-" + unit.components.map(c => c.id).join("-")}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(e.ray);
      }}
      rotation={[0, unit.color === "white" ? 0 : Math.PI, 0]}
    >
      {components.length === 1 ? <Sculpture master={models.getObjectByName(side + roleName[components[0].kind])!}/> :
        <>
          <Sculpture master={models.getObjectByName(side + "bridge")!}/>
          {components.map((c,index) => <DockedHead key={c.id}
            master={models.getObjectByName(side + roleName[c.kind] + "-head")!}
            index={index} animate={docking} reduced={reduced}/>)}
        </>}
    </group>
  );
}
function EdgeLabel({
  text,
  position,
  rotation = 0,
}: {
  text: string;
  position: [number, number, number];
  rotation?: number;
}) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#eee2d6";
    ctx.font = "70px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 67);
    return new CanvasTexture(c);
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, rotation]}>
      <planeGeometry args={[0.3, 0.3]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}
/** Opaque, dual-tone marks stay readable on both enamels and beyond occupied bases. */
function TargetMarker({
  occupied,
  fusion,
  guide,
  flipped = false,
  overlay = false,
  onSelect,
}: {
  occupied: boolean;
  fusion: boolean;
  guide?: "source" | "destination";
  flipped?: boolean;
  overlay?: boolean;
  onSelect?: () => void;
}) {
  const screenGuide = !!guide || overlay,
    layer = guide ? 10 : overlay ? 20 : 0,
    ink = "#261233",
    light =
      guide === "source"
        ? "#b9f6ff"
        : guide === "destination"
          ? "#ffd36a"
          : fusion
            ? "#ffe4a0"
            : "#fff0bc";
  if (!occupied)
    return (
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.078, 0]}>
        <mesh renderOrder={layer}>
          <circleGeometry args={[0.23, 40]} />
          <meshBasicMaterial
            color={ink}
            toneMapped={false}
            depthTest={!screenGuide}
            depthWrite={!screenGuide}
          />
        </mesh>
        <mesh
          position={[0, 0, 0.001]}
          renderOrder={screenGuide ? layer + 1 : 0}
        >
          <circleGeometry args={[0.185, 40]} />
          <meshBasicMaterial
            color={light}
            toneMapped={false}
            depthTest={!screenGuide}
            depthWrite={!screenGuide}
          />
        </mesh>
        <mesh
          position={[0, 0, 0.002]}
          renderOrder={screenGuide ? layer + 2 : 0}
        >
          <circleGeometry args={[0.125, 40]} />
          <meshBasicMaterial
            color={ink}
            toneMapped={false}
            depthTest={!screenGuide}
            depthWrite={!screenGuide}
          />
        </mesh>
      </group>
    );
  return (
    <group>
      {[-1, 1]
        .flatMap((side) => [
          {
            key: `rank-${side}`,
            x: 0,
            z: side * (guide ? 0.455 : 0.405),
            width: guide ? 1 : 0.94,
            height: guide ? 0.15 : 0.13,
            innerWidth: guide ? 0.97 : 0.89,
            innerHeight: guide ? 0.09 : 0.055,
          },
          {
            key: `file-${side}`,
            x: side * (guide ? 0.455 : 0.405),
            z: 0,
            width: guide ? 0.15 : 0.13,
            height: guide ? 1 : 0.94,
            innerWidth: guide ? 0.09 : 0.055,
            innerHeight: guide ? 0.97 : 0.89,
          },
        ])
        .map((edge) => (
          <group
            key={edge.key}
            position={[edge.x, guide ? 0.072 : 0.078, edge.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <mesh renderOrder={layer}>
              <planeGeometry args={[edge.width, edge.height]} />
              <meshBasicMaterial
                color={ink}
                toneMapped={false}
                depthTest={!screenGuide}
                depthWrite={!screenGuide}
              />
            </mesh>
            <mesh
              position={[0, 0, 0.001]}
              renderOrder={screenGuide ? layer + 1 : 0}
            >
              <planeGeometry args={[edge.innerWidth, edge.innerHeight]} />
              <meshBasicMaterial
                color={light}
                toneMapped={false}
                depthTest={!screenGuide}
                depthWrite={!screenGuide}
              />
            </mesh>
          </group>
        ))}
      {fusion && overlay ? (
        <GuideBadge text="+" color={light} flipped={flipped} onSelect={onSelect} />
      ) : fusion ? (
        <group position={[-0.36, 0.083, 0.36]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh renderOrder={screenGuide ? layer + 2 : 0}>
            <planeGeometry args={[0.21, 0.21]} />
            <meshBasicMaterial
              color={ink}
              toneMapped={false}
              depthTest={!screenGuide}
              depthWrite={!screenGuide}
            />
          </mesh>
          <mesh
            position={[0, 0, 0.001]}
            renderOrder={screenGuide ? layer + 3 : 0}
          >
            <planeGeometry args={[0.14, 0.04]} />
            <meshBasicMaterial
              color={light}
              toneMapped={false}
              depthTest={!screenGuide}
              depthWrite={!screenGuide}
            />
          </mesh>
          <mesh
            position={[0, 0, 0.002]}
            renderOrder={screenGuide ? layer + 4 : 0}
          >
            <planeGeometry args={[0.04, 0.14]} />
            <meshBasicMaterial
              color={light}
              toneMapped={false}
              depthTest={!screenGuide}
              depthWrite={!screenGuide}
            />
          </mesh>
        </group>
      ) : null}
      {guide ? (
        <GuideBadge
          text={guide === "source" ? "1" : "2"}
          color={light}
          flipped={flipped}
          onSelect={onSelect}
        />
      ) : null}
    </group>
  );
}
function GuideBadge({
  text,
  color,
  flipped,
  onSelect,
}: {
  text: string;
  color: string;
  flipped: boolean;
  onSelect?: () => void;
}) {
  const badge = useRef<Sprite>(null);
  const fusion = text === "+";
  const side = flipped ? -1 : 1;
  useFrame(({ camera }) => {
    if (!fusion || !badge.current) return;
    // Keep the plus readable when a cell shrinks to 21 CSS pixels.
    const size = Math.min(0.5, Math.max(0.26, 11 / camera.zoom));
    badge.current.scale.set(size, size, 1);
  });
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#261233";
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = color;
    if (text === "+") {
      context.fillRect(52, 16, 24, 96);
      context.fillRect(16, 52, 96, 24);
    } else {
      context.font = "bold 112px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(text, 64, 68);
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      ref={badge}
      position={fusion ? [-side * 0.32, 0.12, side * 0.28] : [side * 0.38, 0.16, side * 0.38]}
      scale={[0.45, 0.45, 1]}
      renderOrder={30}
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.();
      }}
    >
      <spriteMaterial
        map={texture}
        toneMapped={false}
        depthTest={false}
        depthWrite={false}
      />
    </sprite>
  );
}
interface BoardMarks {
  checkedSquare: number;
  lastSquares: number[];
}
const squarePlane = new Plane(new Vector3(0, 1, 0), -.078);
function BoardScene(props: BoardProps & BoardMarks) {
  const models = useLoader(GLTFLoader, sculptureUrl).scene;
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    const host = gl.domElement.closest<HTMLElement>(".three-board");
    const frame = requestAnimationFrame(() => {
      if (host) host.dataset.model = "sculpted";
    });
    const studio = new RoomEnvironment();
    const pmrem = new PMREMGenerator(gl);
    const reflection = pmrem.fromScene(studio);
    scene.environment = reflection.texture;
    scene.environmentIntensity = .56;
    studio.dispose(); pmrem.dispose();
    return () => {
      cancelAnimationFrame(frame);
      scene.environment = null;
      reflection.dispose();
      if (host) delete host.dataset.model;
    };
  }, [gl, scene]);
  function pickFigure(at: number, ray: Ray) {
    const point = ray.intersectPlane(squarePlane, new Vector3());
    if (point) {
      const col = Math.floor(point.x + 4), row = Math.floor(4 - point.z);
      if (col >= 0 && col < 8 && row >= 0 && row < 8) {
        const cell = row * 8 + col;
        const centre = Math.max(Math.abs(point.x - col + 3.5), Math.abs(point.z + row - 3.5)) <= .24;
        if (centre || props.targets.includes(cell) || props.fusionTargets.includes(cell)) {
          props.onSelect(cell);
          return;
        }
      }
    }
    props.onSelect(at);
  }
  return (
    <>
      <ChessCameraRig flipped={props.flipped} reduced={props.reduced} />
      <KeyboardSquare host=".board-shell" />
      <ambientLight intensity={.24} />
      <hemisphereLight args={["#fff3dd", "#514767", .62]}/>
      <directionalLight
        position={[-4, 12, 5]}
        intensity={1.95}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-normalBias={0.03}
        shadow-intensity={0.55}
      />
      <directionalLight position={[6, 5, -8]} intensity={.64} color="#c5cee9" />
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[8.58, 0.36, 8.58]} />
        <meshStandardMaterial color="#453b56" roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[8.72, 0.07, 8.72]} />
        <meshStandardMaterial color="#bd9959" roughness={.3} metalness={.78}/>
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <group key={"label" + i}>
          <EdgeLabel text={"abcdefgh"[i]} position={[i - 3.5, 0.031, 4.15]} />
          <EdgeLabel text={String(i + 1)} position={[-4.15, 0.031, 3.5 - i]} />
          <EdgeLabel
            text={"abcdefgh"[i]}
            position={[i - 3.5, 0.031, -4.15]}
            rotation={Math.PI}
          />
          <EdgeLabel
            text={String(i + 1)}
            position={[4.15, 0.031, 3.5 - i]}
            rotation={Math.PI}
          />
        </group>
      ))}
      {Array.from({ length: 64 }, (_, at) => (
        <group key={at} position={[file(at) - 3.5, 0, 3.5 - rank(at)]}>
          <mesh
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              props.onSelect(at);
            }}
          >
            <boxGeometry args={[0.988, 0.13, 0.988]} />
            <meshStandardMaterial
              color={
                at === props.checkedSquare ? "#d85767"
                  : props.selected === at ? "#bc9a57"
                  : props.lastSquares.includes(at) ? "#ba9f59"
                  : (file(at) + rank(at)) % 2
                    ? "#bba8c4"
                    : "#756781"
              }
              roughness={0.68}
            />
          </mesh>
          {props.targets.includes(at) ? (
            <TargetMarker
              occupied={!!props.state.board[at]}
              fusion={props.fusionTargets.includes(at)}
              overlay={!!props.lessonGuide || (props.teaching && props.fusionTargets.includes(at))}
              flipped={props.flipped}
              onSelect={() => props.onSelect(at)}
            />
          ) : null}
          {props.lessonGuide?.from === at || props.lessonGuide?.to === at ? (
            <TargetMarker
              occupied
              fusion={false}
              guide={props.lessonGuide.from === at ? "source" : "destination"}
              flipped={props.flipped}
              onSelect={() => props.onSelect(at)}
            />
          ) : null}
        </group>
      ))}
      {props.state.board.map((unit, at) =>
        unit ? (
          <SculptedUnit
            key={unit.components
              .map((c) => c.id)
              .sort()
              .join("+")}
            unit={unit}
            models={models}
            at={at}
            onSelect={ray => pickFigure(at, ray)}
            reduced={props.reduced}
            docking={
              props.state.history.at(-1)?.action.kind === "fuse" &&
              (props.state.history.at(-1)!.action as { to: number }).to === at
            }
            spawnAt={
              props.state.history.at(-1)?.action.kind === "split" &&
              (props.state.history.at(-1)!.action as { to: number }).to === at
                ? (props.state.history.at(-1)!.action as { from: number }).from
                : undefined
            }
          />
        ) : null,
      )}
    </>
  );
}
class BoardError extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
function unitLabel(unit: Unit | null, lang: "ru" | "en") {
  if (!unit) return "";
  const side = lang === "ru" ? (unit.color === "white" ? "Белые" : "Чёрные") : unit.color === "white" ? "White" : "Black";
  const parts = unit.components.map(({kind}) => names[kind][lang].toLowerCase());
  return ", " + side + ", " + parts.join(lang === "ru" ? " и " : " and ");
}

function FlatBoard(props: BoardProps & BoardMarks) {
  const squareKeys = useSquareKeys(props.flipped);
  const order = Array.from({ length: 64 }, (_, i) =>
    props.flipped
      ? 7 - (i % 8) + Math.floor(i / 8) * 8
      : (7 - Math.floor(i / 8)) * 8 + (i % 8),
  );
  return (
    <div
      className="flat-board"
      role="grid"
      aria-label={props.lang === "ru" ? "Шахматная доска" : "Chess board"}
    >
      {order.map((at) => (
        <button
          type="button"
          role="gridcell"
          key={at}
          data-square={squareName(at)}
          {...squareKeys(squareName(at))}
          data-check={at === props.checkedSquare || undefined}
          aria-selected={props.selected === at}
          aria-label={
            squareName(at) + unitLabel(props.state.board[at], props.lang) +
            (props.fusionTargets.includes(at)
              ? props.lang === "ru" ? ", цель соединения" : ", fusion target"
              : props.targets.includes(at) ? props.lang === "ru" ? ", цель хода" : ", move target" : "") +
            (at === props.checkedSquare ? props.lang === "ru" ? ", шах" : ", in check" : "") +
            (props.lessonGuide?.from === at
              ? props.lang === "ru"
                ? " — 1, исходная клетка урока"
                : " — 1, lesson source"
              : props.lessonGuide?.to === at
                ? props.lang === "ru"
                  ? " — 2, целевая клетка урока"
                  : " — 2, lesson destination"
                : "")
          }
          className={
            "square " +
            ((file(at) + rank(at)) % 2 ? "light" : "dark") +
            (props.lastSquares.includes(at) ? " last" : "") +
            (props.selected === at ? " selected" : "") +
            (props.state.board[at] ? " occupied" : "") +
            (props.targets.includes(at) ? " target" : "") +
            (props.fusionTargets.includes(at) ? " fusion" : "")
          }
          onClick={() => props.onSelect(at)}
        >
          {props.state.board[at] ? (
            <PieceIcon unit={props.state.board[at]!} size={58} />
          ) : null}
          <span className="coordinate">{squareName(at)}</span>
          {props.lessonGuide?.from === at || props.lessonGuide?.to === at ? (
            <>
              <span
                className={`lesson-guide ${props.lessonGuide.from === at ? "source" : "destination"}`}
                aria-label={
                  props.lessonGuide.from === at
                    ? props.lang === "ru"
                      ? "Исходная клетка урока"
                      : "Lesson source"
                    : props.lang === "ru"
                      ? "Целевая клетка урока"
                      : "Lesson destination"
                }
              />
              <span
                className={`lesson-guide-number ${props.lessonGuide.from === at ? "source" : "destination"}`}
                aria-hidden="true"
              >
                {props.lessonGuide.from === at ? "1" : "2"}
              </span>
            </>
          ) : null}
        </button>
      ))}
    </div>
  );
}
export function Board(props: BoardProps) {
  const { state } = props;
  const [density,setDensity] = useState(1);
  const last = state.history.at(-1)?.action;
  const marks = {
    checkedSquare: inCheck(state, state.turn) ? kingSquare(state, state.turn) : -1,
    lastSquares: last && "from" in last ? [last.from, last.to] : [],
  };
  const fallback = <FlatBoard {...props} {...marks} />;
  const available = useMemo(() => {
    try {
      const c = document.createElement("canvas");
      return !!c.getContext("webgl2");
    } catch {
      return false;
    }
  }, []);
  return (
    <div className="board-shell" data-view={props.view}>
      {props.view === "2d" || !available ? (
        fallback
      ) : (
        <BoardError fallback={fallback}>
          <div
            className="three-board"
            role="img"
            aria-label={
              props.lang === "ru"
                ? "Трёхмерная шахматная доска"
                : "Three dimensional chess board"
            }
          >
            <Canvas
              frameloop="demand"
              orthographic
              shadows
              camera={{ near: 0.1, far: 80 }}
              dpr={density}
            >
              <BoardSampling onDensity={setDensity}/>
              <Suspense fallback={null}><BoardScene {...props} {...marks}/></Suspense>
            </Canvas>
          </div>
          <div className="keyboard-board">{fallback}</div>
        </BoardError>
      )}
    </div>
  );
}
