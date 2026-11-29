import { Component, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ExtrudeGeometry, Group, Shape, Vector2 } from 'three';
import { file, rank, squareName, unitName } from '../core';
import type { Kind, State, Unit } from '../core';
import { PieceIcon } from './PieceIcon';
export interface BoardProps {state:State;selected:number|null;targets:number[];fusionTargets:number[];onSelect:(at:number)=>void;view:'2d'|'3d';flipped:boolean;reduced:boolean;lang:'ru'|'en'}
const profiles: [number,number][]=[[.0,0],[.27,0],[.31,.04],[.31,.1],[.26,.14],[.23,.18],[.15,.27],[.12,.39],[.17,.47],[.22,.5]];
const horse = new Shape();horse.moveTo(-.19,0);horse.lineTo(-.13,.3);horse.lineTo(.03,.55);horse.lineTo(-.12,.5);horse.lineTo(-.22,.33);horse.lineTo(-.31,.38);horse.lineTo(-.28,.58);horse.lineTo(-.05,.77);horse.lineTo(-.04,.9);horse.lineTo(.08,.79);horse.bezierCurveTo(.37,.72,.31,.33,.22,0);horse.closePath();
const horseGeometry = new ExtrudeGeometry(horse,{depth:.15,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.025,bevelThickness:.025});
function Ceramic({color}:{color:string}){return <meshStandardMaterial color={color} roughness={.26} metalness={.12}/>;}
function Brass(){return <meshStandardMaterial color="#bd9959" roughness={.3} metalness={.78}/>;}
function Head({kind,color}:{kind:Kind;color:string}){
 return <group position={[0,.49,0]}>
 {kind==='P'?<><mesh position={[0,.13,0]}><sphereGeometry args={[.19,24,16]}/><Ceramic color={color}/></mesh><mesh position={[0,-.01,0]}><torusGeometry args={[.16,.025,8,24]}/><Brass/></mesh></>:null}
 {kind==='N'?<group position={[.04,-.03,-.07]}><mesh geometry={horseGeometry} castShadow><Ceramic color={color}/></mesh><mesh position={[-.13,.59,.167]}><sphereGeometry args={[.027,12,8]}/><Brass/></mesh><mesh position={[.13,.32,.075]} rotation={[0,0,-.25]}><boxGeometry args={[.06,.47,.2]}/><Brass/></mesh></group>:null}
 {kind==='B'?<><mesh position={[0,.22,0]} scale={[.72,1.45,.72]} rotation={[0,0,-.18]} castShadow><sphereGeometry args={[.21,24,20]}/><Ceramic color={color}/></mesh><mesh position={[.02,.3,.139]} rotation={[0,0,-.55]}><boxGeometry args={[.035,.25,.055]}/><Brass/></mesh><mesh position={[0,.51,0]}><sphereGeometry args={[.045,12,8]}/><Brass/></mesh></>:null}
 {kind==='R'?<><mesh position={[0,.17,0]} castShadow><cylinderGeometry args={[.24,.19,.35,24]}/><Ceramic color={color}/></mesh>{Array.from({length:6},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/3)*.18,.4,Math.sin(i*Math.PI/3)*.18]} rotation={[0,-i*Math.PI/3,0]} castShadow><boxGeometry args={[.13,.18,.12]}/><Ceramic color={color}/></mesh>)}<mesh position={[0,.31,0]}><cylinderGeometry args={[.25,.25,.035,24]}/><Brass/></mesh></>:null}
 {kind==='Q'||kind==='K'?<><mesh position={[0,.2,0]} castShadow><cylinderGeometry args={[.19,.11,.42,24]}/><Ceramic color={color}/></mesh><mesh position={[0,.36,0]}><torusGeometry args={[.19,.035,8,24]}/><Brass/></mesh>{kind==='Q'?<>{Array.from({length:5},(_,i)=><group key={i} position={[Math.cos(i*Math.PI*2/5)*.18,.43,Math.sin(i*Math.PI*2/5)*.18]}><mesh><coneGeometry args={[.065,.2,12]}/><Ceramic color={color}/></mesh><mesh position={[0,.13,0]}><sphereGeometry args={[.035,10,8]}/><Brass/></mesh></group>)}<mesh position={[0,.47,0]}><sphereGeometry args={[.065,16,12]}/><Brass/></mesh></>:<><mesh position={[0,.59,0]}><boxGeometry args={[.065,.31,.065]}/><Brass/></mesh><mesh position={[0,.64,0]}><boxGeometry args={[.23,.065,.065]}/><Brass/></mesh></>}</>:null}
 </group>;
}
function SculptedUnit({unit,at,onSelect,reduced,flipped}:{unit:Unit;at:number;onSelect:()=>void;reduced:boolean;flipped:boolean}){
 const group=useRef<Group>(null);const color=unit.color==='white'?'#f1e8d8':'#354365';const x=file(at)-3.5,z=3.5-rank(at);
 const previous=useRef<[number,number]>([x,z]);
 useFrame((_,delta)=>{const g=group.current;if(!g)return;const k=reduced?1:Math.min(1,delta*16);g.position.x+=(x-g.position.x)*k;g.position.z+=(z-g.position.z)*k;g.position.y=.12+Math.min(.22,Math.hypot(x-g.position.x,z-g.position.z)*.16);});
 return <group ref={group} position={[previous.current[0],.12,previous.current[1]]} onClick={e=>{e.stopPropagation();onSelect();}} rotation={[0,unit.color==='white'?0:Math.PI,0]}>
 <mesh castShadow receiveShadow><latheGeometry args={[profiles.map(p=>new Vector2(...p)),32]}/><Ceramic color={color}/></mesh>
 <mesh position={[0,.14,0]} rotation={[-Math.PI/2,0,0]}><torusGeometry args={[.255,.018,8,32]}/><Brass/></mesh>
 {unit.components.length===1?<Head kind={unit.components[0].kind} color={color}/>:<>
 <mesh position={[0,.51,0]} castShadow><boxGeometry args={[.52,.09,.2]}/><Brass/></mesh>
 {unit.components.map((c,i)=><group key={c.id} position={[i===0?-.19:.19,.2,0]} scale={.67} rotation={[0,(flipped?-1:1)*(i===0?-.14:.14),0]}><Head kind={c.kind} color={color}/></group>)}
 <mesh position={[0,.63,.12]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.095,.025,10,24]}/><Brass/></mesh>
 </>}
 </group>;
}
function CameraFit({flipped}:{flipped:boolean}){const {camera,size}=useThree();useEffect(()=>{camera.position.set(flipped?-7:7,11,flipped?-9:9);camera.lookAt(0,0,0);if('zoom'in camera){camera.zoom=Math.min(size.width,size.height)/11.3;camera.updateProjectionMatrix();}},[camera,size,flipped]);return null;}
function BoardScene(props:BoardProps){return <>
 <CameraFit flipped={props.flipped}/><color attach="background" args={['#ccc2d4']}/><ambientLight intensity={1.25}/><directionalLight position={[-4,12,5]} intensity={3} castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-normalBias={.03}/><directionalLight position={[6,5,-8]} intensity={1.3} color="#a9c7ff"/>
 <mesh position={[0,-.16,0]} receiveShadow><boxGeometry args={[8.58,.36,8.58]}/><meshStandardMaterial color="#453b56" roughness={.4}/></mesh>
 <mesh position={[0,-.3,0]}><boxGeometry args={[8.72,.07,8.72]}/><Brass/></mesh>
 {Array.from({length:64},(_,at)=><group key={at} position={[file(at)-3.5,0,3.5-rank(at)]}>
 <mesh receiveShadow onClick={e=>{e.stopPropagation();props.onSelect(at);}}><boxGeometry args={[.988,.13,.988]}/><meshStandardMaterial color={props.selected===at?'#bc9a57':(file(at)+rank(at))%2?'#d8cbdc':'#756781'} roughness={.36}/></mesh>
 {props.targets.includes(at)?<mesh position={[0,.075,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.24,.29,32]}/><meshBasicMaterial color={props.fusionTargets.includes(at)?'#f3d08f':'#fff4cc'} transparent opacity={.95}/></mesh>:null}
 </group>)}
 {props.state.board.map((unit,at)=>unit?<SculptedUnit key={unit.components.map(c=>c.id).sort().join('+')} unit={unit} at={at} onSelect={()=>props.onSelect(at)} reduced={props.reduced} flipped={props.flipped}/>:null)}
 </>;}
class BoardError extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return{failed:true};}render(){return this.state.failed?this.props.fallback:this.props.children;}}
function FlatBoard(props:BoardProps){const order=Array.from({length:64},(_,i)=>props.flipped?7-i%8+(Math.floor(i/8))*8:(7-Math.floor(i/8))*8+i%8);return <div className="flat-board" role="grid" aria-label={props.lang==='ru'?'Шахматная доска':'Chess board'}>{order.map(at=><button type="button" role="gridcell" key={at} data-square={squareName(at)} aria-label={squareName(at)+(props.state.board[at]?' '+props.state.board[at]!.color+' '+unitName(props.state.board[at]!):'')} className={'square '+((file(at)+rank(at))%2?'light':'dark')+(props.selected===at?' selected':'')+(props.targets.includes(at)?' target':'')+(props.fusionTargets.includes(at)?' fusion':'')} onClick={()=>props.onSelect(at)}>{props.state.board[at]?<PieceIcon unit={props.state.board[at]!} size={58}/>:null}<span className="coordinate">{squareName(at)}</span></button>)}</div>;}
export function Board(props:BoardProps){const fallback=<FlatBoard {...props}/>;const available=useMemo(()=>{try{const c=document.createElement('canvas');return !!c.getContext('webgl2');}catch{return false;}},[]);return <div className="board-shell" data-view={props.view}>{props.view==='2d'||!available?fallback:<BoardError fallback={fallback}><div className="three-board" role="img" aria-label={props.lang==='ru'?'Трёхмерная шахматная доска':'Three dimensional chess board'}><Canvas orthographic shadows camera={{position:[7,11,9],zoom:50,near:.1,far:80}} dpr={[1,1.6]}><BoardScene {...props}/></Canvas></div><div className="keyboard-board">{fallback}</div></BoardError>}</div>;}
