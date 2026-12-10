import { useChessCameraSide } from '@iva-games/chess-table/camera'
import { Component, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  CanvasTexture,
  ExtrudeGeometry,
  Plane,
  Vector3,
  type Ray,
  Group,
  Shape,
  SRGBColorSpace,
  Vector2,
} from "three";
import { file, inCheck, kingSquare, rank, squareName, unitName } from "../core";
import type { Kind, State, Unit } from "../core";
import { frameBoardCamera } from "./boardCamera";
import { PieceIcon } from "./PieceIcon";
export interface BoardProps {
  state: State;
  selected: number | null;
  targets: number[];
  fusionTargets: number[];
  lessonGuide?: { from: number; to: number };
  onSelect: (at: number) => void;
  view: "2d" | "3d";
  flipped: boolean;
  preview?: boolean;
  reduced: boolean;
  lang: "ru" | "en";
}
const profiles: [number, number][] = [
  [0.0, 0],
  [0.27, 0],
  [0.31, 0.04],
  [0.31, 0.1],
  [0.26, 0.14],
  [0.23, 0.18],
  [0.15, 0.27],
  [0.12, 0.39],
  [0.17, 0.47],
  [0.22, 0.5],
];
const horse = new Shape();
horse.moveTo(-0.19, 0);
horse.lineTo(-0.13, 0.3);
horse.lineTo(0.03, 0.55);
horse.lineTo(-0.12, 0.5);
horse.lineTo(-0.22, 0.33);
horse.lineTo(-0.31, 0.38);
horse.lineTo(-0.28, 0.58);
horse.lineTo(-0.05, 0.77);
horse.lineTo(-0.04, 0.9);
horse.lineTo(0.08, 0.79);
horse.bezierCurveTo(0.37, 0.72, 0.31, 0.33, 0.22, 0);
horse.closePath();
const horseGeometry = new ExtrudeGeometry(horse, {
  depth: 0.15,
  bevelEnabled: true,
  bevelSegments: 2,
  steps: 1,
  bevelSize: 0.025,
  bevelThickness: 0.025,
});
function Ceramic({ color }: { color: string }) {
  return (
    <meshStandardMaterial color={color} roughness={0.26} metalness={0.12} />
  );
}
function Brass() {
  return (
    <meshStandardMaterial color="#bd9959" roughness={0.3} metalness={0.78} />
  );
}
function Head({ kind, color }: { kind: Kind; color: string }) {
  return (
    <group position={[0, 0.49, 0]}>
      {kind === "P" ? (
        <>
          <mesh position={[0, 0.13, 0]}>
            <sphereGeometry args={[0.19, 24, 16]} />
            <Ceramic color={color} />
          </mesh>
          <mesh position={[0, -0.01, 0]}>
            <torusGeometry args={[0.16, 0.025, 8, 24]} />
            <Brass />
          </mesh>
        </>
      ) : null}
      {kind === "N" ? (
        <group position={[0.04, -0.03, -0.07]}>
          <mesh geometry={horseGeometry} castShadow>
            <Ceramic color={color} />
          </mesh>
          <mesh position={[-0.13, 0.59, 0.167]}>
            <sphereGeometry args={[0.027, 12, 8]} />
            <Brass />
          </mesh>
          <mesh position={[0.13, 0.32, 0.075]} rotation={[0, 0, -0.25]}>
            <boxGeometry args={[0.06, 0.47, 0.2]} />
            <Brass />
          </mesh>
        </group>
      ) : null}
      {kind === "B" ? (
        <>
          <mesh
            position={[0, 0.22, 0]}
            scale={[0.72, 1.45, 0.72]}
            rotation={[0, 0, -0.18]}
            castShadow
          >
            <sphereGeometry args={[0.21, 24, 20]} />
            <Ceramic color={color} />
          </mesh>
          <mesh position={[0.02, 0.3, 0.139]} rotation={[0, 0, -0.55]}>
            <boxGeometry args={[0.035, 0.25, 0.055]} />
            <Brass />
          </mesh>
          <mesh position={[0, 0.51, 0]}>
            <sphereGeometry args={[0.045, 12, 8]} />
            <Brass />
          </mesh>
        </>
      ) : null}
      {kind === "R" ? (
        <>
          <mesh position={[0, 0.17, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.19, 0.35, 24]} />
            <Ceramic color={color} />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh
              key={i}
              position={[
                Math.cos((i * Math.PI) / 3) * 0.18,
                0.4,
                Math.sin((i * Math.PI) / 3) * 0.18,
              ]}
              rotation={[0, (-i * Math.PI) / 3, 0]}
              castShadow
            >
              <boxGeometry args={[0.13, 0.18, 0.12]} />
              <Ceramic color={color} />
            </mesh>
          ))}
          <mesh position={[0, 0.31, 0]}>
            <cylinderGeometry args={[0.25, 0.25, 0.035, 24]} />
            <Brass />
          </mesh>
        </>
      ) : null}
      {kind === "Q" || kind === "K" ? (
        <>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.19, 0.11, 0.42, 24]} />
            <Ceramic color={color} />
          </mesh>
          <mesh position={[0, 0.36, 0]}>
            <torusGeometry args={[0.19, 0.035, 8, 24]} />
            <Brass />
          </mesh>
          {kind === "Q" ? (
            <>
              {Array.from({ length: 5 }, (_, i) => (
                <group
                  key={i}
                  position={[
                    Math.cos((i * Math.PI * 2) / 5) * 0.18,
                    0.43,
                    Math.sin((i * Math.PI * 2) / 5) * 0.18,
                  ]}
                >
                  <mesh>
                    <coneGeometry args={[0.065, 0.2, 12]} />
                    <Ceramic color={color} />
                  </mesh>
                  <mesh position={[0, 0.13, 0]}>
                    <sphereGeometry args={[0.035, 10, 8]} />
                    <Brass />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 0.47, 0]}>
                <sphereGeometry args={[0.065, 16, 12]} />
                <Brass />
              </mesh>
            </>
          ) : (
            <>
              <mesh position={[0, 0.59, 0]}>
                <boxGeometry args={[0.065, 0.31, 0.065]} />
                <Brass />
              </mesh>
              <mesh position={[0, 0.64, 0]}>
                <boxGeometry args={[0.23, 0.065, 0.065]} />
                <Brass />
              </mesh>
            </>
          )}
        </>
      ) : null}
    </group>
  );
}
function DockedHead({
  kind,
  color,
  index,
  animate,
  reduced,
}: {
  kind: Kind;
  color: string;
  index: number;
  animate: boolean;
  reduced: boolean;
}) {
  const group = useRef<Group>(null),
    invalidate = useThree((s) => s.invalidate);
  const target = index === 0 ? -0.19 : 0.19;
  const initial = useRef(animate && !reduced ? target * 2.8 : target);
  useFrame((_, delta) => {
    if (!group.current) return;
    group.current.position.x +=
      (target - group.current.position.x) *
      Math.min(1, Math.min(delta, 1 / 30) * 12);
    if (Math.abs(target - group.current.position.x) > 0.001) invalidate();
  });
  return (
    <group
      ref={group}
      position={[initial.current, 0.2, 0]}
      scale={0.67}
      rotation={[0, index === 0 ? -0.14 : 0.14, 0]}
    >
      <Head kind={kind} color={color} />
    </group>
  );
}
function SculptedUnit({
  unit,
  at,
  onSelect,
  reduced,
  spawnAt,
  docking,
}: {
  unit: Unit;
  at: number;
  onSelect: (ray: Ray) => void;
  reduced: boolean;
  spawnAt?: number;
  docking: boolean;
}) {
  const group = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const color = unit.color === "white" ? "#f1e8d8" : "#354365";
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
    g.position.y = 0.12 + Math.min(0.22, remaining * 0.16);
    if (remaining > 0.001) invalidate();
  });
  return (
    <group
      ref={group}
      position={[previous.current[0], 0.12, previous.current[1]]}
      scale={[1.1, 1, 1.1]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(e.ray);
      }}
      rotation={[0, unit.color === "white" ? 0 : Math.PI, 0]}
    >
      <mesh castShadow receiveShadow>
        <latheGeometry args={[profiles.map((p) => new Vector2(...p)), 32]} />
        <Ceramic color={color} />
      </mesh>
      <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.255, 0.018, 8, 32]} />
        <Brass />
      </mesh>
      {unit.components.length === 1 ? (
        <Head kind={unit.components[0].kind} color={color} />
      ) : (
        <>
          <mesh position={[0, 0.51, 0]} castShadow>
            <boxGeometry args={[0.52, 0.09, 0.2]} />
            <Brass />
          </mesh>
          {unit.components.map((c, i) => (
            <DockedHead
              key={c.id}
              kind={c.kind}
              color={color}
              index={i}
              animate={docking}
              reduced={reduced}
            />
          ))}
          <mesh position={[0, 0.63, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.095, 0.025, 10, 24]} />
            <Brass />
          </mesh>
        </>
      )}
    </group>
  );
}
function CameraFit({ flipped }: Pick<BoardProps, "flipped">) {
  const { camera, size, invalidate } = useThree();
  const side = useChessCameraSide();
  useLayoutEffect(() => {
    frameBoardCamera(camera, size.width, size.height, flipped, side);
    invalidate();
  }, [camera, size, flipped, side, invalidate]);
  return null;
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
      {fusion ? (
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
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#261233";
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = color;
    context.font = "bold 112px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 64, 68);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      position={[flipped ? -0.38 : 0.38, 0.16, flipped ? -0.38 : 0.38]}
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
      <CameraFit flipped={props.flipped} />
      <color attach="background" args={["#ccc2d4"]} />
      <ambientLight intensity={1.25} />
      <directionalLight
        position={[-4, 12, 5]}
        intensity={3}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-normalBias={0.03}
        shadow-intensity={0.55}
      />
      <directionalLight position={[6, 5, -8]} intensity={1.3} color="#a9c7ff" />
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[8.58, 0.36, 8.58]} />
        <meshStandardMaterial color="#453b56" roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[8.72, 0.07, 8.72]} />
        <Brass />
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
              overlay={!!props.lessonGuide}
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
function FlatBoard(props: BoardProps & BoardMarks) {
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
          data-check={at === props.checkedSquare || undefined}
          aria-label={
            squareName(at) +
            (props.state.board[at]
              ? " " +
                props.state.board[at]!.color +
                " " +
                unitName(props.state.board[at]!)
              : "") +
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
              dpr={[1, 1.6]}
            >
              <BoardScene {...props} {...marks} />
            </Canvas>
          </div>
          <div className="keyboard-board">{fallback}</div>
        </BoardError>
      )}
    </div>
  );
}
