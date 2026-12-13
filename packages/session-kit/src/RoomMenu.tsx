import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./room-tools.css";

type Language = "ru"|"en";
interface Room {
  roomId:string;gameId:string;state:string;title:string;capacity:number;hostPlayerId:string;
  members:{displayName:string;playerId:string|null}[];
}
type Session = {user:{playerId:string}|null; csrfToken:string};
type Api = {
  getSession:()=>Promise<Session>;
  request:<T>(path:string,body?:unknown)=>Promise<T>;
  gameHome:(game:string)=>string;
  gameTitle?:(game:string,lang:Language)=>string;
};
/** The two independently built clients do not mount the portal shell. */
export function StandaloneRoomMenu({game, lang, roomId, limit, dismiss}: {
  game:"forpost"|"tyaga"; lang:Language; roomId?:string|null; limit?:boolean; dismiss?:()=>void;
}) {
  const csrf = useRef("");
  const request = async <T,>(path:string, body?:unknown):Promise<T> => {
    const response = await fetch("/api/platform/v1"+path, {
      credentials:"same-origin", cache:"no-store", signal:AbortSignal.timeout(15000),
      ...(body===undefined ? {} : {
        method:"POST", headers:{"Content-Type":"application/json","X-CSRF-Token":csrf.current,"Idempotency-Key":crypto.randomUUID()},
        body:JSON.stringify(body),
      }),
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error?.code);
    return data;
  };
  const getSession = async () => {
    const session = await request<Session>("/session");
    csrf.current=session.csrfToken;
    return session;
  };
  useEffect(()=>{
    if(!roomId) return;
    let live=true;
    const connection=crypto.randomUUID();
    let sequence=0;
    const signal = async (departed:boolean) => {
      const current=++sequence;
      try {
        if(!csrf.current) await getSession();
        if (!departed && !live) return;
        const response = await fetch("/api/platform/v1/rooms/"+encodeURIComponent(roomId)+"/presence", {
          method:"POST", credentials:"same-origin", keepalive:departed, cache:"no-store",
          headers:{"Content-Type":"application/json","X-CSRF-Token":csrf.current},
          body:JSON.stringify({connection,sequence:current,departed}),
        });
        if (response.status===409 && live && !departed) location.assign("/rooms/"+encodeURIComponent(roomId));
        if (response.status===403) csrf.current="";
      } catch { /* Retry without interrupting the live transport. */ }
    };
    const pulse=()=>void signal(false);
    const leave=()=>void signal(true);
    pulse();
    const timer=setInterval(pulse,20000);
    window.addEventListener("pagehide",leave);
    window.addEventListener("pageshow",pulse);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener("pagehide",leave);window.removeEventListener("pageshow",pulse);leave();};
  },[roomId]);
  return <RoomMenu getSession={getSession} request={request} gameHome={()=>"/play/"+game+"/"}
    limit={limit} dismiss={dismiss} game={limit?undefined:game} lang={lang} current={roomId?{roomId}:undefined}/>;
}

export function confirmEnd(lang: Language, title: string) {
  return window.confirm(lang === "ru"
    ? 'Закрыть «' + title + '» для всех? Игра остановится. Вернуться и продолжить её будет нельзя.'
    : 'Close “' + title + '” for everyone? Play will stop. Nobody will be able to resume.');
}

type Props = Api & { game?: string; lang: Language; current?: {roomId:string}; inline?: boolean; limit?: boolean; dismiss?: () => void };
export function RoomMenu({getSession, request, gameHome, gameTitle, game, lang, current, inline, limit, dismiss}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [player, setPlayer] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const t = (ru:string,en:string) => lang === "ru" ? ru : en;
  const title = limit ? t("У вас уже пять комнат","You have five rooms") : t("Мои комнаты","My rooms");
  const load = async () => {
    setMessage("");
    setRooms([]);
    setBusy(true);
    try {
      const session = await getSession();
      if (!session.user) { setMessage(t("Войдите, чтобы увидеть комнаты","Sign in to see rooms")); return; }
      const result = await request<{rooms:Room[]}>("/rooms/active" + (game ? "?game="+encodeURIComponent(game) : ""));
      setPlayer(session.user.playerId);
      setRooms(result.rooms);
    } catch { setMessage(t("Не удалось открыть список","Could not load rooms")); }
    finally { setBusy(false); }
  };
  function open() {
    dialog.current?.showModal();
    void load();
  }
  useEffect(() => { if (limit) open(); }, [limit]);
  const act = async (room:Room, close:boolean) => {
    if (busy || (close && !confirmEnd(lang,room.title))) return;
    setBusy(true);
    try {
      const path = "/rooms/"+room.roomId;
      if (close) {
        await request(path+"/cancel",{});
        if (room.roomId===current?.roomId) location.assign(path);
        else { setRooms(list=>list.filter(r=>r.roomId!==room.roomId)); setMessage(t("Комната закрыта","Room closed")); }
      } else {
        const {url} = await request<{url:string}>(path+"/guest-link",{});
        try { await navigator.clipboard.writeText(url); setMessage(t("Ссылка скопирована","Link copied")); }
        catch { window.prompt(t("Скопируйте ссылку","Copy this link"),url); }
      }
    } catch { setMessage(t("Проверьте соединение и откройте список снова","Check your connection and reopen the list")); }
    finally { setBusy(false); }
  };
  return <>
    {!limit && <button type="button" className={inline ? "room-tools-inline":"room-tools-toggle"} onClick={open}>
      {current ? t("Комната","Room") : title}
    </button>}
    {createPortal(<dialog className="room-tools" aria-label={title} ref={dialog} onClose={dismiss} onKeyDown={e=>e.stopPropagation()}>
      <header><strong>{title}</strong><button onClick={()=>dialog.current?.close()} aria-label={t("Назад","Back")}>×</button></header>
      <p>{limit ? t("Закройте одну из них, чтобы создать новую.","Close one to create another.") :
        t("Место сохранится. Когда все выйдут, у вас будет 10 минут на возврат.","Your seat stays yours. Once everyone leaves, you have 10 minutes to return.")}</p>
      {rooms.map(room => {
        const host = room.hostPlayerId===player;
        const here = room.roomId===current?.roomId;
        return <article key={room.roomId}>
          <strong>{limit && (gameTitle?.(room.gameId,lang)??room.gameId)+" · "}{room.title}</strong>
          <p>{room.state==="finished"?t("Результаты","Results"):room.state==="playing"?t("В игре","Playing"):room.state==="starting"?t("Запуск","Starting"):t("Сбор игроков","Lobby")} · {room.members.length}/{room.capacity}</p>
          <p>{room.members.map(m=>m.displayName+(m.playerId===room.hostPlayerId?t(" (хозяин)"," (host)"):"")).join(", ")}</p>
          <div>
            {here ? <button onClick={()=>dialog.current?.close()}>{t("Продолжить","Continue")}</button> :
              <a href={"/rooms/"+room.roomId}>{t("Продолжить","Continue")}</a>}
            {host && room.state==="lobby" && <button disabled={busy} onClick={()=>void act(room,false)}>{t("Скопировать ссылку","Copy link")}</button>}
            {here && <a href={gameHome(room.gameId)}>{t("Выйти, сохранив место","Leave and keep seat")}</a>}
            {host && <button className="end-room" disabled={busy} onClick={()=>void act(room,true)}>{t("Закрыть для всех","Close for everyone")}</button>}
          </div>
        </article>;
      })}
      <p role="status">{message || (busy?"…":!rooms.length?t("Нет активных комнат","No active rooms"):"")}</p>
      {!busy && !player && <a href="/login">{t("Войти","Sign in")}</a>}
    </dialog>,document.body)}
  </>;
}
