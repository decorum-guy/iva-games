import {isAtelier} from "./atelierIds";
import { useEffect } from "react";
import { RoomMenu } from "@iva-games/session-kit/room-menu";
export { confirmEnd } from "@iva-games/session-kit/room-menu";
import { registration } from "@iva-games/game-registry";
import { isParty } from "@iva-games/party";
import { getSession, request, signalRoom } from "./api";
import type { Language, Room } from "./types";


export function gameHome(game: string) {
  if (game === "gold-vein" || (game === "revel" || game === "helion" || isParty(game) || game === "walking-crowns" || game === "monster-view" || isAtelier(game) || game === "bubble-loot") || game === "valet") return "/games/" + game;
  if (game === "knock-first") return "/games/knock-first";
  if (["shift","test-bench","tidebreak","grand-hotel"].includes(game)) return "/" + game;
  return registration(game)?.realtime?.route ?? "/games";
}

export function useRoomPresence(room?: Room | null) {
  const id = room && !room.archived && ["playing","lobby","starting","finished"].includes(room.state) ? room.roomId : null;
  useEffect(() => {
    if (!id) return;
    const connection = crypto.randomUUID();
    let sequence = 0;
    const pulse = () => signalRoom(id, connection, ++sequence, false);
    const leave = () => signalRoom(id, connection, ++sequence, true);
    pulse();
    const timer = window.setInterval(pulse, 20000);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", pulse);
    window.addEventListener("online", pulse);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", pulse);
      window.removeEventListener("online", pulse);
      leave();
    };
  }, [id]);
}

type Props = { game?: string; lang: Language; current?: Room; inline?: boolean; limit?: boolean; dismiss?: () => void };
export function RoomTools(props:Props) {
  return <RoomMenu {...props} getSession={getSession} request={request} gameHome={gameHome}
    gameTitle={(game,lang)=>registration(game)?.title[lang]??game}/>;
}
