import { DamageBadge } from './Damage';
import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { ChessCameraRig, KeyboardSquare } from '@iva-games/chess-table/fiber-camera'
import { BoardSampling } from '@iva-games/chess-table/fiber-sampling'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import * as T from 'three';
import { BOSSES, shadowThreats, bossCells, squareName } from '../core';
import type { Boss, Unit } from '../core';
import { Board2D } from './Board2D';
import { boardMarker, bossThreatAt, nextBoardSquare, shadowSources, squareLabel } from './boardHelpers';
import type { BoardMarker, BoardProps } from './boardHelpers';
import { battleFeedback } from './battleFeedback';
import type { BattleFeedback, UnitFeedback } from './battleFeedback';
import { useShadowMisses } from './useShadowMisses';
import { copy } from './i18n';

const names = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
const modelUrl = (name: string) => chessArtUrl(`/assets/colossus/models/${name}.glb`);
const materials = {
  ivory: { base: '#273d44', trim: '#aa8d56', light: '#90a094', dark: '#35515b', roughness: .79 },
  jade: { base: '#1d4039', trim: '#93b69b', light: '#93b59d', dark: '#28534c', roughness: .45 },
  bronze: { base: '#493e2d', trim: '#c6a565', light: '#c0b18d', dark: '#625942', roughness: .51 },
};
const at = (square: number): [number, number, number] => [square % 8 - 3.5, .11, 3.5 - Math.floor(square / 8)];
const noRaycast = () => undefined;
type ModelSquareHandler = (square: number, event: ThreeEvent<MouseEvent>) => void;

// A cursor on the whole page makes touch browsers flash over the entire
// lesson when the user switches from a trackpad to a touch command.
function useBoardHover(disabled?: boolean) {
  const canvas = useThree(state => state.gl.domElement);
  return {
    onPointerOver(event: ThreeEvent<PointerEvent>) {
      event.stopPropagation();
      if (!disabled && event.pointerType !== 'touch') canvas.style.cursor = 'pointer';
    },
    onPointerOut() { canvas.style.cursor = ''; },
  };
}

function ContextWatch({ onLost }: { onLost: () => void }) {
  const { gl } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => { event.preventDefault(); onLost(); };
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [gl, onLost]);
  return null;
}

function modelClone(scene: T.Group) {
  const result = scene.clone(true);
  result.traverse(object => {
    if (object instanceof T.Mesh) {
      object.material = Array.isArray(object.material) ? object.material.map(material => material.clone()) : object.material.clone();
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return result;
}
function eachMaterial(model: T.Group, apply: (material: T.MeshStandardMaterial) => void) {
  model.traverse(object => {
    if (object instanceof T.Mesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material instanceof T.MeshStandardMaterial) apply(material);
    }
  });
}
function useOwnedModel(scene: T.Group) {
  const model = useMemo(() => modelClone(scene), [scene]);
  useEffect(() => () => eachMaterial(model, material => material.dispose()), [model]);
  return model;
}

function Figure({ unit, study, selected, reduced, theme, reaction, onSquare, disabled, htmlPortal }: {
  unit: Unit; study?: boolean; selected: boolean; reduced: boolean; theme: string; reaction?: UnitFeedback;
  onSquare: ModelSquareHandler; disabled?: boolean; htmlPortal: RefObject<HTMLElement>;
}) {
  const { scene } = useGLTF(modelUrl(names[unit.type]));
  const hover = useBoardHover(disabled);
  const model = useOwnedModel(scene);
  const group = useRef<T.Group>(null), motion = useRef<T.Group>(null), burst = useRef<T.Group>(null);
  const age = useRef(10), floating = useRef<HTMLSpanElement>(null);
  const previousSquare = useRef(unit.square ?? unit.startSquare);
  const existed = useRef(unit.hp > 0), alpha = useRef(unit.hp > 0 ? 1 : 0);
  useEffect(() => { age.current = reaction ? 0 : 10; }, [reaction]);
  if (unit.square !== null) previousSquare.current = unit.square;
  else if (reaction?.square !== null && reaction?.square !== undefined) previousSquare.current = reaction.square;
  const position = at(previousSquare.current), initial = useRef(position);
  useEffect(() => {
    eachMaterial(model, material => {
      if (material.name === 'ivory_stone') {
        material.color.set(theme === 'jade' ? '#a0c8ae' : theme === 'bronze' ? '#d1b777' : '#e5ddbd');
        material.color.lerp(new T.Color('#9d7065'), (1 - unit.hp / unit.maxHp) * .25);
        if (unit.shield) material.color.lerp(new T.Color('#8fc5a5'), .5);
        if (unit.invulnerable) material.color.lerp(new T.Color('#b7f1ed'), .55);
        if (unit.activated) material.color.multiplyScalar(.79);
        material.emissive.set(unit.invulnerable ? '#78b5ba' : unit.shield ? '#67967c' : selected ? '#80632c' : '#000000');
        material.emissiveIntensity = unit.invulnerable ? .38 : unit.shield ? .27 : selected ? .19 : 0;
        material.metalness = unit.invulnerable ? .3 : unit.shield ? .19 : .08;
        material.roughness = unit.invulnerable ? .3 : unit.shield ? .45 : .77;
      }
      if (material.name === 'bronze_inlay') {
        material.color.set(unit.attackBonus ? '#f4ca79' : '#b69b63');
        material.emissive.set(unit.attackBonus ? '#d99943' : '#000000');
        material.emissiveIntensity = unit.attackBonus ? .5 : 0;
      }
      if (material.name === 'recess') {
        material.color.set(unit.armorTip ? '#9b89b7' : '#2e4548');
        material.emissive.set(unit.armorTip ? '#8a6cc4' : '#000000');
        material.emissiveIntensity = unit.armorTip ? .55 : 0;
      }
      material.userData.baseEmissive = material.emissive.clone();
      material.userData.baseIntensity = material.emissiveIntensity;
    });
  }, [model, unit.hp, unit.maxHp, unit.activated, unit.invulnerable, unit.shield, unit.attackBonus, unit.armorTip, selected, theme]);
  useFrame((_, delta) => {
    const root = group.current;
    if (!root) return;
    const smooth = reduced ? 1 : 1 - Math.exp(-delta * 13);
    if (unit.hp > 0) existed.current = true;
    age.current += delta;
    const time = age.current;
    const pulse = !reduced && time < .4 ? Math.sin(Math.PI * time / .4) : 0;
    const waitForStrike = unit.type === 'N' && reaction?.attack && time < .18 && !reduced;
    if (!waitForStrike) root.position.lerp(new T.Vector3(...position), smooth);
    if (motion.current) {
      const direction = reaction?.direction ?? [0, 0];
      const attack = reaction?.attack ? pulse : 0, hurt = reaction?.damage ? pulse : 0;
      const promotion = !reduced && reaction?.promotion && time < .65 ? Math.sin(Math.PI * time / .65) * .2 : 0;
      motion.current.position.set(direction[0] * (attack * .24 - hurt * .07), attack * .07 + promotion, direction[1] * (attack * .24 - hurt * .07));
      motion.current.rotation.set(-direction[1] * attack * .12, 0, direction[0] * attack * .12 + hurt * .08);
    }
    if (floating.current) {
      floating.current.style.opacity = String(reduced ? time < .8 ? 1 : 0 : Math.max(0, 1 - time / .9));
      floating.current.style.transform = reduced ? 'none' : `translateY(${-time * 19}px)`;
    }
    if (burst.current) {
      burst.current.visible = !!reaction?.promotion && time < .85;
      burst.current.scale.setScalar(reduced ? 1 : 1 + time * .75);
      burst.current.traverse(object => { if (object instanceof T.Mesh && object.material instanceof T.MeshBasicMaterial) object.material.opacity = Math.max(0, .8 - time); });
    }
    root.rotation.z = T.MathUtils.lerp(root.rotation.z, unit.hp <= 0 ? Math.PI * .46 : 0, smooth);
    alpha.current = reduced ? unit.hp > 0 ? 1 : 0 : T.MathUtils.lerp(alpha.current, unit.hp > 0 ? 1 : 0, smooth * .5);
    root.visible = existed.current && alpha.current > .015;
    eachMaterial(model, material => {
      const transparent = alpha.current < .99;
      if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
      material.opacity = alpha.current;
      const color = material.userData.baseEmissive as T.Color | undefined;
      if (color) material.emissive.copy(color);
      material.emissiveIntensity = Number(material.userData.baseIntensity ?? 0);
      const hit = reaction && (reaction.damage > 0 || reaction.absorbed > 0 || reaction.invulnerable || reaction.promotion) && time < .6;
      if (hit && (material.name === 'ivory_stone' || material.name === 'bronze_inlay')) {
        material.emissive.lerp(new T.Color(reaction.promotion ? '#f1d78f' : reaction.damage ? '#c7654c' : '#a8d6c1'), reduced ? .55 : 1 - time / .6);
        material.emissiveIntensity += reduced ? .35 : (1 - time / .6) * .75;
      }
    });
  });
  return <><group ref={group} position={initial.current} scale={.84}
    onClick={event => { if (unit.square === null || unit.hp <= 0) return; event.stopPropagation(); if (!disabled) onSquare(unit.square, event); }}
    {...(unit.square !== null && unit.hp > 0 ? hover : {})}>
    <group ref={motion} scale={unit.type === 'P' ? pawnScale('colossus', '3d') : 1}><primitive object={model}/></group>
    <group ref={burst} visible={false} position={[0, .13, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}><ringGeometry args={[.35, .39, 40]}/><meshBasicMaterial color="#ffe1a0" transparent opacity={.75} depthWrite={false}/></mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]} raycast={noRaycast}><ringGeometry args={[.49, .52, 4]}/><meshBasicMaterial color="#c3e1c9" transparent opacity={.6} depthWrite={false}/></mesh>
    </group>
    {reaction && (reaction.damage > 0 || reaction.absorbed > 0 || reaction.invulnerable || reaction.promotion) && <Html portal={htmlPortal} position={[0, 2.05, 0]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}><span className={`scene-impact ${reaction.promotion ? 'promotion' : reaction.damage ? 'wound' : 'ward'}`} ref={floating}>{reaction.promotion ? '✦' : <>{reaction.damage ? `−${reaction.damage}` : ''}{reaction.absorbed ? ` ⬡${reaction.absorbed}` : ''}{reaction.invulnerable ? '◇' : ''}</>}</span></Html>}
    {unit.hp > 0 && (selected || unit.shield > 0 || unit.invulnerable > 0) && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, .015, 0]} raycast={noRaycast}><ringGeometry args={[.38, .42, 32]}/><meshBasicMaterial color={unit.invulnerable ? '#a4e6e4' : unit.shield ? '#b4d7b2' : '#f1d393'} transparent opacity={.9}/></mesh>}
  </group>
    {/* Anchor the counters to the destination. Two moving labels would cross
        each other on a relay and cross the loss numbers on a retreat. */}
    {unit.hp > 0 && <group position={position} scale={.84}>
      <Html portal={htmlPortal} position={study ? [0, .04, 0] : [.46, .04, .35]} distanceFactor={study ? .024 : undefined} center zIndexRange={[3, 0]} className="scene-hp-wrap" style={{ pointerEvents: 'none' }}><span data-health-for={unit.id} className={`scene-hp ${unit.activated ? 'spent' : ''}`}><b>{unit.hp}</b>{unit.burn && <em className="burn-counter">♨{unit.burn}</em>}{unit.shield > 0 && <em>⬡{unit.shield}</em>}{unit.invulnerable > 0 && <em>◇{unit.invulnerable}</em>}{unit.attackBonus > 0 && <em>+{unit.attackBonus}</em>}{unit.armorTip && <em>⌁</em>}{unit.activated && <i>✓</i>}</span></Html>
    </group>}
  </>;
}

function Enemy({ boss, reduced, rest, feedback, onSquare, targets, disabled, htmlPortal }: {
  boss: Boss; reduced: boolean; rest: boolean; feedback: BattleFeedback | null;
  onSquare: ModelSquareHandler; targets: number[]; disabled?: boolean; htmlPortal: RefObject<HTMLElement>;
}) {
  const { scene } = useGLTF(modelUrl(boss.id));
  const hover = useBoardHover(disabled);
  const model = useOwnedModel(scene);
  const group = useRef<T.Group>(null), motion = useRef<T.Group>(null), floating = useRef<HTMLSpanElement>(null), age = useRef(10);
  const definition = BOSSES[boss.id], position = at(boss.anchor);
  position[0] += (definition.width - 1) / 2; position[2] -= (definition.height - 1) / 2;
  const initial = useRef(position);
  useEffect(() => { age.current = feedback ? 0 : 10; }, [feedback]);
  useEffect(() => {
    eachMaterial(model, material => {
      if (material.name === 'boss_armour') {
        const armour = { leviathan: '#397b7b', oracle: '#8993b1', furnace: '#654a3a', pulsar: '#8b4857' }[boss.id as string] ?? '#53666b';
        material.color.set(rest ? '#647f74' : boss.armor ? armour : '#4e4842');
        material.roughness = boss.armor ? .55 : .95;
        material.emissive.set(rest ? '#304c3e' : '#000000'); material.emissiveIntensity = rest ? .18 : 0;
      }
      if (material.name === 'boss_heart') {
        material.emissive.set(boss.hp <= 0 ? '#000000' : rest ? '#9cdbb3' : '#e0a566');
        material.emissiveIntensity = boss.hp <= 0 ? 0 : rest ? .65 : boss.armor ? .7 : 1.4;
      }
      if (material.name === 'armour_fracture') {
        material.color.set(boss.armor ? '#2b4149' : '#d09960');
        material.emissive.set(boss.armor ? '#000000' : '#b46a35'); material.emissiveIntensity = boss.armor ? 0 : .8;
      }
      material.userData.baseEmissive = material.emissive.clone(); material.userData.baseIntensity = material.emissiveIntensity;
    });
  }, [model, boss.armor, boss.hp, rest]);
  useFrame(({ clock }, delta) => {
    if (!group.current) return;
    age.current += delta;
    const time = age.current, smooth = reduced ? 1 : 1 - Math.exp(-delta * 8);
    group.current.position.lerp(new T.Vector3(...position), smooth);
    group.current.rotation.z = T.MathUtils.lerp(group.current.rotation.z, boss.hp <= 0 ? Math.PI / 2.6 : 0, smooth);
    group.current.scale.lerp(new T.Vector3().setScalar(boss.hp <= 0 ? .86 : 1), smooth);
    const hit = !!feedback && (feedback.bossDamage > 0 || feedback.bossArmor > 0);
    const pulse = !reduced && time < .45 ? Math.sin(Math.PI * time / .45) : 0;
    if (motion.current) {
      motion.current.rotation.z = hit ? pulse * .075 : 0;
      motion.current.rotation.x = feedback?.bossStrike ? pulse * .11 : 0;
      const alive = boss.hp > 0 && !reduced;
      const idle = alive ? Math.sin(clock.elapsedTime * (rest ? .8 : 1.5)) : 0;
      motion.current.position.y = (feedback?.bossStrike ? pulse * .07 : 0) + (boss.id === 'oracle' ? idle * .035 : 0);
      if (boss.id === 'leviathan') motion.current.rotation.z += idle * .015;
      if (boss.id === 'oracle') motion.current.rotation.y = alive ? Math.sin(clock.elapsedTime * .55) * .13 : 0;
      if (boss.id === 'pulsar') {
        motion.current.rotation.y = alive ? clock.elapsedTime * (.18 + .6 * (1 - boss.hp / boss.maxHp)) : 0;
        motion.current.position.y += idle * .035;
      }
      if (boss.id === 'furnace') motion.current.scale.y = 1 + Math.max(0, idle) * .012;
    }
    if (floating.current) { floating.current.style.opacity = String(reduced ? time < .85 ? 1 : 0 : Math.max(0, 1 - time / .95)); floating.current.style.transform = reduced ? 'none' : `translateY(${-time * 17}px)`; }
    const orbit = model.getObjectByName('oracle_orbits');
    if (orbit) orbit.rotation.y = reduced || boss.hp <= 0 ? 0 : clock.elapsedTime * (rest ? .12 : .28);
    eachMaterial(model, material => {
      const color = material.userData.baseEmissive as T.Color | undefined;
      if (color) material.emissive.copy(color);
      material.emissiveIntensity = Number(material.userData.baseIntensity ?? 0);
      if (hit && time < .6) { material.emissive.lerp(new T.Color(feedback!.bossDamage ? '#d7774e' : '#e5c380'), reduced ? .5 : 1 - time / .6); material.emissiveIntensity += reduced ? .3 : (1 - time / .6) * .75; }
    });
  });
  const click = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation(); if (disabled) return;
    const body = bossCells(boss);
    const nearest = body.slice().sort((a, b) => {
      const ap = at(a), bp = at(b);
      return Math.hypot(ap[0] - event.point.x, ap[2] - event.point.z) - Math.hypot(bp[0] - event.point.x, bp[2] - event.point.z);
    })[0];
    onSquare(targets.includes(nearest) ? nearest : targets.find(square => body.includes(square)) ?? nearest, event);
  };
  return <group ref={group} position={initial.current} onClick={click} {...hover}>
    <group ref={motion}><primitive object={model}/></group>
    {feedback && (feedback.bossArmor > 0 || feedback.bossDamage > 0) && <Html portal={htmlPortal} position={[0, 2.75, 0]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}><span className="scene-impact boss-impact" ref={floating}>{feedback.bossArmor > 0 ? `⬡ −${feedback.bossArmor}` : ''}{feedback.bossDamage > 0 ? ` ♥ −${feedback.bossDamage}` : ''}</span></Html>}
  </group>;
}

function FireCell({ square, reduced }: { square: number; reduced: boolean }) {
  const group = useRef<T.Group>(null), material = useRef<T.MeshBasicMaterial>(null), position = at(square);
  useFrame(({ clock }) => {
    if (group.current) group.current.scale.y = reduced ? 1 : 1 + Math.sin(clock.elapsedTime * 4 + square) * .13;
    if (material.current) material.current.opacity = reduced ? .65 : .6 + Math.sin(clock.elapsedTime * 3 + square) * .1;
  });
  return <group ref={group} position={[position[0], .12, position[2]]}>
    <mesh position={[-.17, .12, .09]} raycast={noRaycast}><coneGeometry args={[.13, .32, 5]}/><meshBasicMaterial ref={material} color="#f4c478" transparent opacity={.65} depthWrite={false}/></mesh>
    <mesh position={[.14, .08, -.11]} raycast={noRaycast}><coneGeometry args={[.095, .22, 4]}/><meshBasicMaterial color="#e99259" transparent opacity={.6} depthWrite={false}/></mesh>
  </group>;
}
function ActionMarker({ kind, study }: { kind: BoardMarker; study: boolean }) {
  // Draw last and without depth testing: a valid occupied target must not vanish
  // below its piece or the boss. Dark backing provides contrast on every tile.
  const color = kind === 'selected' || kind === 'guide' || kind === 'attack' ? '#f6cf7a' : '#fff0c4';
  const ink = (fill: string) => <meshBasicMaterial color={fill} toneMapped={false} transparent opacity={1} depthTest={false} depthWrite={false}/>;
  if (kind === 'move') return <group position={[0, .14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
    <mesh renderOrder={120} raycast={noRaycast}><circleGeometry args={[.20, 32]}/>{ink('#112a30')}</mesh>
    <mesh renderOrder={121} raycast={noRaycast}><circleGeometry args={[.135, 32]}/>{ink(color)}</mesh>
  </group>;
  if (kind === 'guide') return <group position={[0, .14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
    {[-1, 1].flatMap(x => [-1, 1].flatMap(y => [
      <group key={`${x}-${y}-h`} position={[x * .30, y * .405, 0]}><mesh renderOrder={120} raycast={noRaycast}><planeGeometry args={[.32, .18]}/>{ink('#112a30')}</mesh><mesh renderOrder={121} raycast={noRaycast}><planeGeometry args={[.27, .075]}/>{ink(color)}</mesh></group>,
      <group key={`${x}-${y}-v`} position={[x * .405, y * .30, 0]}><mesh renderOrder={120} raycast={noRaycast}><planeGeometry args={[.18, .32]}/>{ink('#112a30')}</mesh><mesh renderOrder={121} raycast={noRaycast}><planeGeometry args={[.075, .27]}/>{ink(color)}</mesh></group>,
    ]))}
  </group>;
  return <group position={[0, .14, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
    <mesh renderOrder={120} raycast={noRaycast}><ringGeometry args={[.40, .70, 4]}/>{ink('#112a30')}</mesh>
    <mesh renderOrder={121} raycast={noRaycast}><ringGeometry args={study && kind === 'target' ? [.50, .645, 4] : [.52, .63, 4]}/>{ink(color)}</mesh>
    {kind === 'attack' && <mesh renderOrder={122} rotation={[0, 0, -Math.PI / 4]} raycast={noRaycast}><ringGeometry args={[.20, .25, 4]}/>{ink(color)}</mesh>}
  </group>;
}
function ResponseEffects({ feedback, reduced, boss }: { feedback: BattleFeedback | null; reduced: boolean; boss: Boss }) {
  const group = useRef<T.Group>(null), fracture = useRef<T.Mesh>(null), age = useRef(10);
  useEffect(() => { age.current = feedback ? 0 : 10; }, [feedback]);
  useFrame((_, delta) => {
    age.current += delta;
    if (!group.current) return;
    group.current.visible = age.current < .8;
    group.current.traverse(object => { if (object instanceof T.Mesh && object.material instanceof T.MeshBasicMaterial) object.material.opacity = reduced ? .65 : Math.max(0, .8 - age.current); });
    if (fracture.current) fracture.current.scale.setScalar(reduced ? 1 : 1 + age.current * .8);
  });
  if (!feedback) return null;
  const center = at(boss.anchor), definition = BOSSES[boss.id]; center[0] += (definition.width - 1) / 2; center[2] -= (definition.height - 1) / 2;
  return <group ref={group}>
    {feedback.rays.map((ray, index) => {
      const a = at(ray[0]), b = at(ray.at(-1)!), length = Math.hypot(b[0] - a[0], b[2] - a[2]) + .7;
      return <mesh key={`ray${index}`} position={[(a[0] + b[0]) / 2, .22, (a[2] + b[2]) / 2]} rotation={[0, Math.atan2(b[0] - a[0], b[2] - a[2]), 0]} raycast={noRaycast}><boxGeometry args={[.075, .06, length]}/><meshBasicMaterial color="#f6ce99" transparent opacity={.75} depthWrite={false}/></mesh>;
    })}
    {feedback.fire.map(square => { const position = at(square); return <mesh key={`fire${square}`} position={[position[0], .12, position[2]]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}><ringGeometry args={[.24, .43, 8]}/><meshBasicMaterial color="#ffd197" transparent opacity={.7} depthWrite={false}/></mesh>; })}
    {feedback.bossArmorBroken && <mesh ref={fracture} position={[center[0], .14, center[2]]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}><ringGeometry args={[.8, .86, 8]}/><meshBasicMaterial color="#ffe5a3" transparent opacity={.8} depthWrite={false}/></mesh>}
  </group>;
}

function Arena({ palette }: { palette: typeof materials.ivory }) {
  return <group>
    <mesh position={[0, -.24, 0]} receiveShadow raycast={noRaycast}><boxGeometry args={[8.7, .48, 8.7]}/><meshStandardMaterial color={palette.base} roughness={.85}/></mesh>
    <mesh position={[0, -.48, 0]} raycast={noRaycast}><boxGeometry args={[8.93, .11, 8.93]}/><meshStandardMaterial color={palette.trim} metalness={.62} roughness={.43}/></mesh>
    <mesh position={[0, -.59, 0]} raycast={noRaycast}><boxGeometry args={[8.67, .12, 8.67]}/><meshStandardMaterial color="#162f36" roughness={.9}/></mesh>
    {[-1, 1].map(sign => <group key={sign}>
      <mesh position={[sign * 4.16, .015, 0]} receiveShadow raycast={noRaycast}><boxGeometry args={[.25, .17, 8.55]}/><meshStandardMaterial color={palette.base} roughness={.72}/></mesh>
      <mesh position={[0, .015, sign * 4.16]} receiveShadow raycast={noRaycast}><boxGeometry args={[8.55, .17, .25]}/><meshStandardMaterial color={palette.base} roughness={.72}/></mesh>
      <mesh position={[sign * 4.27, .105, 0]} raycast={noRaycast}><boxGeometry args={[.025, .015, 8.5]}/><meshStandardMaterial color={palette.trim} metalness={.7} roughness={.36}/></mesh>
      <mesh position={[0, .105, sign * 4.27]} raycast={noRaycast}><boxGeometry args={[8.5, .015, .025]}/><meshStandardMaterial color={palette.trim} metalness={.7} roughness={.36}/></mesh>
    </group>)}
    {[-1, 1].flatMap(x => [-1, 1].map(z => <group key={`${x}-${z}`} position={[x * 4.23, .1, z * 4.23]}>
      <mesh raycast={noRaycast}><cylinderGeometry args={[.18, .24, .19, 8]}/><meshStandardMaterial color={palette.trim} metalness={.65} roughness={.4}/></mesh>
      <mesh position={[0, .12, 0]} raycast={noRaycast}><octahedronGeometry args={[.08]}/><meshStandardMaterial color="#a0c9b9" emissive="#78a391" emissiveIntensity={.4} roughness={.25}/></mesh>
    </group>))}
  </group>;
}

// A pale tip and dark backing keep the diagonal arrow visible on all three board materials.
const shadowArrow = new T.Shape();
shadowArrow.moveTo(-.035, .26); shadowArrow.lineTo(.035, .26); shadowArrow.lineTo(.035, .76);
shadowArrow.lineTo(.14, .76); shadowArrow.lineTo(0, .98); shadowArrow.lineTo(-.14, .76);
shadowArrow.lineTo(-.035, .76); shadowArrow.closePath();

const shadowProfile = [
  [0, 0], [.28, 0], [.32, .035], [.32, .065], [.26, .095],
  [.265, .13], [.22, .155], [.17, .23], [.115, .36], [.108, .43],
  [.175, .455], [.185, .49], [.14, .515], [.08, .53], [0, .53],
].map(([radius, height]) => new T.Vector2(radius, height));

function ShadowSculpture() {
  return <group>
    <mesh raycast={noRaycast}><latheGeometry args={[shadowProfile, 40]}/>
      <meshStandardMaterial color="#513b69" roughness={.32} metalness={.38}/></mesh>
    {[.065, .47].map((height, i) => <mesh key={height} position={[0,height,0]} rotation={[Math.PI/2,0,0]} raycast={noRaycast}>
      <torusGeometry args={[i ? .179 : .307,.013,8,36]}/><meshStandardMaterial color="#d7bddf" metalness={.55} roughness={.23}/>
    </mesh>)}
    <mesh position={[0,.66,0]} raycast={noRaycast}><sphereGeometry args={[.18,32,20]}/>
      <meshPhysicalMaterial color="#74518e" roughness={.19} metalness={.32} clearcoat={.9} iridescence={.55} emissive="#583369" emissiveIntensity={.26}/></mesh>
    <mesh position={[0,.66,0]} rotation={[1.2,.7,-.72]} raycast={noRaycast}><torusGeometry args={[.225,.012,8,48]}/>
      <meshStandardMaterial color="#e2c9ea" metalness={.45} roughness={.26}/></mesh>
    <mesh position={[.174,.80,.018]} raycast={noRaycast}><octahedronGeometry args={[.036]}/><meshBasicMaterial color="#ffe7ff"/></mesh>
    <mesh position={[0,.32,.14]} scale={[.64,1.35,.55]} raycast={noRaycast}><octahedronGeometry args={[.073]}/>
      <meshStandardMaterial color="#f0cdff" emissive="#ae81db" emissiveIntensity={.7}/></mesh>
  </group>;
}

function ShadowFlight({ from, to, reduced }: { from: number; to: number; reduced: boolean }) {
  const flight = useRef<T.Group>(null), body = useRef<T.Group>(null), dust = useRef<T.Group>(null);
  const age = useRef(0);
  const start = at(from), end = at(to);
  useEffect(() => {
    body.current?.traverse(object => { if (object instanceof T.Mesh) object.material.transparent = true; });
  }, []);
  useFrame((_, delta) => {
    if (!flight.current || !body.current || !dust.current) return;
    age.current += delta;
    const t = reduced ? 1 : Math.min(age.current / .9, 1);
    flight.current.position.set(start[0] + (end[0] - start[0]) * t, start[1] + Math.sin(t * Math.PI) * .94, start[2] + (end[2] - start[2]) * t);
    body.current.visible = !reduced && t < 1;
    body.current.rotation.z = -(end[0] - start[0]) * Math.sin(t * Math.PI) * .19;
    const fade = 1 - T.MathUtils.smoothstep(t, .35, 1);
    if (body.current.visible) body.current.traverse(object => {
      if (object instanceof T.Mesh) object.material.opacity = fade;
    });
    const spread = reduced ? .7 : T.MathUtils.smoothstep(t, .28, 1);
    dust.current.scale.setScalar(.32 + spread * 1.65);
    const opacity = reduced ? .85 : Math.sin(spread * Math.PI);
    dust.current.children.forEach(spark => { ((spark as T.Mesh).material as T.MeshBasicMaterial).opacity = opacity; });
  });
  return <group ref={flight} name={'shadow-flight-' + squareName(from) + '-' + squareName(to)} position={reduced ? end : start}>
    <group ref={body} visible={!reduced}><ShadowSculpture/></group>
    <group ref={dust} position={[0,.4,0]}>
      {Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[Math.cos(i * 2.4) * .26, (i % 5 - 2) * .13, Math.sin(i * 2.4) * .26]} raycast={noRaycast}>
        <octahedronGeometry args={[.025 + (i % 3) * .012]}/><meshBasicMaterial color={i % 2 ? '#f5daff' : '#c9aeef'} transparent opacity={0} depthWrite={false}/>
      </mesh>)}
    </group>
  </group>;
}

function ShadowPawn({ square }: { square: number }) {
  return <group position={at(square)} name={'shadow-pawn-' + squareName(square)}>
    <ShadowSculpture/>
    {shadowThreats(square).map(target => <group key={target} rotation={[0,target%8>square%8 ? Math.PI/4 : -Math.PI/4,0]}>
      <mesh position={[0,.012,0]} rotation={[Math.PI/2,0,0]} raycast={noRaycast}>
        <shapeGeometry args={[shadowArrow]}/><meshBasicMaterial side={T.DoubleSide} color="#301c43"/>
      </mesh>
      <mesh position={[0,.017,.05]} scale={[.63,.88,1]} rotation={[Math.PI/2,0,0]} raycast={noRaycast}>
        <shapeGeometry args={[shadowArrow]}/><meshBasicMaterial side={T.DoubleSide} color="#f0ceff"/>
      </mesh>
    </group>)}
  </group>;
}

function Scene(p: BoardProps & { htmlPortal: RefObject<HTMLElement> }) {
  const htmlPortal = p.htmlPortal;
  const lastZoom = useRef(0);
  useFrame(({camera}) => {
    if (camera.zoom !== lastZoom.current) {
      lastZoom.current = camera.zoom;
      htmlPortal.current.style.setProperty('--cell-size', camera.zoom + 'px');
    }
  });
  const body = bossCells(p.state.boss), palette = materials[p.theme ?? 'ivory'];
  const previous = useRef(p.state);
  const feedback = useMemo(() => battleFeedback(previous.current, p.state), [p.state]);
  const wave = useShadowMisses(feedback, !!p.reducedMotion);
  useEffect(() => { previous.current = p.state; }, [p.state]);
  const hover = useBoardHover(p.disabled);
  const selectedSquare = p.state.units.find(unit => unit.id === p.selected)?.square;
  const modelSquare: ModelSquareHandler = (fallback, event) => {
    // A tall neighboring model may cover the screen position of a marked cell
    // (the king on e1 covers the tutorial pawn on e2). Its visible action cue
    // takes precedence; unmarked clicks keep the original hit. Tiles use the
    // same plane so a raised frame edge cannot choose the neighboring tile.
    const point = event.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -.14), new T.Vector3());
    const file = point ? Math.floor(point.x + 4) : -1, rank = point ? Math.floor(4 - point.z) : -1;
    const square = rank * 8 + file;
    p.onSquare(file >= 0 && file < 8 && rank >= 0 && rank < 8 && boardMarker(p, square) ? square : fallback);
  };
  return <>
    <ChessCameraRig reduced={p.reducedMotion} crown={2.2} rim={9.2}/>
    <KeyboardSquare host=".board-scene" />
    <ambientLight intensity={.75}/><hemisphereLight args={['#d5e5df', '#263b40', 1.5]}/>
    <directionalLight position={[-4, 9, 6]} intensity={2.8} color="#fff0cf" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-bias={-.0008}/>
    <directionalLight position={[3, 5, -5]} intensity={1.7} color="#9fc8d0"/>
    <pointLight position={[0, 3, -3]} intensity={12} distance={9} color="#ddb47b"/>
    <Arena palette={palette}/>
    {Array.from({ length: 64 }, (_, square) => {
      const position = at(square), threat = bossThreatAt(p, square), selected = selectedSquare === square, fire = p.state.fire.includes(square), marker = boardMarker(p, square);
      return <group key={square} position={[position[0], 0, position[2]]}>
        <mesh receiveShadow onClick={event => { event.stopPropagation(); if (!p.disabled) modelSquare(square, event); }} {...hover}>
          <boxGeometry args={[.976, .18, .976]}/><meshStandardMaterial color={selected ? '#c0a269' : (Math.floor(square / 8) + square % 8) % 2 ? palette.light : palette.dark} roughness={palette.roughness}/>
        </mesh>
        {(threat || fire) && <mesh position={[0, .094, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}><planeGeometry args={[.91, .91]}/><meshBasicMaterial color={fire ? '#d89652' : '#b96d59'} transparent opacity={fire ? .43 : .27} depthWrite={false}/></mesh>}
        {threat && [-.25, 0, .25].map((x, i) => <mesh key={i} position={[x, .098, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} raycast={noRaycast}><planeGeometry args={[.032, .7]}/><meshBasicMaterial color={fire ? '#f2c88c' : '#dfad8f'} transparent opacity={.65} depthWrite={false}/></mesh>)}
        {body.includes(square) && <mesh position={[0, .096, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} raycast={noRaycast}><ringGeometry args={[.61, .64, 4]}/><meshBasicMaterial color="#e0ba78" transparent opacity={.55} depthWrite={false}/></mesh>}
        {p.losses?.[square] && <Html portal={htmlPortal} position={[.3864, .144, -.195]} center zIndexRange={[3, 0]} style={{ pointerEvents: 'none' }}>
          <DamageBadge square={square} value={p.losses[square]} lang={p.lang}/>
        </Html>}
        {marker && <ActionMarker kind={marker} study={p.state.mode === 'tutorial'}/>}
      </group>;
    })}
    {Array.from({ length: 8 }, (_, i) => <group key={`coords${i}`}><Html portal={htmlPortal} position={[i - 3.5, .13, 4.18]} center zIndexRange={[1, 0]} style={{ pointerEvents: 'none' }}><span className="scene-coordinate">{String.fromCharCode(97 + i)}</span></Html><Html portal={htmlPortal} position={[-4.19, .13, 3.5 - i]} center zIndexRange={[1, 0]} style={{ pointerEvents: 'none' }}><span className="scene-coordinate">{i + 1}</span></Html></group>)}
    {p.state.shadowPawns?.map(square => <ShadowPawn key={square} square={square}/>)}
    {wave?.shadowMisses.map(({from,to}) => <ShadowFlight key={wave.key + "-" + from} from={from} to={to} reduced={!!p.reducedMotion}/>)}
    {p.state.fire.map(square => <FireCell key={square} square={square} reduced={!!p.reducedMotion}/>)}
    <ResponseEffects feedback={feedback} reduced={!!p.reducedMotion} boss={p.state.boss}/>
    <Suspense fallback={null}>
      <Enemy htmlPortal={htmlPortal} key={p.state.boss.id} boss={p.state.boss} reduced={!!p.reducedMotion} rest={p.state.intent.rest} feedback={feedback} onSquare={modelSquare} targets={p.attackTargets} disabled={p.disabled}/>
      {p.state.units.map(unit => <Figure study={p.lessonBadges} htmlPortal={htmlPortal} key={unit.id} unit={unit} selected={unit.id === p.selected} reduced={!!p.reducedMotion} theme={p.theme ?? 'ivory'} reaction={feedback?.units[unit.id]} onSquare={modelSquare} disabled={p.disabled}/>)}
    </Suspense>
  </>;
}

// The canvas has its own React root. Waiting only inside that root would
// leave an empty arena under an already actionable lesson when a boss changes.
function LessonModel({ name }: { name: string }) {
  useGLTF(modelUrl(name));
  return null;
}

export function LessonBoard3D(p: BoardProps) {
  useEffect(() => {
    // Warm subsequent fights without making the Warden depend on their files.
    for (const name of [...Object.values(names), 'sentinel', 'regent', 'spire']) useGLTF.preload(modelUrl(name));
  }, []);
  const required = new Set([p.state.boss.id, ...p.state.units.map(unit => names[unit.type])]);
  return <Suspense fallback={<Board2D {...p}/>}>
    {[...required].map(name => <LessonModel key={name} name={name}/>)}
    <Board3D {...p}/>
  </Suspense>;
}

export function Board3D(p: BoardProps) {
  const [lost, setLost] = useState(false), [focus, setFocus] = useState(4);
  const [density, setDensity] = useState(1);
  const keyboard = useRef<HTMLDivElement>(null);
  const [htmlPortal, setHtmlPortal] = useState<RefObject<HTMLElement> | null>(null);
  const attachHtmlPortal = useCallback((element: HTMLDivElement | null) => {
    // Retain the target even after its DOM wrapper detaches: R3F can finish its
    // own teardown later. React owns this empty layer; only Drei owns its children.
    if (element) setHtmlPortal(current => current?.current === element ? current : { current: element });
  }, []);
  const onLost = useCallback(() => setLost(true), []);
  if (lost) return <><div className="board-scene-fallback-note" role="status">{copy[p.lang].fallback3d}</div><Board2D {...p}/></>;
  return <div className="board-scene" data-testid="board-3d">
    <div ref={attachHtmlPortal} className="scene-html-layer" data-testid="board-3d-labels" aria-hidden="true"/>
    {htmlPortal && <Canvas orthographic shadows resize={{ debounce: 0 }} dpr={density} camera={{ position: [0, 11.8, 10.4], zoom: 45, near: .1, far: 80 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => { gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12; }}>
      <BoardSampling onDensity={setDensity} supersample={false}/><ContextWatch onLost={onLost}/><Scene {...p} htmlPortal={htmlPortal}/>
    </Canvas>}
    <div ref={keyboard} className="scene-keyboard-grid" role="grid" aria-label={p.lang === 'ru' ? 'Доступная доска' : 'Accessible board'} aria-disabled={!!p.disabled}>
      {Array.from({ length: 8 }, (_, row) => <div key={row} role="row">{Array.from({ length: 8 }, (_, file) => {
        const square = (7 - row) * 8 + file, unit = p.state.units.find(item => item.square === square);
        return <button type="button" role="gridcell" key={square} onClick={() => !p.disabled && p.onSquare(square)} aria-selected={unit?.id === p.selected} tabIndex={square === focus ? 0 : -1} onFocus={() => setFocus(square)} aria-label={squareLabel(p, square)} data-square={squareName(square)}
          data-shadow-pawn={p.state.shadowPawns?.includes(square) || undefined} data-shadow-threat={shadowSources(p.state, square).length > 0 || undefined} onKeyDown={event => {
          const next = nextBoardSquare(square, event.key, event.ctrlKey || event.metaKey);
          if (next !== null) { event.preventDefault(); setFocus(next); keyboard.current?.querySelector<HTMLButtonElement>(`[data-square="${squareName(next)}"]`)?.focus({ preventScroll: true }); }
        }}>{squareName(square)}</button>;
      })}</div>)}
    </div>
  </div>;
}
