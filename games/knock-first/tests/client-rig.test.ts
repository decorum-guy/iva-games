import {anchorDownedOperative,OPERATIVE_EYE_LOCAL,OPERATIVE_SOLE_LOCAL} from '../src/client/downedPresentation';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { poseHeroCarryShoulders, restoreRigPose, solveArmGrip, solveCarryStance, solvePalmGrip, solveToolContact } from '../src/client/rig';
import { getLevel, RESONATOR_STRIKE_HEIGHT_OFFSET } from '../src/core/level';
import { batteryPresentation } from '../src/client/batteryPresentation';
import type { PublicBattery } from '../src/core/types';

interface GltfNode { name?: string; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }
interface GltfAccessor { bufferView: number; byteOffset?: number; count: number; type: string; componentType: number }
interface GltfAnimation { name: string; samplers: { input: number; output: number; interpolation?: string }[]; channels: { sampler: number; target: { node: number; path: 'translation' | 'rotation' | 'scale' } }[] }
interface GltfFile { meshes: { primitives: { attributes: Record<string, number> }[] }[]; skins: { joints: number[]; inverseBindMatrices: number }[]; nodes: (GltfNode & { mesh?: number; skin?: number })[]; scenes: { nodes: number[] }[]; scene?: number; accessors: GltfAccessor[]; bufferViews: { byteOffset?: number; byteStride?: number }[]; animations: GltfAnimation[] }

/** Read actual exported joints and animation channels. No GPU, DOM or simulated rendered frames. */
function actualCarryRig(name: 'arms' | 'operative' | 'striker' | 'resonator', clipName = 'carry', time = 0.5, weight = 1): THREE.Group {
  const bytes = readFileSync(new URL(`../public/knock-first/models/${name}.glb`, import.meta.url));
  const jsonLength = bytes.readUInt32LE(12);
  const file = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString()) as GltfFile;
  const binary = bytes.subarray(28 + jsonLength);
  const nodes = file.nodes.map(node => {
    const object = new THREE.Object3D(); object.name = node.name ?? '';
    if (node.matrix) new THREE.Matrix4().fromArray(node.matrix).decompose(object.position, object.quaternion, object.scale);
    else {
      if (node.translation) object.position.fromArray(node.translation);
      if (node.rotation) object.quaternion.fromArray(node.rotation);
      if (node.scale) object.scale.fromArray(node.scale);
    }
    return object;
  });
  file.nodes.forEach((node, index) => { for (const child of node.children ?? []) nodes[index].add(nodes[child]); });
  const root = new THREE.Group();
  root.userData.glb = { file, binary, nodes };
  for (const node of file.scenes[file.scene ?? 0].nodes) root.add(nodes[node]);
  const values = (index: number): number[] => {
    const accessor = file.accessors[index], view = file.bufferViews[accessor.bufferView];
    if (accessor.componentType !== 5126) throw new Error('Expected exported float animation');
    const size = accessor.type === 'VEC4' ? 4 : accessor.type === 'VEC3' ? 3 : 1;
    const stride = view.byteStride ?? size * 4, start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return Array.from({ length: accessor.count * size }, (_, i) => binary.readFloatLE(start + Math.floor(i / size) * stride + i % size * 4));
  };
  const carry = file.animations?.find(animation => animation.name === clipName);
  if (!carry) { root.updateWorldMatrix(true, true); return root; }
  const tracks = carry.channels.map(channel => {
    const sampler = carry.samplers[channel.sampler], path = channel.target.path === 'translation' ? 'position' : channel.target.path === 'rotation' ? 'quaternion' : 'scale';
    const name = `${nodes[channel.target.node].uuid}.${path}`, times = values(sampler.input), output = values(sampler.output);
    const interpolation = sampler.interpolation === 'STEP' ? THREE.InterpolateDiscrete : THREE.InterpolateLinear;
    return path === 'quaternion' ? new THREE.QuaternionKeyframeTrack(name, times, output, interpolation) : new THREE.VectorKeyframeTrack(name, times, output, interpolation);
  });
  const mixer = new THREE.AnimationMixer(root); mixer.clipAction(new THREE.AnimationClip('carry', -1, tracks)).setEffectiveWeight(weight).play(); mixer.setTime(time); root.updateWorldMatrix(true, true);
  return root;
}

describe('actual GLB handle reach (CPU joint transforms)', () => {
  it('keeps the actual visible pipe circle at the authoritative aiming height', () => {
    const root = actualCarryRig('resonator'), pipe = getLevel('tutorial').resonators[0];
    root.position.set(pipe.position.x, pipe.position.y - 1.05, pipe.position.z); root.rotation.y = Math.PI / 2;
    root.updateWorldMatrix(true, true);
    expect(root.getObjectByName('KnockPoint')!.getWorldPosition(new THREE.Vector3()).y)
      .toBeCloseTo(pipe.position.y + RESONATOR_STRIKE_HEIGHT_OFFSET, 4);
  });
  for (const name of ['arms', 'operative'] as const) it(`${name}: both grips reach level handles at eight yaws and three ramp offsets`, () => {
    for (const angle of [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, -Math.PI / 4, -Math.PI / 2, -3 * Math.PI / 4]) for (const handle of [0, 1]) for (const uphill of [-0.31, 0, 0.31]) for (const look of name==='arms'?[-1.2,0,1.2]:[0]) {
      const root = actualCarryRig(name), yaw = angle + (handle === 0 ? -Math.PI / 2 : Math.PI / 2);
      const battery = new THREE.Vector3(3, 2.6, -7), side = handle === 0 ? -1 : 1;
      const feet = battery.clone().add(new THREE.Vector3(side * 0.93 * Math.cos(angle), uphill, -side * 0.93 * Math.sin(angle)));
      const parent = new THREE.Group(); parent.position.copy(feet); parent.rotation.y = yaw+look; parent.add(root);
      if (name === 'arms') {
        parent.position.y = Math.min(feet.y, battery.y) + 1.48;
        parent.position.add(new THREE.Vector3(Math.sin(yaw+look) * .08, 0, Math.cos(yaw+look) * .08));
      }
      parent.updateWorldMatrix(true, true);
      if (name === 'operative') solveCarryStance(root, Math.max(0, uphill));
      const center = battery.clone().add(new THREE.Vector3(side * 0.62 * Math.cos(angle), 0.65, -side * 0.62 * Math.sin(angle)));
      const crossbar = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(handle === 0 ? 0.065 : -0.065);
      for (const arm of ['left', 'right'] as const) {
        const target = center.clone().addScaledVector(crossbar, arm === 'left' ? -1 : 1);
        const orientation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
        const chain=['upper_arm','forearm','hand'].map(bone=>root.getObjectByName(`${arm}_${bone}`)!);
        const lengths=[chain[0].getWorldPosition(new THREE.Vector3()).distanceTo(chain[1].getWorldPosition(new THREE.Vector3())),chain[1].getWorldPosition(new THREE.Vector3()).distanceTo(chain[2].getWorldPosition(new THREE.Vector3()))];
        if(name==='arms')expect(solvePalmGrip(root,arm,target,orientation)).toBe(true);else solveArmGrip(root, arm, target);
        root.updateWorldMatrix(true, true);
        for(const i of [0,1])expect(chain[i].getWorldPosition(new THREE.Vector3()).distanceTo(chain[i+1].getWorldPosition(new THREE.Vector3()))).toBeCloseTo(lengths[i],6);
        if(name==='arms')expect(root.getObjectByName(arm==='left'?'PalmGrip_L':'PalmGrip_R')!.getWorldQuaternion(new THREE.Quaternion()).angleTo(orientation)).toBeLessThan(.00001);
        const wrist = root.getObjectByName(name==='arms'?(arm==='left'?'PalmGrip_L':'PalmGrip_R'):`${arm}_hand`)!.getWorldPosition(new THREE.Vector3());
        expect(wrist.distanceTo(target), `${name} ${arm}, yaw=${angle}, handle=${handle}, floorDelta=${uphill}`).toBeLessThan(0.005);
      }
      if (name === 'operative') for (const leg of ['left', 'right']) expect(root.getObjectByName(`${leg}_foot`)!.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(feet.y + 0.105, 3);
    }
  }, 30000);

  it('120 procedural stance frames do not accumulate pelvis or ankle drift', () => {
    const root = actualCarryRig('operative');
    const pelvis = root.getObjectByName('pelvis')!, original = pelvis.position.clone();
    const ankles = ['left_foot', 'right_foot'].map(name => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()));
    for (let frame = 0; frame < 120; frame++) {
      restoreRigPose(root); solveCarryStance(root, 0.31); root.updateWorldMatrix(true, true);
      for (const [index, name] of ['left_foot', 'right_foot'].entries()) expect(root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()).distanceTo(ankles[index])).toBeLessThan(0.005);
    }
    restoreRigPose(root); expect(pelvis.position.distanceTo(original)).toBeLessThan(0.000001);
  });

  it('lower solo-drag handles remain reachable by actual hero and operative palms', () => {
    for (const name of ['arms', 'operative'] as const) for (const handle of [0, 1]) for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const level = getLevel('tutorial'), floor = level.floors.find(f => f.zoneId === level.safeZoneId)!;
      const battery: PublicBattery = { id: 'solo', position: { x: floor.x, y: floor.y, z: floor.z }, yaw: angle, zoneId: floor.zoneId, holders: handle === 0 ? ['carrier', null] : [null, 'carrier'], installed: false, socket: null, revision: 0, obstruction: null };
      const pose = batteryPresentation(battery, level), side = handle === 0 ? -1 : 1;
      const lowering = Math.max(0, floor.y - (pose.position.y - .33)), yaw = angle + side * Math.PI / 2;
      const root = actualCarryRig(name), parent = new THREE.Group(); parent.add(root);
      parent.position.set(floor.x + side * .93 * Math.cos(angle), floor.y, floor.z - side * .93 * Math.sin(angle)); parent.rotation.y = yaw;
      if (name === 'arms') {
        parent.position.y += 1.48 - lowering;
        parent.position.add(new THREE.Vector3(Math.sin(yaw) * .08, 0, Math.cos(yaw) * .08));
        poseHeroCarryShoulders(root);
      } else solveCarryStance(root, lowering);
      parent.updateWorldMatrix(true, true);
      const center = new THREE.Vector3(side * .62, .32, 0).applyQuaternion(pose.quaternion).add(pose.position);
      const crossbar = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.quaternion).multiplyScalar(handle === 0 ? .065 : -.065);
      const orientation = pose.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * Math.PI / 2));
      for (const arm of ['left', 'right'] as const) {
        const target = center.clone().addScaledVector(crossbar, arm === 'left' ? -1 : 1);
        if (name === 'arms') solvePalmGrip(root, arm, target, orientation);
        else solveArmGrip(root, arm, target, orientation);
        const grip = root.getObjectByName(name === 'arms' ? arm === 'left' ? 'PalmGrip_L' : 'PalmGrip_R' : `${arm}_hand`)!;
        root.updateWorldMatrix(true, true);
        expect(grip.getWorldPosition(new THREE.Vector3()).distanceTo(target), `${name}/${handle}/${angle}/${arm}`).toBeLessThan(.005);
      }
    }
  });
});

// A named endpoint alone is insufficient: test the actual equipped frame.
it('the equipped striker working face points forward throughout the knock', () => {
  for (const time of [0, .1, .2, .3, .4, .5]) {
    const arms = actualCarryRig('arms', 'knock', time);
    const tool = actualCarryRig('striker');
    tool.position.set(.08, 0, 0); tool.rotation.z = Math.PI / 2;
    arms.getObjectByName('ToolGrip_R')!.add(tool); arms.updateWorldMatrix(true, true);
    const tip = tool.getObjectByName('StrikeTip')!.getWorldPosition(new THREE.Vector3());
    const rear = tool.getObjectByName('StrikeRear')!.getWorldPosition(new THREE.Vector3());
    expect(tip.sub(rear).normalize().dot(new THREE.Vector3(0, 0, -1))).toBeGreaterThan(.7);
  }
});


for(const [clip,side,radius] of [['idle','right',.016],['carry','right',.019],['carry','left',.019]] as const) it(`exported ${clip} ${side} finger surfaces wrap their handle without deep penetration`, () => {
  const root = actualCarryRig('arms', clip);
  const { file, binary, nodes } = root.userData.glb as { file: GltfFile; binary: Buffer; nodes: THREE.Object3D[] };
  const read = (index: number): number[] => {
    const a = file.accessors[index], v = file.bufferViews[a.bufferView];
    const size = a.type === 'MAT4' ? 16 : a.type === 'VEC4' ? 4 : 3;
    const bytes = a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? size * bytes;
    return Array.from({ length: a.count * size }, (_, i) => {
      const offset = start + Math.floor(i / size) * stride + i % size * bytes;
      return a.componentType === 5126 ? binary.readFloatLE(offset) : a.componentType === 5123 ? binary.readUInt16LE(offset) : binary.readUInt8(offset);
    });
  };
  const skin = file.skins[0], inverse = read(skin.inverseBindMatrices);
  const matrices = skin.joints.map((joint, i) => nodes[joint].matrixWorld.clone().multiply(new THREE.Matrix4().fromArray(inverse, i * 16)));
  const gripInverse = root.getObjectByName(side==='right'?'PalmGrip_R':'PalmGrip_L')!.matrixWorld.clone().invert();
  const mesh = file.meshes[file.nodes.find(node => node.skin === 0)!.mesh!];
  const contact = new Map<string, number[]>();
  for (const primitive of mesh.primitives) {
    const a = primitive.attributes; if (a.JOINTS_0 === undefined) continue;
    const position = read(a.POSITION), joints = read(a.JOINTS_0), weights = read(a.WEIGHTS_0);
    for (let i = 0; i < position.length / 3; i++) {
      let dominant = 0;
      for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + dominant]) dominant = k;
      const name = nodes[skin.joints[joints[i * 4 + dominant]]].name;
      if (!new RegExp(`^${side}_(index|middle|ring|pinky|thumb)`).test(name)) continue;
      const vertex = new THREE.Vector3().fromArray(position, i * 3), point = new THREE.Vector3();
      for (let k = 0; k < 4; k++) point.addScaledVector(vertex.clone().applyMatrix4(matrices[joints[i * 4 + k]]), weights[i * 4 + k]);
      point.applyMatrix4(gripInverse); if (Math.abs(point.x) > .075) continue;
      const finger = name.split('_')[1], radii = contact.get(finger) ?? [];
      radii.push(Math.hypot(point.y, point.z)); contact.set(finger, radii);
    }
  }
  for (const finger of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
    const radii = contact.get(finger)!;
    expect(radii.length).toBeGreaterThan(100);
    expect(Math.min(...radii), `${finger}: no deep handle penetration`).toBeGreaterThan(radius-.0015);
    expect(Math.min(...radii), `${finger}: no detached floating grasp`).toBeLessThan(radius+.004);
  }
});


it('the actual striking face reaches the surface with fixed arm segment lengths', () => {
  for (const distance of [.3, .6, .9]) for(const oblique of [false,true]) {
    const arms = actualCarryRig('arms', 'knock', .28), tool = actualCarryRig('striker');
    tool.position.set(.08, 0, 0); tool.rotation.z = Math.PI / 2;
    arms.getObjectByName('ToolGrip_R')!.add(tool); arms.updateWorldMatrix(true, true);
    const chain = ['right_upper_arm', 'right_forearm', 'right_hand'].map(name => arms.getObjectByName(name)!);
    const lengths = [0, 1].map(i => chain[i].getWorldPosition(new THREE.Vector3()).distanceTo(chain[i + 1].getWorldPosition(new THREE.Vector3())));
    const target = new THREE.Vector3(0, -.28, -distance), normal = new THREE.Vector3(0, 0, 1);
    solveToolContact(arms, tool, target, normal, 1, oblique?new THREE.Vector3(-.88,.48,0):undefined);
    const tip = tool.getObjectByName('StrikeTip')!.getWorldPosition(new THREE.Vector3());
    const rear = tool.getObjectByName('StrikeRear')!.getWorldPosition(new THREE.Vector3());
    expect(tip.distanceTo(target), `surface ${distance}m`).toBeLessThan(.003);
    expect(tip.clone().sub(rear).normalize().dot(normal)).toBeLessThan(-.999);
    for (const i of [0, 1]) expect(chain[i].getWorldPosition(new THREE.Vector3()).distanceTo(chain[i + 1].getWorldPosition(new THREE.Vector3()))).toBeCloseTo(lengths[i], 6);
  }
});


it('carry shoulder frame keeps actual palms on the bar through turns, ramp lowering and release', () => {
  for(const yaw of [-2.2,-1.57,-.9,.6])for(const floorDelta of [-.31,0,.31]){
    const rig=actualCarryRig('arms'),parent=new THREE.Group();parent.add(rig);
    parent.rotation.y=yaw;parent.position.y=Math.min(floorDelta,0)+1.48;
    parent.position.add(new THREE.Vector3(Math.sin(yaw)*.08,0,Math.cos(yaw)*.08));
    const original=rig.getObjectByName('left_upper_arm')!.position.clone();
    for(let frame=0;frame<6;frame++){
      restoreRigPose(rig);poseHeroCarryShoulders(rig);
      for(const [side,x] of [['left',-.065],['right',.065]] as const){
        const target=new THREE.Vector3(x,.65,-.31).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
        const orientation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
        const shoulder=rig.getObjectByName(side+'_upper_arm')!,elbow=rig.getObjectByName(side+'_forearm')!,hand=rig.getObjectByName(side+'_hand')!;
        const upperLength=shoulder.getWorldPosition(new THREE.Vector3()).distanceTo(elbow.getWorldPosition(new THREE.Vector3()));
        const lowerLength=elbow.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3()));
        solvePalmGrip(rig,side,target,orientation,new THREE.Vector3(side==='left'?-.05:.05,-1,.8));
        const palm=rig.getObjectByName(side==='left'?'PalmGrip_L':'PalmGrip_R')!;
        expect(palm.getWorldPosition(new THREE.Vector3()).distanceTo(target)).toBeLessThan(.005);
        expect(palm.getWorldQuaternion(new THREE.Quaternion()).angleTo(orientation)).toBeLessThan(.00001);
        expect(shoulder.getWorldPosition(new THREE.Vector3()).distanceTo(elbow.getWorldPosition(new THREE.Vector3()))).toBeCloseTo(upperLength,6);
        expect(elbow.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3()))).toBeCloseTo(lowerLength,6);
      }
    }
    restoreRigPose(rig);expect(rig.getObjectByName('left_upper_arm')!.position.distanceTo(original)).toBeLessThan(.000001);
  }
});


it('the actual downed operative eye matches the public low eye, with torso and feet behind it',()=>{
  for(const yaw of [0,Math.PI/2,-Math.PI/2,Math.PI]){
    const body=actualCarryRig('operative','down',1),root=new THREE.Group();root.position.set(3,2.6,-7);root.rotation.y=yaw;root.add(body);
    anchorDownedOperative(body,1);
    const eye=body.getObjectByName('head')!.localToWorld(OPERATIVE_EYE_LOCAL.clone());
    expect(eye.distanceTo(root.localToWorld(new THREE.Vector3(0,.48,0)))).toBeLessThan(.00001);
    for(const name of ['chest','pelvis','left_foot','right_foot']){
      const point=root.worldToLocal(body.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()));
      expect(point.z,name).toBeGreaterThan(.20);
      if(name.endsWith('foot')){expect(point.y,name).toBeGreaterThan(.05);expect(point.y,name).toBeLessThan(.30);}
    }
    const anchored=body.position.clone();anchorDownedOperative(body,1);expect(body.position.distanceTo(anchored)).toBeLessThan(.00001);
    anchorDownedOperative(body,0);expect(body.position.toArray()).toEqual([0,0,0]);
  }
});


it('fall and rescue crossfades keep the actual boot soles above the floor without eye jumps',()=>{
  let previous:THREE.Vector3|undefined;
  for(let frame=0;frame<=80;frame++){
    const weight=frame<=40?frame/40:(80-frame)/40;
    const body=actualCarryRig('operative','down',1,weight),root=new THREE.Group();root.add(body);
    anchorDownedOperative(body,weight);
    const eye=body.getObjectByName('head')!.localToWorld(OPERATIVE_EYE_LOCAL.clone());
    if(previous)expect(eye.distanceTo(previous)).toBeLessThan(.085);
    previous=eye;
    for(const name of ['left_foot','right_foot'])for(const corner of OPERATIVE_SOLE_LOCAL){
      const sole=body.getObjectByName(name)!.localToWorld(corner.clone());
      expect(sole.y-.018,`${name} weight ${weight}`).toBeGreaterThanOrEqual(.00399);
    }
  }
});
