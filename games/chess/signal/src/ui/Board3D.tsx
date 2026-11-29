import {Component,useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {Line} from '@react-three/drei'
import {CanvasTexture,Group,Shape,SRGBColorSpace,Vector2,Vector3} from 'three'
import {network} from '../core'
import {visibleEdges} from './networkView'
import type {Piece} from '../core'
import {Board2D} from './Board2D'
import type {BoardProps} from './Board2D'
const brass='#bb995e',ink='#16405b',ivory='#ede4cc'
const ground=(n:number,flip:boolean):[number,number,number]=>[flip?3.5-n%8:n%8-3.5,.14,flip?Math.floor(n/8)-3.5:3.5-Math.floor(n/8)]
function Ceramic({color,emissive='#000000'}:{color:string;emissive?:string}) {return <meshStandardMaterial color={color} roughness={.31} metalness={.22} emissive={emissive} emissiveIntensity={.18}/>}
function PieceModel({piece,flipped,connected,selected,reducedMotion,onClick}:{piece:Piece;flipped:boolean;connected:boolean;selected:boolean;reducedMotion:boolean;onClick:()=>void}){
 const {invalidate}=useThree()
 const initialPosition=useRef(ground(piece.square,flipped))
 const group=useRef<Group>(null),last=useRef(ground(piece.square,flipped)),start=useRef(0),origin=useRef(new Vector3(...last.current))
 const target=ground(piece.square,flipped);target[1]+=selected?.12:0
 const body=piece.color==='white'?ivory:ink
 const height=piece.kind==='pawn'?.5:piece.kind==='king'?1.08:piece.kind==='queen'?.93:.79
 const profile=useMemo(()=>[[0,0],[.29,0],[.33,.035],[.33,.105],[.28,.14],[.27,.18],[.22,.205],[.16,.28],[.13,height-.06],[.23,height],[.23,height+.055],[0,height+.055]].map(([x,y])=>new Vector2(x,y)),[height])
 const knight=useMemo(()=>{const s=new Shape();s.moveTo(-.19,0);s.lineTo(-.14,.28);s.lineTo(-.25,.3);s.lineTo(-.29,.39);s.lineTo(-.21,.56);s.lineTo(.02,.71);s.lineTo(.12,.72);s.lineTo(.1,.82);s.lineTo(.21,.76);s.lineTo(.23,.56);s.lineTo(.16,.37);s.lineTo(.2,0);s.closePath();return s},[])
 useEffect(()=>{if(!group.current)return;origin.current.copy(group.current.position);start.current=performance.now();last.current=target;invalidate()},[piece.square,flipped,selected,invalidate]) // target follows the committed square only
 useFrame(()=>{if(!group.current)return;const t=reducedMotion?1:Math.min(1,(performance.now()-start.current)/330),smooth=t*t*(3-2*t);group.current.position.lerpVectors(origin.current,new Vector3(...last.current),smooth);if(t<1){group.current.position.y+=Math.sin(t*Math.PI)*.2;invalidate()}})
 return <group ref={group} position={initialPosition.current} onClick={e=>{e.stopPropagation();onClick()}}>
  <mesh castShadow receiveShadow><latheGeometry args={[profile,48]}/><Ceramic color={body}/></mesh>
  <mesh position={[0,.15,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.275,.019,8,48]}/><meshStandardMaterial color={brass} metalness={.82} roughness={.24}/></mesh>
  <mesh position={[0,.035,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.34,.014,8,48,connected?Math.PI*2:Math.PI*1.15]}/><meshStandardMaterial color={connected?'#96dde5':'#b88e65'} emissive={connected?'#71b3bc':'#000000'} emissiveIntensity={.65}/></mesh>
  {piece.kind==='pawn'&&<mesh castShadow position={[0,height+.18,0]}><sphereGeometry args={[.19,24,16]}/><Ceramic color={body}/></mesh>}
  {piece.kind==='rook'&&<><mesh castShadow position={[0,height+.16,0]}><cylinderGeometry args={[.255,.21,.28,32]}/><Ceramic color={body}/></mesh>{Array.from({length:6},(_,i)=><mesh castShadow key={i} position={[Math.cos(i*Math.PI/3)*.2,height+.35,Math.sin(i*Math.PI/3)*.2]} rotation={[0,-i*Math.PI/3,0]}><boxGeometry args={[.12,.18,.12]}/><Ceramic color={body}/></mesh>)}<mesh position={[0,height+.32,0]}><cylinderGeometry args={[.17,.17,.035,32]}/><meshStandardMaterial color={brass} metalness={.8} roughness={.3}/></mesh></>}
  {piece.kind==='knight'&&<group position={[0,height-.04,0]} rotation={[0,piece.color==='white'?0:Math.PI,0]}><mesh castShadow position={[0,0,-.105]}><extrudeGeometry args={[knight,{depth:.21,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.035,bevelThickness:.025}]}/><Ceramic color={body}/></mesh>{[-1,1].map(sign=><mesh key={sign} position={[-.14,.54,sign*.14]}><sphereGeometry args={[.028,12,8]}/><meshStandardMaterial color={brass}/></mesh>)}<mesh position={[.15,.28,0]} rotation={[0,0,-.12]}><boxGeometry args={[.045,.45,.29]}/><meshStandardMaterial color={brass} metalness={.75} roughness={.35}/></mesh></group>}
  {piece.kind==='bishop'&&<group position={[0,height+.27,0]}><mesh castShadow scale={[.7,1.18,.7]}><sphereGeometry args={[.26,32,20]}/><Ceramic color={body}/></mesh><mesh position={[.02,.07,.172]} rotation={[0,0,-.5]}><boxGeometry args={[.045,.28,.032]}/><meshStandardMaterial color={ink}/></mesh><mesh position={[0,.32,0]}><sphereGeometry args={[.045,16,10]}/><meshStandardMaterial color={brass} metalness={.8} roughness={.25}/></mesh></group>}
  {piece.kind==='queen'&&<group position={[0,height+.12,0]}><mesh castShadow><cylinderGeometry args={[.24,.15,.22,32]}/><Ceramic color={body}/></mesh>{Array.from({length:7},(_,i)=><group key={i} position={[Math.cos(i*Math.PI*2/7)*.2,.15,Math.sin(i*Math.PI*2/7)*.2]}><mesh castShadow><coneGeometry args={[.055,.2,12]}/><Ceramic color={body}/></mesh><mesh position={[0,.12,0]}><sphereGeometry args={[.04,12,8]}/><meshStandardMaterial color={brass} metalness={.7} roughness={.25}/></mesh></group>)}</group>}
  {piece.kind==='king'&&<group position={[0,height+.19,0]}><mesh castShadow><cylinderGeometry args={[.19,.17,.25,32]}/><Ceramic color={body}/></mesh><mesh position={[0,.26,0]}><boxGeometry args={[.075,.3,.075]}/><meshStandardMaterial color={brass} metalness={.8} roughness={.3}/></mesh><mesh position={[0,.28,0]}><boxGeometry args={[.25,.065,.075]}/><meshStandardMaterial color={brass} metalness={.8} roughness={.3}/></mesh><mesh rotation={[0,Math.PI/2,0]} position={[0,.09,0]}><torusGeometry args={[.28,.018,8,48,Math.PI*1.7]}/><meshStandardMaterial color={brass} metalness={.8} roughness={.3}/></mesh></group>}
 </group>
}
function Coordinate({label,position}:{label:string;position:[number,number,number]}){const texture=useMemo(()=>{const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#d9c394';ctx.font='600 86px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,64,64);const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;return map},[label]);useEffect(()=>()=>texture.dispose(),[texture]);return <mesh position={position} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.25,.25]}/><meshBasicMaterial map={texture} transparent depthWrite={false}/></mesh>}
function CameraFit(){const {size,camera,invalidate}=useThree();useEffect(()=>{camera.zoom=Math.min(size.width/10.2,size.height/9.8);camera.updateProjectionMatrix();invalidate()},[camera,size,invalidate]);return null}
function FirstFrame({onReady}:{onReady:()=>void}){const ready=useRef(false);useFrame(()=>{if(!ready.current){ready.current=true;requestAnimationFrame(onReady)}});return null}
function Scene(props:BoardProps){
 const {state,selected,targets,onSquare,flipped,showNetwork,reducedMotion}=props
 const nets={white:network(state,'white'),black:network(state,'black')},active=[...nets.white.connected,...nets.black.connected],p=state.pieces.find(p=>p.square===selected),edges=p?visibleEdges(state,p,nets[p.color]):[]
 return <><CameraFit/><color attach="background" args={['#b6c9cf']}/><ambientLight intensity={.9}/><hemisphereLight color="#f2f5ee" groundColor="#637d88" intensity={1.3}/><directionalLight position={[-3,8,4]} intensity={2.2} castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-bias={-.0005}/><directionalLight position={[5,5,-5]} intensity={1.1} color="#fff0cf"/>
 <mesh receiveShadow position={[0,-.34,0]}><boxGeometry args={[9.18,.48,9.18]}/><meshStandardMaterial color="#1d3c51" roughness={.42} metalness={.3}/></mesh>
 <mesh receiveShadow position={[0,-.075,0]}><boxGeometry args={[8.55,.1,8.55]}/><meshStandardMaterial color={brass} metalness={.7} roughness={.42}/></mesh>
 {Array.from({length:64},(_,n)=>{const point=ground(n,flipped),hot=targets.includes(n);return <group key={n} position={[point[0],0,point[2]]}><mesh receiveShadow onClick={e=>{e.stopPropagation();onSquare(n)}}><boxGeometry args={[.994,.17,.994]}/><meshStandardMaterial color={selected===n?'#93c7c9':(n%8+Math.floor(n/8))%2?'#d1d7c7':'#51778a'} roughness={.55} metalness={.12}/></mesh>{hot&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.092,0]}><ringGeometry args={[.14,.20,32]}/><meshBasicMaterial color="#e6c173" transparent opacity={.95}/></mesh>}{state.history.at(-1)?.move.to===n&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.093,0]}><ringGeometry args={[.4,.43,4]}/><meshBasicMaterial color="#efca7e"/></mesh>}</group>})}
 {Array.from({length:8},(_,i)=><group key={'coord'+i}><Coordinate label={String.fromCharCode(97+(flipped?7-i:i))} position={[i-3.5,.02,4.39]}/><Coordinate label={String(flipped?i+1:8-i)} position={[-4.39,.02,i-3.5]}/></group>)}
 {state.pieces.map(piece=><PieceModel key={piece.id} piece={piece} flipped={flipped} selected={selected===piece.square} connected={active.includes(piece.id)} reducedMotion={reducedMotion} onClick={()=>onSquare(piece.square)}/>)}
 {showNetwork&&p&&edges.map(([a,b])=>{const first=state.pieces.find(p=>p.id===a)!,second=state.pieces.find(p=>p.id===b)!,u=ground(first.square,flipped),v=ground(second.square,flipped);u[1]=.21;v[1]=.21;return <Line key={a+b} points={[u,v]} color={active.includes(a)?'#caedf0':'#bba987'} lineWidth={active.includes(a)?1.8:1} transparent opacity={.6} dashed={!active.includes(a)} dashSize={.1} gapSize={.1}/>})}
 </>
}
class WebGLBoundary extends Component<{children:ReactNode;fallback:()=>void},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true}}componentDidCatch(){this.props.fallback()}render(){return this.state.failed?null:this.props.children}}
export function Board3D(props:BoardProps&{fallback:()=>void}){const [ready,setReady]=useState(false);const onReady=useCallback(()=>setReady(true),[]);return <>{!ready&&<div className="three-loading"><Board2D {...props}/></div>}<WebGLBoundary fallback={props.fallback}><Canvas frameloop="demand" shadows orthographic camera={{position:[0,12,7],zoom:60,near:.1,far:50}} dpr={[1,1.5]} gl={{antialias:true,alpha:false}} onCreated={({camera})=>camera.lookAt(0,0,0)}><FirstFrame onReady={onReady}/><Scene {...props}/></Canvas></WebGLBoundary></>}
