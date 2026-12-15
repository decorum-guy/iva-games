import { useEffect, useRef, useState } from 'react';
import { Director, type View } from './director';
import { Screens, type Portal } from './screens';
import './game.css';

export default function Game(portal:Portal) {
  const box=useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const ink=useRef<HTMLCanvasElement>(null),hud=useRef<HTMLDivElement>(null);
  const director=useRef<Director|null>(null);
  const [view,setView]=useState<View>();
  const {roomId,matchId}=portal.connection??{};
  const origin=useRef(portal.locale);
  useEffect(()=>{
    const d=new Director({root:box.current!,canvas:canvas.current!,ink:ink.current!,hud:hud.current!},
      origin.current??(document.documentElement.lang==='en'?'en':'ru'),setView,
      roomId&&matchId?{roomId,matchId}:undefined);
    director.current=d;
    return ()=>{d.close();director.current=null;};
  },[roomId,matchId]);
  return <div ref={box} className="bl-stage bl-app" lang={view?.lang??portal.locale}>
    <canvas ref={canvas} tabIndex={0} role="application"
      aria-label={view?.lang==='en'?'Bubble Salvage':'Всплывёт — продадим!'}/>
    <canvas ref={ink} aria-hidden="true"/>
    <div ref={hud}/>
    {view&&director.current&&<Screens key={(matchId??'local')+view.panel} director={director.current} state={view} portal={portal}/>}
  </div>;
}
