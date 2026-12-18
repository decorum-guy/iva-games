import {useEffect,useRef,useState} from 'react'
import {request} from './api'
import type {Language,Room} from './types'
import type {AtelierId} from './atelierIds'
import type {Snapshot} from '@iva-games/atelier/runtime'
import style from '@iva-games/atelier/style'
import {mount as moon} from '@iva-games/atelier/moon-heist'
import {mount as dragon} from '@iva-games/atelier/dragon-by-the-yard'
import {mount as cats} from '@iva-games/atelier/catapult-cats'
const clients={'moon-heist':moon,'dragon-by-the-yard':dragon,'catapult-cats':cats}

type Props={id:AtelierId;lang:Language;room?:Room;host?:(l:Language)=>Promise<boolean>;vote?:()=>void;voted?:boolean}
export default function Atelier(props:Props){
 const ref=useRef<HTMLDivElement>(null)
 const latest=useRef(props)
 latest.current=props
 const [error,setError]=useState(false)
 const [attempt,retry]=useState(0)
 const {id,lang,room}=props
 const match=room?.matchId,roomId=room?.roomId
 useEffect(()=>{
   const container=ref.current!
   const shadow=container.shadowRoot || container.attachShadow({mode:'open'})
   const css=document.createElement('style')
   css.textContent=style
   const root=document.createElement('div')
   shadow.replaceChildren(css,root)
   let gone=false,dispose:(()=>void)|undefined
   const path='/rooms/'+roomId
   const fetchBoard=async(command?:unknown,revision?:number)=>{
     const {view}=await request<{view:Snapshot}>(path+(command?'/actions':'/match'), command?{
       expectedRevision:revision,actionId:crypto.randomUUID(),payload:{match,command}
     }:undefined,4500)
     if(view.match!==match)throw Error('Match changed')
     return view
   }
   async function open(){
     const initial=match?await fetchBoard():null
     if(gone)return
     dispose=clients[id](root,{locale:lang,onExit:()=>location.assign(match?'/rooms':'/games'),
      host:match?undefined:async l=>{
        if(!await latest.current.host?.(l))location.assign('/rooms?game='+id)
      },
      network:initial?{initial,fetchBoard,vote:()=>latest.current.vote?.(),
       ballot:()=>latest.current.voted?'voted':latest.current.room?.state==='finished'?'ready':'playing'}:undefined})
   }
   void open().catch(()=>{if(!gone)setError(true)})
   return ()=>{gone=true;dispose?.();shadow.replaceChildren()}
 },[id,lang,roomId,match,attempt])
 return <div style={{position:'fixed',inset:0,zIndex:90,background:'#171932',color:'white'}}>
   <div ref={ref}/>
   {error&&<button onClick={()=>{setError(false);retry(x=>x+1)}}>{lang==='ru'?'Игра не открылась. Попробовать ещё раз':'Couldn’t open the game. Try again'}</button>}
 </div>
}
