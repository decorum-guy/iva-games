import { Strategy, isStrategy } from "./Strategy";
import {isAtelier} from "./atelierIds";
import {isParty} from '@iva-games/party';
import { createPartyRoom } from "./partyRoom";
import {RoomTools} from "./RoomTools";
import type {Room, Session, Language} from "./types";
import {getSession} from './api';
import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import { PortalRecovery } from "./PortalRecovery";
import "./styles.css";

const App = lazy(() => import("./App"));
const TestBenchLanding = lazy(() => import('./TestBench').then(module => ({ default: module.TestBenchLanding })));
const Vein = lazy(() => import('@iva-games/gold-vein/client'));
const Tidebreak = lazy(() => import('./TidebreakRoom'));
const Atelier = lazy(() => import("./Atelier"));
const BubbleLoot = lazy(() => import("@iva-games/bubble-loot/client"));
const Zarevo = lazy(() => import('@iva-games/last-ferry/client'));
const Moonwake = lazy(() => import('@iva-games/moonwake/client'));
const Proof = lazy(() => import('@iva-games/proof/client'));
const GrandHotel = lazy(() => import("@iva-games/grand-hotel/client"));

const TerritorialPractice = lazy(() => import("./TerritorialDistrict").then(module => ({ default: module.TerritorialPractice })));
const ShiftHome = lazy(() => import("@iva-games/shift/ui").then(module => ({ default: module.ShiftHome })));

const Valet = lazy(() => import("@iva-games/valet/client"));
const Crowns = lazy(() => import("@iva-games/walking-crowns/client"));
const MonsterView = lazy(() => import("@iva-games/monster-view/client"));
const HandsOff = lazy(() => import("@iva-games/hands-off/client"));
const Party = lazy(() => import('@iva-games/party/client'));
function Entry() {
  const [seed, setSeed] = React.useState<{room:Room;session:Session;lang:Language;url?:string}>();
  const [limit, setLimit] = React.useState(false);
  const pending = React.useRef(false);
  React.useEffect(()=>{
    // Warm the lobby component while the game menu is open, without fetching account data.
    if (/^\/games\/[a-z-]+\/?$/.test(location.pathname)) void import("./App").catch(()=>{});
    const back = ()=>{ if (location.pathname.startsWith("/games/")) setSeed(undefined); };
    window.addEventListener("popstate",back);
    return ()=>window.removeEventListener("popstate",back);
  },[]);
  React.useEffect(()=>{
    const show = ()=>setLimit(true);
    window.addEventListener("iva-room-limit",show);
    return ()=>window.removeEventListener("iva-room-limit",show);
  },[]);
  const path = window.location.pathname;
  const key = path.match(/^\/games\/([a-z-]+)\/?$/)?.[1];
  const lang = localStorage.getItem("iva.portal.language")==="en"?"en":"ru";
  async function hostRoom(language:Language){
    if (!key || pending.current) return true;
    pending.current = true;
    try {
      const session = await getSession();
      if (!session.user?.telegramVerified && !session.user?.emailVerified) return false;
      const result = await createPartyRoom(key,language);
      history.pushState(null,"","/rooms/"+result.room.roomId);
      setSeed({...result,session,lang:language});
      return true;
    } finally {pending.current=false;}
  }
  return <>
    {limit && <RoomTools lang={lang} limit dismiss={()=>setLimit(false)}/>}
    {seed ? <App seed={seed}/> : isStrategy(key) ?
      <Strategy game={key} lang={lang}/> : key === "walking-crowns" ?
      <Crowns lang={lang} invite={hostRoom} rooms={language=><RoomTools lang={language} game={key} inline/>}/> :
      isAtelier(key) ? <Atelier id={key} lang={lang} host={hostRoom}/> :
      key === "bubble-loot" ?
      <BubbleLoot locale={lang} friend={hostRoom} rooms={language=><RoomTools inline lang={language} game={key}/>}/> :
      key === "gold-vein" ? <Vein lang={lang} rooms={language=><RoomTools lang={language} game="gold-vein" inline/>}/> :
      key === "valet" ?
      <><Valet lang={lang} invite={hostRoom}/><RoomTools lang={lang} game="valet"/></> :
      key === "monster-view" ? <><MonsterView lang={lang} invite={hostRoom}/><RoomTools lang={lang} game="monster-view"/></> :
      key === "hands-off" ? <HandsOff lang={lang}/> :
      key && isParty(key) ? <Party id={key} rooms={language=><RoomTools inline lang={language} game={key}/>} hostRoom={hostRoom}/> : <Landing path={path} lang={lang}/>}
  </>;
}

function Landing({path, lang}:{path:string;lang:Language}) {
  if (path === "/tidebreak" || path === "/tidebreak/") return <Tidebreak />;
  if (path === "/zarevo" || path === "/zarevo/" || path === "/last-ferry" || path === "/last-ferry/") return <Zarevo lang={lang} />;
  if (path === "/moonwake" || path === "/moonwake/") return <Moonwake />;
  if (path === "/proof" || path === "/proof/") return <Proof />;
  if (path.replace(/\/$/, "") === "/grand-hotel") return <><GrandHotel /><RoomTools game="grand-hotel" lang={lang}/></>;
  if (/^\/shift\/?$/.test(path)) return <><ShiftHome /><RoomTools game="shift" lang={lang}/></>;
  if (["/test-bench", "/games/test-bench"].includes(path)) return <><TestBenchLanding /><RoomTools game="test-bench" lang={lang}/></>;
  if (path === "/district-training") return <TerritorialPractice />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PortalRecovery>
      <Suspense fallback={<span className="spinner" />}>
        <Entry />
      </Suspense>
    </PortalRecovery>
  </React.StrictMode>,
);
