import { useRef, useState } from "react";
import type { Perform } from "./Auth";
import { request } from "./api";
import { go, PortalLink } from "./navigation";
import { Brand, Modal, useLanguage } from "./ui";
import type { User } from "./types";

export function GuestRoomLink({ firstLink, direct, roomId, className = "button small secondary", busy, perform }: {
  firstLink?: string;
  roomId: string;
  direct?: boolean;
  className?: string;
  busy: boolean;
  perform: Perform;
}) {
  const { t } = useLanguage();
  const opener = useRef<HTMLButtonElement>(null);
  const [details, setDetails] = useState(false);
  const initial = useRef(firstLink);
  const [url, setUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState<"copied" | "select" | null>(null);
  const path = `/rooms/${roomId}/guest-link`;
  const title = t("Ссылка для гостей", "Guest link");
  const close = () => {
    setDetails(false);
    if (!direct) setUrl("");
    requestAnimationFrame(() => opener.current?.focus());
  };
  return <>
    <button ref={opener} className={className} disabled={busy} onClick={() => void perform(async () => {
      const link = initial.current ?? (await request<{ url: string }>(path, {})).url;
      initial.current = undefined;
      setUrl(link);
      setCopyStatus(null);
      if (direct) {
        try {
          await navigator.clipboard.writeText(link);
          setCopyStatus("copied");
          return;
        } catch { setCopyStatus("select"); }
      }
      setDetails(true);
    })}>{direct ? t("Скопировать ссылку", "Copy link") : title}</button>
    {direct && <div className="room-link-note">
      <span role="status">{copyStatus === "copied" ? t("Ссылка скопирована", "Link copied") : t("Любой со ссылкой может занять место до старта.", "Anyone with the link can join before the start.")}</span>
      {url && <button className="text-button" onClick={() => setDetails(true)}>{t("Управление ссылкой", "Manage link")}</button>}
    </div>}
    {url && details && <Modal title={title} onClose={close}>
      <div className="guest-link">
        <p>{t("Любой, у кого есть ссылка, может занять свободное место до начала игры.",
          "Anyone with the link can take an open seat before the game starts.")}</p>
        <input aria-label={title} readOnly value={url} onFocus={event => event.currentTarget.select()} />
        <button className="button primary wide" onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopyStatus("copied");
          } catch {
            setCopyStatus("select");
          }
        }}>{t("Скопировать ссылку", "Copy link")}</button>
        <span role="status">{copyStatus === "copied" ? t("Ссылка скопирована", "Link copied")
          : copyStatus === "select" ? t("Выделите и скопируйте адрес выше.", "Select and copy the address above.") : ""}</span>
        <button className="text-button" disabled={busy} onClick={() => void perform(async () => {
          await request(`${path}/revoke`, {});
          setUrl("");
          setCopyStatus(null);
          close();
        }, t("Ссылка отключена", "Link disabled"))}>{t("Отключить ссылку", "Disable link")}</button>
      </div>
    </Modal>}
  </>;
}

export function GuestJoin({ token, user, busy, perform, refresh }: {
  token: string;
  user: User | null;
  busy: boolean;
  perform: Perform;
  refresh: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState("");
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
  const guestRoomId = user?.guestRoomId;
  return <main className="guest-entrance">
    <Brand />
    <div className="auth-card">
      <h2>{t("Вход в комнату", "Join a room")}</h2>
      {guestRoomId ? <>
        <PortalLink href={`/rooms/${guestRoomId}`} className="button primary wide">
          {t("Вернуться в комнату", "Return to room")}
        </PortalLink>
        <button type="button" className="text-button" disabled={busy}
          onClick={() => void perform(async () => {
            await request("/auth/logout", {});
            await refresh();
          })}>{t("Выйти из гостевого режима", "Sign out as guest")}</button>
      </> : valid ? <form onSubmit={event => {
        event.preventDefault();
        void perform(async () => {
          const { roomId } = await request<{ roomId: string }>("/room-guest/join", {
            token,
            ...(!user ? { displayName: name.trim() } : {}),
          });
          go("rooms", roomId, true);
        });
      }}>
        {!user && <label>
          {t("Ваше имя", "Your name")}
          <input required value={name} onChange={event => setName(event.target.value)} maxLength={40}
            autoComplete="nickname" />
        </label>}
        <button className="button primary wide" disabled={busy || (!user && !name.trim())}>
          {user ? t("Присоединиться", "Join room") : t("Войти гостем", "Join as guest")}
        </button>
      </form> : <p>{t("Попросите хозяина прислать новую ссылку.", "Ask the host for a new link.")}</p>}
      <PortalLink href="/" className="text-button">{t("К играм", "Back to games")}</PortalLink>
    </div>
  </main>;
}
