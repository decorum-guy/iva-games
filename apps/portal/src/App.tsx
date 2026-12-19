import { Strategy, StrategyMode, isStrategy } from "./Strategy";
import {isAtelier} from "./atelierIds";
import {isParty} from '@iva-games/party';
import { RoomCountdown, RematchActions, roomTheme } from "./RoomStage";
import { createPartyRoom } from "./partyRoom";
import { KnockLanding, KnockSettingsFields, roomSettings as knockRoomSettings } from '@iva-games/knock-first/lobby';
import type { KnockSettings } from '@iva-games/knock-first';
import { isGameAvailableOnDevice, isListedGame, registration } from "@iva-games/game-registry";
import { platformErrorCopy as errorCopy } from "./platformErrors";
import type { HotelSettings } from "@iva-games/grand-hotel";
import type { DistrictMap } from "@iva-games/district";
import { realtimeLaunchUrls } from '@iva-games/game-registry';
import { AvatarPicker } from "./AvatarPicker";
import { DISTRICT_ISLAND_MAPS, DISTRICT_MAP_CATALOG, DISTRICT_MAPS, DISTRICT_RULES_VERSION } from "@iva-games/district";
import { TERRITORY_RULES, territoryMaps } from "@iva-games/district/territorial";
import { districtNewsEffects, districtPreset, districtRoomRules, practiceLink, TerritorialLobby, TerritorialMapPicker, TerritorialNewsSettings, TerritorialRoomRules } from "./TerritorialLobby";
import { districtBotName } from "./districtCopy";
import { ForpostMapSelect, ForpostRoomMap, ForpostSetupFields, ForpostStartWaiting, forpostSetupFor, forpostLaunchUrl } from "./ForpostLobby";
import { DistrictMapSelect, DistrictLobbyMap } from "./DistrictMap";
import type { AvatarChoice } from "./types";
import { friendRequestFeedback } from "./socialFeedback";
import { Catalogue } from "./Catalogue";
import { chessHomeUrl } from "./links";
import { gameDescription, gameForLink, gameTitle } from "./gameCopy";
import { go, PortalLink, readRoute } from "./navigation";
import type { Route } from "./navigation";
import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { LabView } from "@iva-games/session-kit/lab";
import { getSession, PlatformError, request } from "./api";
import { Auth, readEntrance } from "./Auth";
import type { Perform } from "./Auth";
import { TelegramPanel } from "./TelegramPanel";
import { GuestJoin, GuestRoomLink } from "./RoomGuests";
import { clearTelegramAttempt } from "./telegramFlow";
import {
  Avatar,
  Brand,
  Empty,
  GameArt,
  Icon,
  LanguageContext,
  Modal,
  useLanguage,
} from "./ui";
import type {
  BotDifficulty,
  Game,
  Invitation,
  Language,
  PublicPlayer,
  Room,
  Session,
  Social,
  TelegramStatus,
  User,
} from "./types";

function DesktopOnly({ onBack, rooms = false }: { onBack: () => void; rooms?: boolean }) {
  const { t } = useLanguage();
  return <section className="desktop-only-notice"><h1>{t("Играйте на компьютере", "Play on a computer")}</h1><p>{t("Для игры нужны мышь и клавиатура.", "Use a mouse and keyboard to play.")}</p><button className="button primary" onClick={onBack}>{rooms ? t("К комнатам", "Back to rooms") : t("К играм", "Back to games")}</button></section>;
}
const TestBenchRoom = lazy(() => import('./TestBench').then(module => ({ default: module.TestBenchRoom })));
const Party = lazy(() => import('@iva-games/party/client'));
const Fairway = lazy(() => import("@iva-games/blind-fairway/client"));
const ValetRoom = lazy(() => import("@iva-games/valet/client"));
const CrownsRoom = lazy(() => import("@iva-games/walking-crowns/client"));
const MonsterRoom = lazy(() => import("@iva-games/monster-view/client"));
const GrandHotel = lazy(() => import("@iva-games/grand-hotel/client"));
const HotelSettingsFields = lazy(() => import("./HotelSettings"));
const DistrictPanel = lazy(() => import("./District").then(module => ({ default: module.DistrictPanel })));

const TerritorialMatch = lazy(() => import("./TerritorialDistrict").then(module => ({ default: module.TerritorialMatch })));
const Vein = lazy(() => import('@iva-games/gold-vein/client'));
const Tidebreak = lazy(() => import("./TidebreakRoom"));
const Atelier = lazy(() => import("./Atelier"));
const BubbleLoot = lazy(() => import("@iva-games/bubble-loot/client"));
const tideTracks = { ru: ["Нео-Токио", "Солара", "Бореалис", "Кальдера", "Сакура", "Орбита"], en: ["Neo Tokyo", "Solara", "Borealis", "Caldera", "Sakura", "Orbit"] };
const ShiftRoom = lazy(() => import("./ShiftRoom").then(module => ({ default: module.ShiftRoom })));

const KnockFirst = lazy(() => import("@iva-games/knock-first/client"));

const entranceAtLoad = readEntrance();
const realtimeRoutes = realtimeLaunchUrls();
function gameReturnPath() {
  const path = new URLSearchParams(location.search).get('returnTo');
  return path && Object.values(realtimeRoutes).some(route => path === route) ? path : null;
}
const emptySocial: Social = {
  friends: [],
  incoming: [],
  outgoing: [],
  blocked: [],
};



import { RoomTools, useRoomPresence, gameHome, confirmEnd } from "./RoomTools";
type Seed = {session:Session;room:Room;lang:Language;url?:string};
export default function App({seed}:{seed?:Seed}) {
  const [lang, setLang] = useState<Language>(() =>
    seed?.lang ?? (localStorage.getItem("iva.portal.language") === "en" ? "en" : "ru"),
  );
  const t = useCallback(
    (ru: string, en: string) => (lang === "ru" ? ru : en),
    [lang],
  );
  const [session, setSession] = useState<Session | null>(seed?.session??null);
  const [loaded, setLoaded] = useState(!!seed);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const refreshPending = useRef<Promise<void> | null>(null);
  const refreshVersion = useRef(0);
  const refreshOnIdle = useRef<(() => void) | null>(null);
  const sessionPlayerId = useRef<string | null | undefined>(seed?.session.user?.playerId);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [offline, setOffline] = useState(false);
  const [route, setRoute] = useState<Route>(readRoute);
  const [games, setGames] = useState<Game[]>([]);
  const [social, setSocial] = useState<Social>(emptySocial);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [hiddenRoomCount, setHiddenRoomCount] = useState(0);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(seed?.room??null);
  const [fresh, setFresh] = useState<{room:Room;url?:string}|undefined>(seed);
  useRoomPresence(selectedRoom);
  useEffect(()=>{
    if (fresh && (fresh.room.roomId!==route.roomId || selectedRoom?.state!=="lobby" || selectedRoom.hostPlayerId!==session?.user?.playerId)) setFresh(undefined);
  },[fresh,route.roomId,selectedRoom,session]);
  const ownRoomFeed = useRef<string | undefined>(undefined);
  useEffect(() => {
    ownRoomFeed.current = selectedRoom?.gameId === 'tidebreak' && selectedRoom.state !== 'cancelled'
      ? selectedRoom.roomId : undefined;
  }, [selectedRoom]);
  const [guestRoomMissing, setGuestRoomMissing] = useState(false);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [socialTick, refreshSocial] = useState(0);
  const [telegram, setTelegram] = useState<TelegramStatus | null>(null);
  const [entrance, setEntrance] = useState(entranceAtLoad);
  const [createGame, setCreateGame] = useState<string | null>(null);
  const [inviteFriend, setInviteFriend] = useState<PublicPlayer | null>(null);
  const [gameInfo, setGameInfo] = useState<Game | null>(null);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<PublicPlayer[] | null>(
    null,
  );
  const user = session?.user ?? null;
  const guestRoomId = user?.guestRoomId;
  const verified = Boolean(user?.emailVerified || user?.telegramVerified);

  // Keep the friend picker independent of fast room polls. An accepted invite
  // is consumed on join and revoked on departure, including a host kick.
  const socialPlayer = verified && !guestRoomId && route.roomId && selectedRoom?.roomId === route.roomId
    ? user?.playerId : undefined;
  const roster = socialPlayer && selectedRoom?.members.map(m => m.playerId).filter(Boolean).join(",");
  useEffect(() => {
    if (!socialPlayer) return;
    let live = true;
    void request<Social>("/friends").then(data => {
      if (live) setSocial(data);
    }).catch(() => {});
    void request<{ invitations: Invitation[] }>("/invitations").then(data => {
      if (live) setInvitations(data.invitations);
    }).catch(() => {});
    return () => { live = false; };
  }, [socialPlayer, route.roomId, roster, socialTick]);

  const cataloguePage = !entrance && (route.page === "home" || route.page === "chess" || route.page === "games") ? route.page : null;

  useEffect(() => {
    if (user && !guestRoomId && entrance?.kind === "telegram") go("home", undefined, true);
  }, [entrance, guestRoomId, user]);

  useEffect(() => {
    setCreateGame(null);
    setInviteFriend(null);
    setGameInfo(null);
    setSearchResults(null);
  }, [user?.playerId]);

  useEffect(() => {
    if (!verified || guestRoomId) return;
    const url = new URL(location.href);
    const district = url.pathname === "/games" && url.searchParams.get("new") === "district";
    const requested = url.searchParams.get("game");
    const forpost = route.page === "rooms" && !route.roomId && requested === "forpost" && games.some(game => game.gameId === requested && game.status === "available");
    if (district || requested === "shift" || forpost || (requested && (isStrategy(requested) || isParty(requested) || requested === "walking-crowns" || requested === "monster-view" || isAtelier(requested) || requested === "bubble-loot" || requested === "valet" || requested === "gold-vein" || requested === "tidebreak") && route.page === "rooms" && !route.roomId && gameForLink(games, requested)?.status === "available")) {
      setCreateGame(district ? "district" : requested!);
      url.searchParams.delete(district ? "new" : "game");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }, [verified, guestRoomId, route.page, route.roomId, games]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("iva.portal.language", lang);
  }, [lang]);
  useEffect(() => {
    const listener = () => {
      const returnEntrance = location.hash.startsWith("#telegram=") ? readEntrance() : null;
      setRoute(readRoute());
      setSelectedRoom(null);
      setGuestRoomMissing(false);
      if (returnEntrance) setEntrance(returnEntrance);
      else if (!/^\/(verify|reset(?:-password)?)\/?$/.test(location.pathname) || location.hash.startsWith("#/")) {
        // A fragment change can dispatch both popstate and hashchange.
        // The second event sees the clean login URL after the first saved the proof.
        const cleanedLogin = /^\/login\/?$/.test(location.pathname) && !location.hash;
        setEntrance(current => cleanedLogin && current?.kind === "telegram" ? current : null);
      }
    };
    window.addEventListener("hashchange", listener);
    window.addEventListener("popstate", listener);
    return () => {
      window.removeEventListener("hashchange", listener);
      window.removeEventListener("popstate", listener);
    };
  }, []);

  const refresh = useCallback((roomOnly = false) => {
    const version = ++refreshVersion.current;
    const work = (async () => {
      // The room and the game already have independent live feeds. Avoid polling
      // the entire account, social graph and catalogue on every room tick.
      if (roomOnly && route.roomId && sessionPlayerId.current) {
        try {
          const { room } = await request<{ room: Room }>(`/rooms/${encodeURIComponent(route.roomId)}`);
          if (version === refreshVersion.current && room.members.some(m => m.playerId === sessionPlayerId.current)) {
            setSelectedRoom(room);
            setOffline(false);
            setGuestRoomMissing(false);
            return;
          }
        } catch (error) {
          if (!(error instanceof PlatformError && [401, 403, 404].includes(error.status))) throw error;
        }
      }
      const [nextSession,gameData] = await Promise.all([getSession(),route.page==="join" ? {games:[]} : request<{games:Game[]}>("/games")]);
      let friendData: Social = emptySocial;
      let roomData: { rooms: Room[]; hiddenRoomCount?: number } = { rooms: [] };
      let invitationData: { invitations: Invitation[] } = { invitations: [] };
      let telegramData: TelegramStatus | null = null;
      let nextRoom: Room | null = null;
      let nextGuestRoomMissing = false;
      // Show the seat as soon as its own request finishes. Social data is
      // optional for opening a room and must not hold up the live poll.
      if (route.roomId && (nextSession.user?.emailVerified || nextSession.user?.telegramVerified ||
        nextSession.user?.guestRoomId === route.roomId)) {
        try {
          nextRoom = (await request<{room:Room}>("/rooms/"+encodeURIComponent(route.roomId))).room;
        } catch (error) {
          if (!(error instanceof PlatformError && [403,404].includes(error.status))) throw error;
          if (nextSession.user?.guestRoomId) nextGuestRoomMissing = true;
          else if (version === refreshVersion.current) go("rooms");
        }
      }
      if (nextRoom && version === refreshVersion.current) {
        setSelectedRoom(nextRoom);
        setGames(gameData.games);
        if (sessionPlayerId.current !== nextSession.user!.playerId) {
          setSocial(emptySocial);
          setInvitations([]);
        }
        sessionPlayerId.current = nextSession.user!.playerId;
        setSession(nextSession);
        setLoaded(true);
        setOffline(false);
        setGuestRoomMissing(false);
        if (!nextSession.user?.guestRoomId) refreshSocial(tick => tick + 1);
        return;
      }
      if (route.page!=="join" && (nextSession.user?.emailVerified || nextSession.user?.telegramVerified)) {
        [friendData, roomData, invitationData, telegramData] =
          await Promise.all([
            request<Social>("/friends"),
            request<{ rooms: Room[]; hiddenRoomCount?: number }>("/rooms"),
            request<{ invitations: Invitation[] }>("/invitations"),
            request<TelegramStatus>("/telegram"),
          ]);
        if (
          route.invitationId &&
          !invitationData.invitations.some(
            (item) => item.invitationId === route.invitationId,
          )
        ) {
          try {
            const data = await request<{ invitation: Invitation }>(
              `/invitations/${encodeURIComponent(route.invitationId)}`,
            );
            invitationData.invitations.push(data.invitation);
          } catch (error) {
            if (
              error instanceof PlatformError &&
              [403, 404].includes(error.status)
            ) {
              if (version === refreshVersion.current) go("invitations");
            } else throw error;
          }
        }
      }
      if (version !== refreshVersion.current) return;
      const nextPlayerId = nextSession.user?.playerId ?? null;
      if (
        nextPlayerId === null ||
        (sessionPlayerId.current !== undefined &&
          sessionPlayerId.current !== nextPlayerId)
      )
        clearTelegramAttempt();
      sessionPlayerId.current = nextPlayerId;
      setSession(nextSession);
      setGames(gameData.games);
      setSocial(friendData);
      setRooms(roomData.rooms);
      setHiddenRoomCount(roomData.hiddenRoomCount ?? 0);
      setInvitations(invitationData.invitations);
      setTelegram(telegramData);
      setSelectedRoom(nextRoom);
      setGuestRoomMissing(nextGuestRoomMissing);
      setOffline(false);
      setLoaded(true);
    })();
    refreshPending.current = work;
    void work
      .finally(() => {
        if (refreshPending.current === work) refreshPending.current = null;
      })
      .catch(() => {});
    return work;
  }, [route.roomId, route.invitationId,route.page]);

  useEffect(() => {
    let live = true;
    let ticks = 0;
    const update = (initial = false) => {
      // A slow refresh must be allowed to finish. Starting another background
      // request would invalidate its result every four seconds. A new route or
      // language still starts immediately and supersedes the previous request.
      // Tidebreak owns its live room and visibility refresh while mounted.
      if (!initial && route.roomId && ownRoomFeed.current === route.roomId) return;
      if (busyRef.current || (!initial && refreshPending.current)) return;
      void refresh(!initial && !!route.roomId && ++ticks % 10 !== 0).catch((error) => {
        if (!live) return;
        setOffline(true);
        setLoaded(true);
        // Pollers outlive the guest's first render. A live room already shows
        // its reconnect state and must not keep an old sign-in error afterwards.
        if (!session && !sessionPlayerId.current)
          setNotice({
            text:
              error instanceof PlatformError && error.code === "NETWORK"
                ? t(...errorCopy.NETWORK)
                : t(
                    "Не получилось. Попробуйте ещё раз.",
                    "Something went wrong. Please try again.",
                  ),
            error: true,
          });
      });
    };
    // A guest can navigate inside perform() before its finally block runs.
    // Keep that route's initial session load, even if polling is suspended.
    const first = () => update(true);
    if (!seed || !sessionPlayerId.current || route.roomId!==seed.room.roomId) {
      if (busyRef.current) refreshOnIdle.current = first;
      else first();
    } else void request<{games:Game[]}>("/games").then(data=>{if(live)setGames(data.games);}).catch(()=>{});
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") update();
    }, route.roomId ? 1500 : 4000);
    const visible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      live = false;
      if (refreshOnIdle.current === first) refreshOnIdle.current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
    // Session is refreshed by this polling function; it is not a dependency that restarts polling.
  }, [refresh, t, route.roomId]);

  const perform: Perform = async (action, success) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      if (route.roomId || cataloguePage) {
        ++refreshVersion.current;
        refreshPending.current=null;
      }
      else await refreshPending.current?.catch(() => {});
      await action();
      if (success) setNotice({ text: success, error: false });
      return true;
    } catch (error) {
      const copy = error instanceof PlatformError ? errorCopy[error.code] : undefined;
      const changed = route.roomId && error instanceof PlatformError && error.code === "STALE_REVISION";
      setNotice({
        text: changed ? t(
          "Состав или настройки комнаты изменились. Проверьте их и повторите действие.",
          "The players or settings changed. Check the room and try again.",
        ) : copy
          ? t(...copy)
          : t(
              "Не получилось. Попробуйте ещё раз.",
              "Something went wrong. Please try again.",
            ),
        error: true,
      });
      await refresh().catch(() => setOffline(true));
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
      const pending = refreshOnIdle.current;
      refreshOnIdle.current = null;
      pending?.();
    }
  };
  const mutate = (path: string, body: unknown = {}, success?: string) =>
    perform(async () => {
      const data = await request<{ room?:Room }>(path, body);
      if (data.room && data.room.roomId === route.roomId) setSelectedRoom(data.room);
      else await refresh();
    }, success);
  const pendingCount = invitations.filter(
    (i) =>
      i.invitee.playerId === user?.playerId &&
      ["pending", "accepted"].includes(i.status) &&
      !joinedInvitation(i),
  ).length;
  const friendCount = social.incoming.length;
  const islandMatch = route.page === "rooms" && !!route.roomId && selectedRoom?.gameId === "district" &&
    (selectedRoom.state === "playing" || selectedRoom.state === "finished") && selectedRoom.rulesVersion !== DISTRICT_RULES_VERSION;
  const territorialMatch = islandMatch && selectedRoom?.rulesVersion === TERRITORY_RULES;
  const title = {
    home: "Iva Games",
    "knock-first": t("Сначала постучи", "Knock First"),
    chess: t("Шахматы", "Chess"),
    games: t("Другие игры", "Other games"),
    login: t("Войти", "Sign in"),
    friends: t("Друзья", "Friends"),
    rooms: t("Мои комнаты", "My rooms"),
    invitations: t("Приглашения", "Invitations"),
    profile: t("Мой профиль", "My profile"),
    join: t("Вход в комнату", "Join a room"),
  }[route.page];
  useEffect(() => {
    document.title = title === "Iva Games" ? title : `${title} — Iva Games`;
  }, [title]);
  const availableGames = games.filter(g => g.status === "available" && (isListedGame(g.gameId) || g.gameId === "platform-lab"));
  const linkedGame = createGame && isParty(createGame) && !isListedGame(createGame) ? gameForLink(games, createGame) : undefined;
  const existingFriend = (playerId: string) =>
    social.friends.some((p) => p.playerId === playerId);
  const outgoingRequest = (playerId: string) =>
    social.outgoing.find((r) => r.player.playerId === playerId);
  const incomingRequest = (playerId: string) =>
    social.incoming.find((r) => r.player.playerId === playerId);

  const socialAction = (player: PublicPlayer): ReactNode => {
    const outgoing = outgoingRequest(player.playerId);
    const incoming = incomingRequest(player.playerId);
    if (existingFriend(player.playerId))
      return (
        <span className="tag success">
          <Icon name="check" size={14} />
          {t("Уже в друзьях", "Already friends")}
        </span>
      );
    if (social.blocked.some((p) => p.playerId === player.playerId))
      return (
        <button
          className="button small secondary"
          disabled={busy}
          onClick={() =>
            void mutate(
              `/blocks/${player.playerId}/remove`,
              {},
              t("Блокировка снята.", "Player unblocked."),
            )
          }
        >
          {t("Разблокировать", "Unblock")}
        </button>
      );
    if (incoming)
      return (
        <button
          className="button small primary"
          disabled={busy}
          onClick={() =>
            void mutate(
              `/friend-requests/${incoming.requestId}/accept`,
              {},
              t("Теперь вы друзья.", "You are now friends."),
            )
          }
        >
          {t("Принять", "Accept")}
        </button>
      );
    if (outgoing)
      return (
        <button
          className="button small secondary"
          disabled={busy}
          onClick={() =>
            void mutate(`/friend-requests/${outgoing.requestId}/cancel`)
          }
        >
          {t("Отменить заявку", "Cancel request")}
        </button>
      );
    return (
      <button
        className="button small primary"
        disabled={busy || player.playerId === user?.playerId}
        onClick={() =>
          void perform(async () => {
            await request("/friend-requests", { playerId: player.playerId });
            const latest = await request<Social>("/friends");
            await refresh();
            const feedback = friendRequestFeedback(latest, player.playerId);
            setNotice({
              text: feedback === "received"
                ? t("Вам уже пришла заявка. Примите её.", "They already sent you a request. Accept it to become friends.")
                : feedback === "friends"
                  ? t("Вы уже друзья.", "You are already friends.")
                  : t("Заявка отправлена.", "Friend request sent."),
              error: false,
            });
          })
        }
      >
        <Icon name="plus" size={16} />
        {t("Добавить", "Add friend")}
      </button>
    );
  };

  const strategyRound = selectedRoom && route.page === "rooms" && route.roomId === selectedRoom.roomId
    && isStrategy(selectedRoom.gameId) && !selectedRoom.archived && selectedRoom.matchId
    && (selectedRoom.state === "playing" || selectedRoom.state === "finished");
  return (
    <LanguageContext.Provider value={{ lang, t, setLanguage: setLang }}>
      {selectedRoom && !territorialMatch && !((isStrategy(selectedRoom.gameId) || isParty(selectedRoom.gameId) || selectedRoom.gameId === "walking-crowns" || isAtelier(selectedRoom.gameId) || selectedRoom.gameId === "bubble-loot" || selectedRoom.gameId === "gold-vein") && selectedRoom.matchId) && !selectedRoom.archived && user && ["lobby","playing","starting","finished"].includes(selectedRoom.state) &&
        <RoomTools lang={lang} game={selectedRoom.gameId} current={selectedRoom}/>}
      <div className={`portal ${strategyRound ? "strategy-round" : ""} ${user && !guestRoomId && !entrance && !cataloguePage && route.page !== "login" && route.page !== "join" && route.page !== "knock-first" ? "signed-in" : ""}`}>
        {!cataloguePage && (
          <div className="language-switch" aria-label={t("Язык", "Language")}>
            <button aria-pressed={lang === "ru"} onClick={() => setLang("ru")}>
              RU
            </button>
            <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>
              EN
            </button>
          </div>
        )}
        {!user && !entrance && !cataloguePage && route.page !== "join" && route.page !== "knock-first" && (
          <nav
            className="guest-games"
            aria-label={t("Разделы игр", "Game collections")}
          >
            <PortalLink className="button secondary small" href={chessHomeUrl}>
              {t("Шахматы", "Chess")}
            </PortalLink>
            <PortalLink className="button secondary small" href="/games">
              {t("Другие игры", "Other games")}
            </PortalLink>
          </nav>
        )}
        {user && !guestRoomId && !entrance && !cataloguePage && route.page !== "login" && route.page !== "join" && route.page !== "knock-first" && (
          <a
            className="mobile-account"
            href="#/profile"
            aria-label={t("Мой профиль", "My profile")}
          >
            <Avatar player={user} />
          </a>
        )}
        {notice && (
          <div
            className={`toast ${notice.error ? "error" : "success"}`}
            role={notice.error ? "alert" : "status"}
          >
            <span>{notice.text}</span>
            <button
              className="icon-button"
              onClick={() => setNotice(null)}
              aria-label={t("Закрыть уведомление", "Dismiss notification")}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        {!loaded && !cataloguePage ? (
          <div className="loading-page">
            <Brand />
            <span className="spinner" />
            <p>{t("Загружаем…", "Loading…")}</p>
          </div>
        ) : !session && !cataloguePage ? (
          <div className="loading-page">
            <Brand />
            <Empty
              icon="rooms"
              title={t("Не получается подключиться", "Unable to connect")}
            >
              {t(
                "Проверьте соединение и попробуйте ещё раз.",
                "Check the connection and try again.",
              )}
            </Empty>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void perform(refresh)}
            >
              {t("Повторить", "Retry")}
            </button>
          </div>
        ) : route.page === "knock-first" && !entrance ? (
          !isGameAvailableOnDevice("knock-first", navigator) ? <DesktopOnly onBack={() => go("games")} /> : <Suspense fallback={<div className="loading-page"><span className="spinner" /></div>}><KnockLanding language={lang} signedIn={!!user} onExit={() => go("games")} onCreate={(settings, capacity) => {
            if (!user || !verified) { sessionStorage.setItem("iva.knock.return", "1"); go(user ? "profile" : "login"); return; }
            void perform(async () => {
              const data = await request<{ room: Room }>("/rooms", { gameId: "knock-first", capacity, title: settings.tutorial ? t("Учебная смена", "Training shift") : t("Архивная смена", "Archive shift"), settings });
              if (settings.practice) await request(`/rooms/${data.room.roomId}/bots`, { difficulty: "normal", expectedRevision: data.room.revision });
              await refresh(); go("rooms", data.room.roomId);
            });
          }} /></Suspense>
        ) : route.page === "join" ? (
          <GuestJoin key={route.guestToken} token={route.guestToken ?? ""} user={user} busy={busy} perform={perform} refresh={refresh} />
        ) : cataloguePage ? (
          <Catalogue page={cataloguePage} games={games} user={guestRoomId ? null : user} busy={busy} loading={!loaded} offline={offline}
            retry={() => void perform(refresh)}
            onPlay={(game) => {
              if (!user || guestRoomId) go("rooms");
              else if (!verified) go("profile");
              else if ((isParty(game.gameId) || game.gameId === "walking-crowns" || game.gameId === "monster-view" || isAtelier(game.gameId) || game.gameId === "bubble-loot") || game.gameId === "valet") void perform(async () => {
                const data = await createPartyRoom(game.gameId,lang);
                go("rooms",data.room.roomId);
                setSelectedRoom(data.room);
                setFresh(data);
              });
              else setCreateGame(game.gameId);
            }}
            onAbout={setGameInfo}
          />
        ) : user && guestRoomId ? (
          route.roomId === guestRoomId && selectedRoom ? (
            <main className={`workspace guest-workspace ${territorialMatch ? "territorial-workspace" : islandMatch ? "district-match-workspace" : ""}`}>
              <RoomDetail room={selectedRoom} user={user} games={games} friends={[]} invitations={[]}
                busy={busy} mutate={mutate} perform={perform} refresh={refresh} />
            </main>
          ) : route.roomId === guestRoomId && !guestRoomMissing && !offline ? (
            <div className="loading-page"><Brand /><span className="spinner" /><p>{t("Открываем комнату…", "Opening room…")}</p></div>
          ) : (
            <main className="guest-entrance">
              <Brand />
              <div className="auth-card">
                <h2>{route.roomId ? t("Комната недоступна", "Room unavailable") : t("Гостевой вход", "Guest access")}</h2>
                {!route.roomId && <PortalLink className="button primary wide" href={`/rooms/${guestRoomId}`}>{t("Вернуться в комнату", "Return to room")}</PortalLink>}
                <button className="button secondary wide" disabled={busy} onClick={() => void perform(async () => {
                  await request("/auth/logout", {});
                  await refresh();
                  go("login");
                })}>{t("Войти в аккаунт", "Sign in to your account")}</button>
              </div>
            </main>
          )
        ) : !user || entrance || route.page === "login" ? (
          <Auth
            busy={busy}
            perform={perform}
            onAuthenticated={async () => {
              await refresh();
              const returnPath = gameReturnPath();
              if (returnPath && !entrance) { location.assign(returnPath); return; }
              if (sessionStorage.getItem("iva.knock.return")) { sessionStorage.removeItem("iva.knock.return"); history.replaceState(null, "", "/games/knock-first"); window.dispatchEvent(new PopStateEvent("popstate")); }
              else if (readRoute().page === "login" && !entrance) go("home", undefined, true);
            }}
            auth={session?.auth}
            entrance={user && entrance?.kind === "telegram" ? null : entrance}
            clearEntrance={() => {
              setEntrance(null);
              go(user ? "profile" : "login", undefined, true);
            }}
          />
        ) : (
          <>
            <aside className="sidebar">
              <Brand />
              <nav aria-label={t("Основное меню", "Main navigation")}>
                {(["games", "friends", "rooms", "invitations"] as const).map(
                  (page) => (
                    <a
                      key={page}
                      href={page === "games" ? "/" : `/${page}`}
                      className={`nav-item ${route.page === page ? "active" : ""}`}
                      aria-current={route.page === page ? "page" : undefined}
                    >
                      <Icon name={page === "invitations" ? "mail" : page} />
                      <span>
                        {
                          {
                            games: t("Каталог", "Games"),
                            friends: t("Друзья", "Friends"),
                            rooms: t("Комнаты", "Rooms"),
                            invitations: t("Приглашения", "Invitations"),
                          }[page]
                        }
                      </span>
                      {((page === "invitations" && pendingCount > 0) ||
                        (page === "friends" && friendCount > 0)) && (
                        <b className="nav-count">
                          {page === "friends" ? friendCount : pendingCount}
                        </b>
                      )}
                    </a>
                  ),
                )}
              </nav>
              <div className="sidebar-bottom">
                <a
                  className={`account-link ${route.page === "profile" ? "active" : ""}`}
                  href="#/profile"
                >
                  <Avatar player={user} />
                  <span>
                    <strong>{user.displayName}</strong>
                    <small>@{user.handle}</small>
                  </span>
                  <Icon name="settings" size={18} />
                </a>
                <button
                  className="logout-button"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      await request("/auth/logout", {});
                      await refresh();
                    })
                  }
                >
                  <Icon name="logout" size={18} />
                  <span>{t("Выйти", "Sign out")}</span>
                </button>
              </div>
            </aside>
            <main className={`workspace ${territorialMatch ? "territorial-workspace" : islandMatch ? "district-match-workspace" : ""}`}>
              {!islandMatch && !route.roomId && <header className="page-heading">
                <div>
                  <p className="greeting">
                    {t("Рады видеть,", "Welcome,")} {user.displayName}
                  </p>
                  <h1>{title}</h1>
                </div>
                {verified && route.page !== "profile" && (
                  <button
                    className="button primary"
                    disabled={busy || !availableGames.length}
                    onClick={() =>
                      setCreateGame(availableGames[0]?.gameId || "")
                    }
                  >
                    <Icon name="plus" size={19} />
                    <span>{t("Создать комнату", "Create room")}</span>
                  </button>
                )}
              </header>}
              {offline && (
                <div className="connection-banner" role="status">
                  <span>
                    {t(
                      "Нет связи. Попробуйте ещё раз.",
                      "No connection. Please try again.",
                    )}
                  </span>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => void perform(refresh)}
                  >
                    {t("Обновить", "Refresh")}
                  </button>
                </div>
              )}
              {!verified && (
                <section className="verification-banner">
                  <span className="verification-icon">
                    <Icon name="mail" size={30} />
                  </span>
                  <div>
                    <h2>{t("Подтвердите почту", "Confirm your email")}</h2>
                    <p>
                      {t("Откройте письмо на", "Open the email sent to")}{" "}
                      <strong>{user.email}</strong>.{" "}
                      {t(
                        "После подтверждения можно добавлять друзей и создавать комнаты.",
                        "Then you can add friends and create rooms.",
                      )}
                    </p>
                  </div>
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() =>
                      void mutate(
                        "/auth/resend-verification",
                        {},
                        t(
                          "Письмо отправлено. Проверьте входящие и спам.",
                          "Email sent. Check your inbox and spam folder.",
                        ),
                      )
                    }
                  >
                    {t("Отправить ещё раз", "Resend email")}
                  </button>
                </section>
              )}
              {verified && route.page === "friends" && (
                <>
                  <section className="search-section">
                    <div>
                      <h2>{t("Найдите своих", "Find your people")}</h2>
                      <p>
                        {t("Поделитесь ником", "Share your username")}{" "}
                        <strong>@{user.handle}</strong>{" "}
                        {t(
                          "или найдите друга ниже.",
                          "or find a friend below.",
                        )}
                      </p>
                    </div>
                    <form
                      className="search-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void perform(async () => {
                          const data = await request<{
                            players: PublicPlayer[];
                          }>(
                            `/players?handle=${encodeURIComponent(search.trim().replace(/^@/, ""))}`,
                          );
                          setSearchResults(data.players);
                        });
                      }}
                    >
                      <label className="sr-only" htmlFor="friend-search">
                        {t("Имя пользователя друга", "Friend’s username")}
                      </label>
                      <input
                        id="friend-search"
                        minLength={search.startsWith("@") ? 4 : 3}
                        maxLength={25}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t("@имя_друга", "@friend_username")}
                        required
                        autoComplete="off"
                      />
                      <button
                        className="button primary"
                        disabled={busy}
                        type="submit"
                      >
                        {t("Найти", "Find")}
                      </button>
                    </form>
                  </section>
                  {searchResults && (
                    <section className="list-section">
                      <div className="section-title">
                        <h2>{t("Результаты поиска", "Search results")}</h2>
                        <button
                          className="text-button"
                          onClick={() => setSearchResults(null)}
                        >
                          {t("Скрыть", "Hide")}
                        </button>
                      </div>
                      {searchResults.filter((p) => p.playerId !== user.playerId)
                        .length ? (
                        searchResults
                          .filter((p) => p.playerId !== user.playerId)
                          .map((player) => (
                            <PlayerRow player={player} key={player.playerId}>
                              {socialAction(player)}
                            </PlayerRow>
                          ))
                      ) : (
                        <p className="inline-empty">
                          {t(
                            "Никого не нашли. Проверьте написание имени.",
                            "No players found. Check the spelling.",
                          )}
                        </p>
                      )}
                    </section>
                  )}
                  {social.incoming.length > 0 && (
                    <section className="list-section">
                      <h2>
                        {t("Хотят дружить", "Friend requests")}{" "}
                        <span className="count-label">
                          {social.incoming.length}
                        </span>
                      </h2>
                      {social.incoming.map((item) => (
                        <PlayerRow key={item.requestId} player={item.player}>
                          <button
                            className="button small primary"
                            disabled={busy}
                            onClick={() =>
                              void mutate(
                                `/friend-requests/${item.requestId}/accept`,
                                {},
                                t("Теперь вы друзья.", "You are now friends."),
                              )
                            }
                          >
                            {t("Принять", "Accept")}
                          </button>
                          <button
                            className="button small secondary"
                            disabled={busy}
                            onClick={() =>
                              void mutate(
                                `/friend-requests/${item.requestId}/decline`,
                              )
                            }
                          >
                            {t("Отклонить", "Decline")}
                          </button>
                        </PlayerRow>
                      ))}
                    </section>
                  )}
                  <section className="list-section">
                    <h2>
                      {t("Мои друзья", "My friends")}{" "}
                      <span className="count-label">
                        {social.friends.length}
                      </span>
                    </h2>
                    {social.friends.length ? (
                      social.friends.map((player) => (
                        <PlayerRow player={player} key={player.playerId}>
                          <button
                            className="button small primary"
                            disabled={busy}
                            onClick={() => setInviteFriend(player)}
                          >
                            <Icon name="mail" size={16} />
                            {t("Пригласить", "Invite")}
                          </button>
                          <details className="row-menu">
                            <summary
                              aria-label={`${t("Действия для", "Actions for")} ${player.displayName}`}
                            >
                              •••
                            </summary>
                            <div>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void mutate(
                                    `/friends/${player.playerId}/remove`,
                                    {},
                                    t(
                                      "Друг удалён из списка.",
                                      "Friend removed.",
                                    ),
                                  )
                                }
                              >
                                {t("Удалить из друзей", "Remove friend")}
                              </button>
                              <button
                                className="danger-text"
                                disabled={busy}
                                onClick={() =>
                                  void mutate(
                                    "/blocks",
                                    { playerId: player.playerId },
                                    t("Игрок заблокирован.", "Player blocked."),
                                  )
                                }
                              >
                                {t("Заблокировать", "Block")}
                              </button>
                            </div>
                          </details>
                        </PlayerRow>
                      ))
                    ) : (
                      <Empty
                        title={t(
                          "Давайте соберём компанию",
                          "Let’s get everyone together",
                        )}
                      >
                        {t(
                          "Найдите друга по нику и отправьте заявку.",
                          "Find a friend by username and send a request.",
                        )}
                      </Empty>
                    )}
                  </section>
                  {social.outgoing.length > 0 && (
                    <section className="list-section">
                      <h2>{t("Ждём ответа", "Waiting for a response")}</h2>
                      {social.outgoing.map((item) => (
                        <PlayerRow key={item.requestId} player={item.player}>
                          <span className="muted small-copy">
                            {t("Заявка отправлена", "Request sent")}
                          </span>
                          <button
                            className="button small secondary"
                            disabled={busy}
                            onClick={() =>
                              void mutate(
                                `/friend-requests/${item.requestId}/cancel`,
                              )
                            }
                          >
                            {t("Отменить", "Cancel")}
                          </button>
                        </PlayerRow>
                      ))}
                    </section>
                  )}
                  {social.blocked.length > 0 && (
                    <details className="blocked-section">
                      <summary>
                        {t("Заблокированные игроки", "Blocked players")} (
                        {social.blocked.length})
                      </summary>
                      {social.blocked.map((player) => (
                        <PlayerRow player={player} key={player.playerId}>
                          <button
                            className="button small secondary"
                            disabled={busy}
                            onClick={() =>
                              void mutate(`/blocks/${player.playerId}/remove`)
                            }
                          >
                            {t("Разблокировать", "Unblock")}
                          </button>
                        </PlayerRow>
                      ))}
                    </details>
                  )}
                </>
              )}
              {verified &&
                route.page === "rooms" &&
                (route.roomId ? (
                  selectedRoom ? (
                    <RoomDetail
                      room={selectedRoom}
                      firstLink={fresh?.room.roomId===selectedRoom.roomId?fresh.url:undefined}
                      createNext={() => setCreateGame(selectedRoom.gameId)}
                      user={user}
                      games={games}
                      friends={social.friends}
                      invitations={invitations}
                      busy={busy}
                      mutate={mutate}
                      perform={perform}
                      refresh={refresh}
                    />
                  ) : (
                    <div className="loading-section">
                      <span className="spinner" />
                      <p>{t("Открываем комнату…", "Opening room…")}</p>
                      <button
                        className="text-button"
                        onClick={() => go("rooms")}
                      >
                        {t("К списку комнат", "Back to rooms")}
                      </button>
                    </div>
                  )
                ) : (
                  <section className="rooms-section">
                    {(rooms.some((room) => room.state === "finished" || room.state === "cancelled") || hiddenRoomCount > 0) && (
                      <div className="room-list-tools">
                        {rooms.some((room) => room.state === "finished" || room.state === "cancelled") && (
                          <button className="button secondary small" disabled={busy} onClick={() => void mutate("/rooms/history/clear", {})}>
                            {t("Очистить завершённые", "Clear finished rooms")}
                          </button>
                        )}
                        {hiddenRoomCount > 0 && (
                          <button className="button secondary small" disabled={busy} onClick={() => void mutate("/rooms/history/restore", {})}>
                            {t("Показать завершённые", "Show finished rooms")}
                          </button>
                        )}
                      </div>
                    )}
                    {rooms.length ? (
                      <div className="room-list">
                        {rooms.map((room) => (
                          <button
                            className="room-summary"
                            key={room.roomId}
                            onClick={() => go("rooms", room.roomId)}
                          >
                            <span className={`room-game-icon ${room.gameId}`}>
                              <Icon name="rooms" size={26} />
                            </span>
                            <span className="room-summary-copy">
                              <strong>{room.title}</strong>
                              <small>
                                {games.find((g) => g.gameId === room.gameId)
                                  ? gameTitle(
                                      games.find(
                                        (g) => g.gameId === room.gameId,
                                      )!,
                                      lang,
                                    )
                                  : registration(room.gameId)?.title[lang] ?? room.gameId}
                              </small>
                            </span>
                            <span className="room-people">
                              {room.members.length}/{room.capacity}
                            </span>
                            <StateBadge state={room.state} />
                            <Icon name="arrow" size={20} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <Empty
                        icon="rooms"
                        title={t(
                          "Ваш стол пока свободен",
                          "Your table is waiting",
                        )}
                        action={
                          <button
                            className="button primary"
                            disabled={busy || !availableGames.length}
                            onClick={() =>
                              setCreateGame(availableGames[0]?.gameId || "")
                            }
                          >
                            <Icon name="plus" size={18} />
                            {t(
                              "Создать первую комнату",
                              "Create your first room",
                            )}
                          </button>
                        }
                      >
                        {t(
                          "Выберите игру, пригласите друзей и начинайте, когда все готовы.",
                          "Choose a game, invite friends, and start when everyone is ready.",
                        )}
                      </Empty>
                    )}
                  </section>
                ))}
              {verified && route.page === "invitations" && (
                <Invitations
                  user={user}
                  invitations={invitations}
                  focusedId={route.invitationId}
                  busy={busy}
                  mutate={mutate}
                  perform={perform}
                  refresh={refresh}
                />
              )}
              {route.page === "profile" && (
                <Profile
                  key={user.playerId}
                  user={user}
                  telegram={telegram}
                  onTelegramChange={setTelegram}
                  busy={busy}
                  mutate={mutate}
                  perform={perform}
                  refresh={refresh}
                />
              )}
              {!verified &&
                !cataloguePage &&
                route.page !== "profile" && (
                  <Empty
                    icon="mail"
                    title={t(
                      "Продолжим после подтверждения",
                      "Continue after confirming your email",
                    )}
                  >
                    {t(
                      "Откройте письмо и подтвердите адрес.",
                      "Open the email and confirm your address.",
                    )}
                  </Empty>
                )}
            </main>
          </>
        )}
        {createGame !== null && (
          <CreateRoom
            games={linkedGame ? [linkedGame] : availableGames}
            initialGame={createGame}
            busy={busy}
            close={() => setCreateGame(null)}
            create={(body) =>
              perform(async () => {
                const data = await request<{ room: Room;url?:string }>("/rooms", {...body,guestLink:true});
                setCreateGame(null);
                go("rooms", data.room.roomId);
                setSelectedRoom(data.room);
                setFresh(data);
              })
            }
          />
        )}
        {inviteFriend && (
          <Modal
            title={`${t("Пригласить", "Invite")} ${inviteFriend.displayName}`}
            onClose={() => setInviteFriend(null)}
          >
            <p className="muted">
              {t(
                "Выберите комнату для приглашения.",
                "Choose a room to invite them to.",
              )}
            </p>
            {rooms.filter(
              (room) =>
                room.hostPlayerId === user?.playerId && room.state === "lobby",
            ).length ? (
              <div className="choice-list">
                {rooms
                  .filter(
                    (room) =>
                      room.hostPlayerId === user?.playerId &&
                      room.state === "lobby",
                  )
                  .map((room) => (
                    <button
                      key={room.roomId}
                      className="room-choice"
                      disabled={
                        busy ||
                        room.members.some(
                          (m) => m.playerId === inviteFriend.playerId,
                        )
                      }
                      onClick={() =>
                        void perform(
                          async () => {
                            await request(`/rooms/${room.roomId}/invitations`, {
                              playerId: inviteFriend.playerId,
                            });
                            setInviteFriend(null);
                            await refresh();
                          },
                          t("Приглашение отправлено.", "Invitation sent."),
                        )
                      }
                    >
                      <span>
                        <strong>{room.title}</strong>
                        <small>
                          {room.members.length}/{room.capacity}{" "}
                          {t("мест", "seats")}
                        </small>
                      </span>
                      <Icon name="mail" />
                    </button>
                  ))}
              </div>
            ) : (
              <Empty
                icon="rooms"
                title={t("Сначала создайте комнату", "Create a room first")}
                action={
                  <button
                    className="button primary"
                    onClick={() => {
                      setInviteFriend(null);
                      setCreateGame(availableGames[0]?.gameId || "");
                    }}
                  >
                    {t("Создать комнату", "Create room")}
                  </button>
                }
              >
                {t(
                  "Из своей комнаты можно приглашать друзей.",
                  "You can invite friends from a room you host.",
                )}
              </Empty>
            )}
          </Modal>
        )}
        {gameInfo && (
          <Modal
            title={gameTitle(gameInfo, lang)}
            onClose={() => setGameInfo(null)}
          >
            <GameArt kind={gameInfo.gameId} />
            <p>{gameDescription(gameInfo.gameId, lang)}</p>
            <p className="muted">{t("Скоро здесь", "Coming soon")}</p>
          </Modal>
        )}
      </div>
    </LanguageContext.Provider>
  );
}

function PlayerRow({
  player,
  children,
}: {
  player: PublicPlayer;
  children: ReactNode;
}) {
  return (
    <div className="player-row">
      <Avatar player={player} />
      <div className="player-name">
        <strong>{player.displayName}</strong>
        <small>@{player.handle}</small>
      </div>
      <div className="player-actions">{children}</div>
    </div>
  );
}

function StateBadge({ state }: { state: Room["state"] }) {
  const { t } = useLanguage();
  return (
    <span className={`tag state-${state}`}>
      {
        {
          lobby: t("Собираемся", "Gathering"),
          starting: t("Запускаем", "Starting"),
          playing: t("Идёт игра", "Playing"),
          finished: t("Завершена", "Finished"),
          cancelled: t("Отменена", "Cancelled"),
        }[state]
      }
    </span>
  );
}


function CreateRoom({
  games,
  initialGame,
  busy,
  close,
  create,
}: {
  games: Game[];
  initialGame: string;
  busy: boolean;
  close: () => void;
  create: (body: {
    gameId: string;
    capacity: number;
    title: string;
    settings?: Record<string, unknown>;
  }) => Promise<boolean>;
}) {
  const { t, lang } = useLanguage();
  const [gameId, setGameId] = useState(initialGame || games[0]?.gameId || "");
  const game = games.find((item) => item.gameId === gameId);
  const [capacity, setCapacity] = useState(Math.min(game?.maxPlayers || 4, 4));
  const [changeValley, setChangeValley] = useState(false);
  const [title, setTitle] = useState("");
  const [forpostMap, setForpostMap] = useState('FP01');
  const [hotelSettings, setHotelSettings] = useState<HotelSettings>();
  const [districtMap, setDistrictMap] = useState<DistrictMap>(DISTRICT_ISLAND_MAPS[0]);
  const [territorialMap, setTerritorialMap] = useState(territoryMaps[0]);
  const [preset, setPreset] = useState(districtPreset(undefined));
  const [knockSettings, setKnockSettings] = useState<KnockSettings>(knockRoomSettings({}));
  const [newsEffects, setNewsEffects] = useState(districtNewsEffects(undefined));
  const [roomRules, setRoomRules] = useState(() => districtRoomRules());
  const [strategyMode, setStrategyMode] = useState("rivals");
  const [mineMode,setMineMode] = useState("rivals");
  const [tideTrack, setTideTrack] = useState(() => {
    const track = Number(new URL(location.href).searchParams.get("track"));
    return Number.isInteger(track) && track>=0 && track<tideTracks.ru.length ? track : 0;
  });
  const [shiftArena, setShiftArena] = useState("foundry");
  const [shiftRotate, setShiftRotate] = useState(true);
  const territorial = game?.rulesVersion === TERRITORY_RULES;
  const deviceBlocked = !!game && !isGameAvailableOnDevice(game.gameId, navigator);
  return (
    <Modal title={t("Новая комната", "New room")} onClose={close}>
      <RoomTools inline game={gameId} lang={lang}/>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (deviceBlocked) return;
          void create({
            gameId,
            capacity,
            title: title.trim() || t("Играем вместе", "Playing together"),
            ...(gameId === "knock-first" ? { settings: { ...knockSettings } } : {}),
            ...(isStrategy(gameId) ? {settings: {mode: strategyMode}} : {}),
            ...(gameId === "gold-vein" ? { settings: { mode: mineMode } } : {}),
            ...(gameId === "tidebreak" ? { settings: { track: tideTrack } } : {}),
            ...(gameId === "walking-crowns" ? { settings: { changeValley } } : {}),
            ...(gameId === "grand-hotel" ? {settings:{...hotelSettings}} : {}),
            ...(gameId === "district" ? {
              settings: territorial ? { mapId: territorialMap.id, mapVersion: territorialMap.version, newsPreset: preset, newsEffects, ...roomRules } :
                { mapId: districtMap.id, mapVersion: districtMap.version },
            } : gameId === 'forpost' ? { settings: { mapId: forpostMap, teamSize: capacity / 2, mapVersion: 'forpost-maps-0.1' } } : gameId === "shift" ? { settings: { arena: shiftArena, teamSize: capacity / 2, rotateRoles: shiftRotate, difficulty: "normal" } } : {}),
          });
        }}
      >
        <label>
          {t("Игра", "Game")}
          <select
            value={gameId}
            onChange={(event) => {
              const next = games.find((g) => g.gameId === event.target.value)!;
              setGameId(next.gameId);
              setCapacity(Math.min(next.maxPlayers, 4));
            }}
          >
            {games.map((item) => (
              <option key={item.gameId} value={item.gameId}>
                {gameTitle(item, lang)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Название комнаты", "Room name")}
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={60}
            placeholder={t("Играем вместе", "Playing together")}
          />
        </label>
        <label>
          {t("Мест за столом", "Seats at the table")}
          <select
            value={capacity}
            onChange={(event) => setCapacity(Number(event.target.value))}
          >
            {(gameId === "shift" ? [4, 6] : Array.from(
              {
                length: Math.max(
                  0,
                  (game?.maxPlayers || 0) - (game?.minPlayers || 0) + 1,
                ),
              },
              (_, i) => (game?.minPlayers || 2) + i,
            )).filter(count => gameId !== 'forpost' || count % 2 === 0).map((count) => (
              <option key={count} value={count}>
                {gameId === 'forpost' ? `${count / 2} × ${count / 2}` : count}
              </option>
            ))}
          </select>
        </label>
        {deviceBlocked && <p role="status">{t("Играйте на компьютере. Нужны мышь и клавиатура.", "Play on a computer with a mouse and keyboard.")}</p>}
        {gameId === "knock-first" && !deviceBlocked && <div className="kf kf-create-settings"><KnockSettingsFields value={knockSettings} onChange={setKnockSettings} language={lang} /></div>}
        {gameId === "grand-hotel" && <Suspense fallback={<span className="spinner" />}><HotelSettingsFields value={hotelSettings} onChange={setHotelSettings} locale={lang}/></Suspense>}
        {gameId === "district" && (territorial
          ? <><TerritorialMapPicker map={territorialMap} setMap={setTerritorialMap} />
            <TerritorialRoomRules rules={roomRules} setRules={setRoomRules} />
            <TerritorialNewsSettings preset={preset} setPreset={setPreset} effects={newsEffects} setEffects={setNewsEffects} /></>
          : <DistrictMapSelect value={districtMap.id} version={districtMap.version} onChange={setDistrictMap} />)}
        {gameId === 'forpost' && <ForpostMapSelect value={forpostMap} onChange={setForpostMap} />}
        {gameId === "walking-crowns" && <label><input type="checkbox" checked={changeValley}
          onChange={event=>setChangeValley(event.target.checked)}/>{t("Менять долину при реванше", "Change valley on rematch")}</label>}
        {isStrategy(gameId) && <StrategyMode value={strategyMode} change={setStrategyMode} lang={lang}/>}
        {gameId === "gold-vein" && <label>{t("Смена · 30 мин", "Shift · 30 min")}
          <select value={mineMode} onChange={event=>setMineMode(event.target.value)}>
            <option value="rivals">{t("Каждый за себя","Free for all")}</option>
            <option value="crew">{t("Вместе против ботов","Together vs bots")}</option>
            <option value="pairs">{t("Две команды через одного","Alternating teams")}</option>
          </select></label>}
        {gameId === "tidebreak" && <label>{t("Трасса", "Track")}
          <select value={tideTrack} onChange={e => setTideTrack(Number(e.target.value))}>
            {tideTracks[lang].map((name,i) => <option key={i} value={i}>{name}</option>)}
          </select>
        </label>}
        {gameId === "shift" && <><label>{t("Арена", "Arena")}<select value={shiftArena} onChange={e => setShiftArena(e.target.value)}><option value="foundry">{t("Крановый цех", "Crane foundry")}</option><option value="calibration">{t("Калибровка", "Calibration")}</option><option value="depot">{t("Склад модулей", "Module depot")}</option></select></label><label><input type="checkbox" checked={shiftRotate} onChange={e => setShiftRotate(e.target.checked)} /> {t("Смена ролей по раундам", "Rotate roles each round")}</label></>}
        <p className="form-note">
          <Icon name="lock" size={17} />
          {gameId === "district" || gameId === 'forpost'
            ? t(
              "Комната закрытая. После создания добавьте ботов или пригласите друзей.",
              "This room is private. Add bots or invite friends after creating it.",
            )
            : t(
              "Вход по приглашению или по гостевой ссылке. Ссылку можно отключить.",
              "Join by invitation or guest link. You can disable the link.",
            )}
        </p>
        <button
          className="button primary wide"
          disabled={busy || !game || deviceBlocked || (gameId === "grand-hotel" && hotelSettings?.playlist.length === 0)}
          type="submit"
        >
          {t("Создать комнату", "Create room")}
        </button>
      </form>
    </Modal>
  );
}

type Mutation = (
  path: string,
  body?: unknown,
  success?: string,
) => Promise<boolean>;

function RoomDetail({
  firstLink,
  createNext,
  room,
  user,
  games,
  friends,
  invitations,
  busy,
  mutate,
  perform,
  refresh,
}: {
  firstLink?: string;
  createNext?: () => void;
  room: Room;
  user: User;
  games: Game[];
  friends: PublicPlayer[];
  invitations: Invitation[];
  busy: boolean;
  mutate: Mutation;
  perform: Perform;
  refresh: () => Promise<void>;
}) {
  const { t, lang } = useLanguage();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [difficulty, setDifficulty] = useState<BotDifficulty>("normal");
  const host = user.playerId === room.hostPlayerId;
  const self = room.members.find((member) => member.playerId === user.playerId);
  const game = gameForLink(games, room.gameId);
  const teamsEqual = room.gameId !== 'forpost' || room.members.filter(member => forpostSetupFor(room, member).team === 'A').length === room.capacity / 2 && room.members.filter(member => forpostSetupFor(room, member).team === 'B').length === room.capacity / 2;
  const lobby = room.state === "lobby";
  const retiredLobby = lobby && room.gameId === "platform-lab" && !game;
  const openLobby = lobby && !retiredLobby;
  const theme = roomTheme(room.gameId);
  const defaultTitle = theme && game && Object.values(registration(room.gameId)?.title ?? {}).includes(room.title);
  const quickHost = host && ((isStrategy(room.gameId) || isParty(room.gameId) || room.gameId === "walking-crowns" || room.gameId === "monster-view" || isAtelier(room.gameId) || room.gameId === "bubble-loot") || room.gameId === "valet");
  const strategyIssue = isStrategy(room.gameId) && (
    room.settings.mode === 'pairs' && room.members.length % 2 !== 0
      ? t("Добавьте игрока или бота, чтобы уравнять команды.", "Add a player or bot to balance the teams.")
      : room.settings.mode === 'crew' && room.members.length === 6 && room.members.every(member => member.playerId)
      ? t("Оставьте одно место для бота.", "Leave one seat for a bot.") : "");
  const canStart =
    openLobby && !strategyIssue &&
    room.members.length >= (game?.minPlayers || 2) &&
    (room.gameId !== 'forpost' || room.members.length === room.capacity) &&
    teamsEqual &&
    room.members.every((member) => member.ready || (quickHost && member.playerId === user.playerId)) &&
    room.reservedSeats === 0;
  const freeSeats = room.capacity - room.members.length - room.reservedSeats;
  const roomInvites = invitations.filter(
    (invite) =>
      invite.roomId === room.roomId &&
      ["pending", "accepted"].includes(invite.status) &&
      !joinedInvitation(invite),
  );
  if (room.archived) {
    const scores = room.outcome?.scores ?? room.outcome?.times;
    const winners = room.outcome?.winners ?? room.outcome?.winnerParticipantIds;
    return <section className="room-detail" style={{paddingTop:user.guestRoomId ? 48 : 0,overflowWrap:"anywhere"}}>
      <h2>{t("Результаты","Results")} · {room.title}</h2>
      <p>{t("Комната закрыта. Реванш недоступен.","Room closed. Rematch unavailable.")}</p>
      {typeof room.outcome?.won === "boolean" && <h3>{room.outcome.won ? t("Победа","Victory") : t("Поражение","Defeat")}</h3>}
      <div style={{marginBlock:20}}>
      {room.members.map(m=><p key={m.participantId} style={{paddingBlock:6}}>
        {m.displayName}
        {Array.isArray(scores) && scores[m.seatIndex]!=null && " · "+String(scores[m.seatIndex])+(room.outcome?.times ? t(" с"," s") : "")}
        {scores && typeof scores==="object" && !Array.isArray(scores) && typeof (scores as Record<string,unknown>)[m.participantId]==="number"
          ? " · "+String((scores as Record<string,number>)[m.participantId]) : null}
        {Array.isArray(winners) && (winners.includes(m.seatIndex)||winners.includes(m.participantId)) && t(" · Победа"," · Winner")}
      </p>)}
      </div>
      {typeof room.outcome?.winner === "string" && <p>{t("Победа","Winner")} · {room.members.find(m=>m.participantId===room.outcome?.winner)?.displayName ?? room.outcome.winner}</p>}
      <a className="button primary" href={gameHome(room.gameId)}>{t("К игре","Back to game")}</a>
    </section>;
  }
  if (room.state==="cancelled") return <section className="room-detail" style={{paddingTop:user.guestRoomId ? 48 : 0}}>
    <h2>{t("Комната закрыта","Room closed")}</h2>
    <p>{t("Вернуться в эту партию уже нельзя.","This game can no longer be resumed.")}</p>
    <a className="button primary" href={gameHome(room.gameId)}>{t("К игре","Back to game")}</a>
  </section>;
  if (!isGameAvailableOnDevice(room.gameId, navigator)) return <DesktopOnly rooms onBack={() => go("rooms")} />;
  if (room.state === "starting" && room.countdownMs) return <RoomCountdown key={room.roomId} duration={room.countdownMs} gameId={room.gameId} refresh={refresh} />;
  const vote = () => mutate(`/rooms/${room.roomId}/rematch-vote`, { matchId: room.matchId });
  const resultActions = (language: Language) => <RematchActions room={room} user={user} lang={language} busy={busy} vote={vote}
    edit={() => void mutate(`/rooms/${room.roomId}/rematch`, { expectedRevision: room.revision })} />;
  if (room.gameId === "knock-first") return (
    <Suspense fallback={<span className="spinner" />}>
      <KnockFirst key={room.matchId ?? room.roomId} resultActions={resultActions} room={room} userId={user.playerId} friends={friends} language={lang} request={request}
        refresh={refresh} onExit={() => go("rooms")} onChooseMission={() => go("knock-first")}
        renderGuestLink={language => (
          <LanguageContext.Provider value={{ lang: language, t: (ru, en) => language === "ru" ? ru : en }}>
            <GuestRoomLink key={room.roomId} roomId={room.roomId} busy={busy} perform={perform} className="kf-button" />
          </LanguageContext.Provider>
        )}
      />
    </Suspense>
  );
  if (room.gameId === "shift") return <Suspense fallback={<span className="spinner" />}><ShiftRoom resultActions={resultActions} room={room} user={user} friends={friends} invitations={roomInvites} busy={busy} perform={perform} refresh={refresh} /></Suspense>;
  if (room.gameId === 'test-bench') return <Suspense fallback={<span className="spinner" />}><TestBenchRoom vote={vote} room={room} user={user} friends={friends} invitations={roomInvites} busy={busy} mutate={mutate} perform={perform} refresh={refresh} /></Suspense>;
  if (room.gameId === "walking-crowns" && room.matchId && ["playing","finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner"/>}><CrownsRoom key={room.matchId} lang={lang}
      rooms={language=><RoomTools lang={language} game={room.gameId} current={room} inline/>}
      connection={{request,roomId:room.roomId,matchId:room.matchId,finished:room.state==="finished",
        exit:()=>go("rooms"),resultActions}}/></Suspense>;
  }
  if (room.gameId === "monster-view" && room.matchId && ["playing","finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner"/>}><MonsterRoom key={room.matchId} lang={lang}
      connection={{path:"/rooms/" + room.roomId,match:room.matchId,request,exit:()=>location.assign("/games/monster-view"),vote}}
      voted={!!self && !!room.rematchSeats?.includes(self.seatIndex)} canVote={room.state === "finished"}/></Suspense>;
  }
  if (room.gameId === "valet" && room.matchId && ["playing","finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner"/>}><ValetRoom key={room.matchId} lang={lang}
      connection={{path:"/rooms/" + room.roomId,match:room.matchId,request,exit:()=>location.assign("/games/valet"),vote}}
      voted={!!self && !!room.rematchSeats?.includes(self.seatIndex)} canVote={room.state === "finished"}/></Suspense>;
  }
  if (room.gameId === "blind-fairway" && room.matchId && ["playing","finished"].includes(room.state)) {
    const path = "/rooms/" + room.roomId;
    return <Suspense fallback={<span className="spinner"/>}><Fairway key={room.matchId} lang={lang}
      path={path} match={room.matchId} request={request} exit={()=>go("rooms")} rematch={host ? async()=>{
        const latest=(await request<{room:Room}>(path)).room;
        if(latest.matchId!==room.matchId || latest.state!=="finished") throw Error("Match changed");
        await request(path+"/rematch",{expectedRevision:latest.revision}); await refresh();
      }:undefined}/></Suspense>;
  }
  if (isAtelier(room.gameId) && room.matchId && ["playing","finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner"/>}><Atelier key={room.matchId} id={room.gameId} lang={lang}
      room={room} vote={vote} voted={!!self && !!room.rematchSeats?.includes(self.seatIndex)}/></Suspense>;
  }
  if (room.gameId === "bubble-loot"  && room.matchId && ["playing","finished"].includes(room.state)) {
    const path = "/rooms/" + room.roomId;
    const matchId = room.matchId;
    const seats = room.rematchSeats ?? [];
    return <Suspense fallback={<span className="spinner"/>}><BubbleLoot key={matchId} locale={lang}
      connection={{ roomId: room.roomId, matchId }}
      rooms={language=><RoomTools inline lang={language} game={room.gameId} current={room}/>}
      leave={()=>go("rooms")}
      restart={{
        ready: !busy && room.state === "finished", voted: !!self && seats.includes(self.seatIndex), votes: seats.length,
        humans: room.members.filter(p => p.controller.kind === "human").length,
        edit: host ? () => void mutate(path + "/rematch", { expectedRevision: room.revision }) : undefined,
        pick: async (map, tick, me) => {
          try {
            await request(path + "/actions", {
              actionId: "salvage-" + matchId + "-" + me, expectedRevision: tick, payload: { matchId, map },
            });
            return map;
          } catch (error) {
            if (!(error instanceof PlatformError) || error.code !== "ACTION_CONFLICT") throw error;
            const { view } = await request<{view:{votes?:("same"|"new"|null)[]}}>(path + "/match");
            const chosen = view.votes?.[me];
            if (!chosen) throw error;
            return chosen;
          }
        },
        confirm: vote,
      }}/></Suspense>;
  }
  if (isStrategy(room.gameId) && room.matchId && ["playing","finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner"/>}>
      <Strategy game={room.gameId} lang={lang} room={room} resultActions={resultActions}/>
    </Suspense>;
  }
  if (room.gameId === "gold-vein" && room.matchId && ["playing","finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner"/>}><Vein key={room.matchId} lang={lang}
      connection={{roomId:room.roomId,matchId:room.matchId,finished:room.state==="finished",
        fetchResult:async()=> (await request<{view:Awaited<ReturnType<NonNullable<React.ComponentProps<typeof Vein>["connection"]>["fetchResult"]>>}>("/rooms/"+room.roomId+"/match")).view}}
      resultActions={resultActions} rooms={language=><RoomTools inline lang={language} game="gold-vein" current={room}/>}/></Suspense>;
  }
  if (room.gameId === "tidebreak") {
    return <Suspense fallback={<span className="spinner"/>}>
      <Tidebreak key={room.roomId} initial={room} playerId={user.playerId} locale={lang} />
    </Suspense>;
  }
  if (isParty(room.gameId) && room.matchId && ["playing","finished"].includes(room.state)) {
    const path = "/rooms/" + room.roomId;
    return <Suspense fallback={<span className="spinner"/>}><Party key={room.matchId} id={room.gameId} lang={lang}
      rooms={language=><RoomTools lang={language} game={room.gameId} current={room} inline/>}
      connection={{ request, path, match:room.matchId, exit:()=>go("rooms"), resultActions,
        rematch: async () => {
          if (room.state === "finished" && self && !room.rematchSeats?.includes(self.seatIndex)) await vote();
        } }}/></Suspense>;
  }
  if (room.gameId === "grand-hotel" && room.matchId && ["playing", "finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner" />}><GrandHotel resultActions={resultActions} key={room.matchId} roomId={room.roomId} locale={lang} onExit={() => go("rooms")} /></Suspense>;
  }
  if (room.rulesVersion === TERRITORY_RULES && room.matchId && ["playing", "finished"].includes(room.state)) {
    return <Suspense fallback={<span className="spinner" />}><TerritorialMatch resultActions={resultActions(lang)} key={room.matchId} room={room} refresh={refresh} /></Suspense>;
  }
  if (room.gameId === 'tyaga') return <section className="room-detail" data-stage="tyaga">
    <button className="back-link" onClick={() => go('rooms')}>‹ {user.guestRoomId ? t("Назад", "Back") : t("Мои комнаты", "My rooms")}</button>
    <div className="room-heading"><div><h2>{room.title}</h2><p>{game ? gameTitle(game, lang) : room.gameId} · {room.members.length}/{room.capacity} {t('участников', 'players')}</p></div><StateBadge state={room.state}/></div>
    <GameArt kind={room.gameId}/>
    {host && lobby && <GuestRoomLink direct key={room.roomId} roomId={room.roomId} busy={busy} perform={perform} />}
    <p>{lobby ? t('Маршрут, команда и оборудование собираются в самой игре.', 'Choose the route, crew and equipment inside the game.') : t('Ваша экспедиция сохранена. Откройте игру, чтобы продолжить.', 'Your expedition is saved. Open the game to continue.')}</p>
    <a className="button primary" href={`${realtimeRoutes[room.gameId]}?room=${encodeURIComponent(room.roomId)}`}>{lobby ? t('Открыть команду', 'Open crew') : t('Вернуться в игру', 'Return to game')} <Icon name="arrow"/></a>
  </section>;
  return (
    <section className="room-detail" data-stage={theme && lobby ? room.gameId : undefined}>
      <button className="back-link" onClick={() => go("rooms")}>
        ‹ {user.guestRoomId ? t("Назад", "Back") : t("Мои комнаты", "My rooms")}
      </button>
      <div className="room-heading">
        <div>
          <h2>{defaultTitle && game ? gameTitle(game, lang) : room.title}</h2>
          <p>
            {defaultTitle ? t("По приглашению", "Invite only") : game ? gameTitle(game, lang) : registration(room.gameId)?.title[lang] ?? room.gameId}{" "}
            <span className="separator">/</span> {room.members.length}/
            {room.capacity} {t("участников", "players")}
          </p>
        </div>
        <StateBadge state={room.state} />
        {host && openLobby && (
          <button
            className="icon-button room-settings"
            aria-label={t("Настройки комнаты", "Room settings")}
            onClick={() => setSettingsOpen(true)}
          >
            <Icon name="settings" />
          </button>
        )}
      </div>
      {lobby && isStrategy(room.gameId) && <p>
        {room.settings.mode === 'crew' ? t("Общий счёт против ботов. Если вы не добавите ботов, они присоединятся на старте.", "Shared score against bots. If you add none, bots join at launch.")
        : room.settings.mode === 'pairs' ? t("По списку мест. Первое, третье и пятое против второго, четвёртого и шестого.", "Seats one, three and five play against two, four and six.")
        : t("Каждый за себя · 30 минут", "Free for all · 30 minutes")} {strategyIssue}
      </p>}
      {lobby && room.gameId==="gold-vein" && <p>{room.settings.mode==="crew"
        ? t("Общая добыча против ботов. Если их не добавить, соперники появятся при старте.", "Shared haul vs bots. If none are added, opponents join at launch.")
        : room.settings.mode==="pairs" ? t("Команды по порядку в списке. Первый с третьим и пятым, второй с четвёртым и шестым.", "Teams by list order. First, third and fifth vs second, fourth and sixth.")
        : t("Каждый за себя. Доставьте больше всех за 30 минут.", "Free for all. Bank the most in 30 minutes.")}</p>}
      {lobby && room.rulesVersion === TERRITORY_RULES && <div className="room-tutorial-entry">
        <a className="button secondary small" href={practiceLink(room.roomId)}>{t("Обучение", "Tutorial")}</a>
      </div>}
      {lobby && room.gameId === "district" && (room.rulesVersion === TERRITORY_RULES
        ? <TerritorialLobby room={room} />
        : <DistrictLobbyMap rulesVersion={room.rulesVersion} mapId={room.settings.mapId} mapVersion={room.settings.mapVersion} />)}
      {room.gameId === 'forpost' && <ForpostRoomMap mapId={room.settings.mapId} />}
      <div className={`room-columns ${room.gameId === "district" && !lobby ? "district-playing-seats" : ""}`}>
        <div className="seats-panel">
          <div className="section-title">
            <h3>{theme ? t(...theme.roster) : t("За столом", "At the table")}</h3>
            {host && openLobby && (
              <div className="room-invite-actions">
                <button className="button small secondary" disabled={busy || freeSeats <= 0} onClick={() => setInviteOpen(true)}>
                  <Icon name="plus" size={17} />
                  {t("Пригласить", "Invite")}
                </button>
                <GuestRoomLink firstLink={firstLink} direct={!!theme || !!firstLink} key={room.roomId} roomId={room.roomId} busy={busy} perform={perform} />
              </div>
            )}
          </div>
          {room.members.map((member) => (
            <Fragment key={member.participantId}>
            <div
              className={`seat-row ${member.playerId === user.playerId ? "your-seat" : ""}`}
              key={member.participantId}
            >
              <span className="seat-number">{room.gameId === 'forpost' ? forpostSetupFor(room, member).team : member.seatIndex + 1}</span>
              <Avatar player={member} bot={member.controller.kind === "bot"} />
              <div className="player-name">
                <strong>
                  {room.gameId === "walking-crowns" && member.controller.kind === "bot" ? t("Бот", "Bot") + " " + (member.seatIndex + 1)
                    : room.gameId === "district" && member.controller.kind === "bot" ? districtBotName(member.seatIndex, lang) : member.displayName}
                  {member.playerId === user.playerId && (
                    <span className="you-label">{t("вы", "you")}</span>
                  )}
                </strong>
                <small>
                  {member.controller.kind === "bot"
                    ? `${t("Бот", "Bot")} / ${difficultyLabel(member.controller.difficulty, lang, room.gameId)}`
                    : member.playerId === room.hostPlayerId
                      ? t("Хозяин комнаты", "Room host")
                      : member.guest ? t("Гость", "Guest") : `@${member.handle}`}
                </small>
              </div>
              <span
                className={`ready-status ${member.ready ? "is-ready" : ""}`}
              >
                {((isStrategy(room.gameId) || isParty(room.gameId) || room.gameId === "walking-crowns" || room.gameId === "monster-view" || isAtelier(room.gameId) || room.gameId === "bubble-loot") || room.gameId === "valet") && member.playerId === room.hostPlayerId && lobby
                  ? t("Даёт старт", "Starts game") : member.ready ? (
                  <>
                    <Icon name="check" size={16} />
                    {t("Готов", "Ready")}
                  </>
                ) : (
                  t("Не готов", "Not ready")
                )}
              </span>
              {host && lobby && member.playerId !== user.playerId && (
                <details className="row-menu">
                  <summary
                    aria-label={`${t("Действия для", "Actions for")} ${member.displayName}`}
                  >
                    •••
                  </summary>
                  <div>
                    {member.controller.kind === "human" && !member.guest && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          void mutate(`/rooms/${room.roomId}/transfer-host`, {
                            playerId: member.playerId,
                            expectedRevision: room.revision,
                          })
                        }
                      >
                        {t("Передать комнату", "Make host")}
                      </button>
                    )}
                    <button
                      className="danger-text"
                      disabled={busy}
                      onClick={() =>
                        void mutate(
                          member.controller.kind === "bot"
                            ? `/rooms/${room.roomId}/bots/${member.participantId}/remove`
                            : `/rooms/${room.roomId}/kick`,
                          member.controller.kind === "bot"
                            ? { expectedRevision: room.revision }
                            : {
                                participantId: member.participantId,
                                expectedRevision: room.revision,
                              },
                        )
                      }
                    >
                      {member.controller.kind === "bot"
                        ? t("Убрать бота", "Remove bot")
                        : t("Убрать из комнаты", "Remove player")}
                    </button>
                  </div>
                </details>
              )}
            </div>
            {room.gameId === 'forpost' && <ForpostSetupFields room={room} member={member} userId={user.playerId} host={host} busy={busy} mutate={mutate} />}
            </Fragment>
          ))}
          {Array.from({ length: Math.max(0, room.reservedSeats) }, (_, i) => (
            <div className="seat-row vacant reserved" key={`reserved-${i}`}>
              <span className="vacant-symbol">
                <Icon name="mail" size={21} />
              </span>
              <div>
                <strong>{t("Место забронировано", "Seat reserved")}</strong>
                <small>
                  {t(
                    "Друг принял приглашение и скоро присоединится",
                    "Your friend accepted and can now join",
                  )}
                </small>
              </div>
            </div>
          ))}
          {!theme && Array.from({ length: Math.max(0, freeSeats) }, (_, i) => (
            <div className="seat-row vacant" key={`free-${i}`}>
              <span className="vacant-symbol">
                <Icon name="plus" size={21} />
              </span>
              <span>{t("Свободное место", "Open seat")}</span>
            </div>
          ))}
          {host && lobby && game?.supportsBots && (
            <div className="add-bot">
              <div>
                <Icon name="robot" size={20} />
                <span>{t("Добавить бота", "Add a bot")}</span>
              </div>
              <label className="sr-only" htmlFor="bot-difficulty">
                {t("Сложность бота", "Bot difficulty")}
              </label>
              <select
                id="bot-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as BotDifficulty)}
                disabled={busy || freeSeats <= 0}
              >
                {(["easy", "normal", "hard"] as const).map((level) => (
                  <option key={level} value={level}>
                    {difficultyLabel(level, lang, room.gameId)}
                  </option>
                ))}
              </select>
              <button
                className="button small secondary"
                disabled={busy || freeSeats <= 0}
                onClick={() =>
                  void mutate(`/rooms/${room.roomId}/bots`, {
                    difficulty,
                    expectedRevision: room.revision,
                  })
                }
              >
                {t("Добавить", "Add")}
              </button>
            </div>
          )}
        </div>
        <aside className="table-panel">
          {theme ? <GameArt kind={room.gameId}/> : <div className="table-illustration" aria-hidden="true">
            <span className="table-top" />
            <span className="table-piece piece-a" />
            <span className="table-piece piece-b" />
            <span className="table-card" />
            <span className="table-die">
              <Icon name="games" size={32} />
            </span>
          </div>}
          <h3>
            {theme && lobby ? t(...theme.heading) : retiredLobby ? t("Пробный стол отключён", "Practice Table is closed") : lobby
              ? t("Собираемся на игру", "Gathering for a game")
              : room.state === "starting"
                ? t("Подготавливаем партию", "Preparing your game")
                : room.state === "playing"
                  ? t("Игра уже началась", "The game has started")
                  : t("Этот стол завершён", "This table is finished")}
          </h3>
          <p>
            {quickHost && lobby ? t("Старт подтвердит и вашу готовность.", "Starting also confirms your seat.") : retiredLobby ? t("Выберите другую игру в каталоге.", "Choose another game from the catalogue.") : lobby
              ? t(
                  "Нажмите «Я готов», когда можно начинать.",
                  "Press “I’m ready” when you are ready to start.",
                )
              : room.state === "starting"
                ? room.gameId === 'forpost' && room.startWaiting
                  ? <ForpostStartWaiting waiting={room.startWaiting} />
                  : t("Скоро начнём…", "Starting soon…")
                : room.state === "playing"
                  ? t("Партия идёт.", "The game is in progress.")
                  : room.gameId === "district" && room.state === "finished"
                    ? t("Реванш можно подтвердить в итогах партии.", "Confirm a rematch in the results.")
                    : t(
                      "Чтобы сыграть ещё раз, создайте новую комнату.",
                      "Create a new room to play again.",
                    )}
          </p>
          {openLobby && self && !quickHost && (
            <button
              className={`button wide ${self.ready ? "secondary" : "teal"}`}
              disabled={busy}
              onClick={() =>
                void mutate(`/rooms/${room.roomId}/ready`, {
                  ready: !self.ready,
                  expectedRevision: room.revision,
                })
              }
            >
              <Icon name="check" size={19} />
              {self.ready
                ? t("Пока не готов", "Not ready yet")
                : t("Я готов", "I’m ready")}
            </button>
          )}
          {host && openLobby && (
            <>
              <button
                className="button primary wide"
                disabled={busy || !canStart}
                onClick={() =>
                  void mutate(`/rooms/${room.roomId}/start`, {
                    ...(quickHost ? { confirmHost: true } : {}),
                    expectedRevision: room.revision,
                  })
                }
              >
                {theme ? t(...theme.start) : t("Начать игру", "Start game")}
              </button>
              {!canStart && (
                <small className="start-hint">
                  {room.reservedSeats > 0
                    ? t(
                        "Дождитесь входа приглашённых друзей.",
                        "Wait for invited friends to join.",
                      )
                    : room.members.length < (room.gameId === 'forpost' ? room.capacity : game?.minPlayers || 2)
                      ? t(
                          "Нужно больше участников. Пригласите друга или добавьте бота.",
                          "More players are needed. Invite a friend or add a bot.",
                        )
                      : !teamsEqual ? t('Нужны равные команды A и B. Измените команды до готовности.', 'Teams A and B must be equal. Change teams before readying.') : t(
                          "Ждём готовности всех участников.",
                          "Waiting for everyone to be ready.",
                        )}
                </small>
              )}
            </>
          )}
          {lobby && (
            <button
              className="text-button danger-text leave-button"
              disabled={busy}
              onClick={() =>
                (!host || confirmEnd(lang,room.title)) && void perform(async () => {
                  await request(
                    `/rooms/${room.roomId}/${host ? "cancel" : "leave"}`,
                    {},
                  );
                  go("rooms");
                  await refresh();
                })
              }
            >
              {host
                ? t("Закрыть для всех", "Close for everyone")
                : t("Уйти и освободить место", "Leave and give up seat")}
            </button>
          )}
          {room.gameId === 'forpost' && room.state === 'finished' && createNext && (
            <button className="button primary wide" disabled={busy} onClick={createNext}>{t("Создать комнату", "Create room")}</button>
          )}
          {room.gameId === 'forpost' && room.matchId && ['playing', 'finished'].includes(room.state) && <a className="button primary wide" href={`${forpostLaunchUrl}?room=${encodeURIComponent(room.roomId)}`}>{t('Открыть Форпост', 'Open Forpost')}</a>}
        </aside>
      </div>
      {["playing", "finished"].includes(room.state) && room.matchId && (
        room.gameId === "forpost" ? null : room.gameId === "district" ? <Suspense fallback={<span className="spinner" />}><DistrictPanel resultActions={resultActions(lang)} key={room.matchId} room={room} busy={busy} perform={perform} refresh={refresh} /></Suspense> : <MatchPanel room={room} busy={busy} perform={perform} refresh={refresh} />
      )}{" "}
      {host && lobby && roomInvites.length > 0 && (
        <section className="list-section room-invite-list">
          <h3>{t("Приглашения в эту комнату", "Invitations to this room")}</h3>
          {roomInvites.map((invite) => (
            <PlayerRow key={invite.invitationId} player={invite.invitee}>
              <InvitationBadge invite={invite} />
              <button
                className="button small secondary"
                disabled={busy}
                onClick={() =>
                  void mutate(`/invitations/${invite.invitationId}/revoke`)
                }
              >
                {t("Отозвать", "Revoke")}
              </button>
            </PlayerRow>
          ))}
        </section>
      )}
      {settingsOpen && game && (
        <RoomSettings
          room={room}
          game={game}
          busy={busy}
          close={() => setSettingsOpen(false)}
          save={(body) =>
            perform(async () => {
              await request(`/rooms/${room.roomId}/settings`, body);
              setSettingsOpen(false);
              await refresh();
            })
          }
        />
      )}{" "}
      {inviteOpen && (
        <Modal
          title={t("Пригласить друзей", "Invite friends")}
          onClose={() => setInviteOpen(false)}
        >
          <p className="muted">
            {t("Выберите, кого позвать.", "Choose who to invite.")}
          </p>
          {friends.filter(
            (friend) =>
              !room.members.some(
                (member) => member.playerId === friend.playerId,
              ),
          ).length ? (
            friends
              .filter(
                (friend) =>
                  !room.members.some(
                    (member) => member.playerId === friend.playerId,
                  ),
              )
              .map((friend) => {
                const existing = roomInvites.find(
                  (invite) => invite.invitee.playerId === friend.playerId,
                );
                return (
                  <PlayerRow key={friend.playerId} player={friend}>
                    {existing ? (
                      <InvitationBadge invite={existing} />
                    ) : (
                      <button
                        className="button primary small"
                        disabled={busy}
                        onClick={() =>
                          void mutate(
                            `/rooms/${room.roomId}/invitations`,
                            { playerId: friend.playerId },
                            t("Приглашение отправлено.", "Invitation sent."),
                          )
                        }
                      >
                        {t("Пригласить", "Invite")}
                      </button>
                    )}
                  </PlayerRow>
                );
              })
          ) : (
            <Empty
              title={t("Пока некого пригласить", "No one to invite yet")}
              action={
                <button
                  className="button secondary"
                  onClick={() => {
                    setInviteOpen(false);
                    go("friends");
                  }}
                >
                  {t("Открыть друзей", "Open friends")}
                </button>
              }
            >
              {t(
                "Добавьте друзей или подождите, пока они примут заявку.",
                "Add friends or wait for them to accept your request.",
              )}
            </Empty>
          )}
        </Modal>
      )}
    </section>
  );
}

function difficultyLabel(value: BotDifficulty, lang: Language, gameId?: string) {
  if (gameId === "district") return { easy: ["Новичок", "Beginner"], normal: ["Обычный", "Normal"], hard: ["Опытный", "Experienced"] }[value][lang === "ru" ? 0 : 1];
  return {
    easy: ["Лёгкий", "Easy"],
    normal: ["Обычный", "Normal"],
    hard: ["Сложный", "Hard"],
  }[value][lang === "ru" ? 0 : 1];
}
function RoomSettings({
  room,
  game,
  busy,
  close,
  save,
}: {
  room: Room;
  game: Game;
  busy: boolean;
  close: () => void;
  save: (body: unknown) => Promise<boolean>;
}) {
  const { t, lang } = useLanguage();
  const [strategyMode, setStrategyMode] = useState(String(room.settings.mode ?? "rivals"));
  const [title, setTitle] = useState(room.title);
  const [capacity, setCapacity] = useState(room.capacity);
  const [changeValley, setChangeValley] = useState(room.settings.changeValley === true);
  const [forpostMap, setForpostMap] = useState(String(room.settings.mapId ?? 'FP01'));
  const [hotelSettings, setHotelSettings] = useState<HotelSettings | undefined>(room.gameId === "grand-hotel" ? room.settings as unknown as HotelSettings : undefined);
  const territorial = room.rulesVersion === TERRITORY_RULES;
  const [territorialMap, setTerritorialMap] = useState(territoryMaps.find(item => item.id === room.settings.mapId && (room.settings.mapVersion === undefined || item.version === room.settings.mapVersion)) ?? territoryMaps[0]);
  const [preset, setPreset] = useState(districtPreset(room.settings.newsPreset));
  const [newsEffects, setNewsEffects] = useState(districtNewsEffects(room.settings.newsEffects));
  const [roomRules, setRoomRules] = useState(() => districtRoomRules(room.settings));
  const [districtMap, setDistrictMap] = useState(DISTRICT_MAP_CATALOG.find(map => map.id === room.settings.mapId && (room.settings.mapVersion === undefined || map.version === room.settings.mapVersion)) ?? (room.rulesVersion === DISTRICT_RULES_VERSION ? DISTRICT_MAPS[0] : DISTRICT_ISLAND_MAPS[0]));
  return (
    <Modal title={t("Настройки комнаты", "Room settings")} onClose={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save({ title, capacity, expectedRevision: room.revision,
            ...(isStrategy(room.gameId) ? {settings: {mode: strategyMode}} : {}),
            ...(room.gameId === "walking-crowns" ? { settings: {changeValley} } : {}),
            ...(room.gameId === "grand-hotel" ? {settings:{...hotelSettings}} : {}), ...(room.gameId === "district" ? {
            settings: territorial ? { mapId: territorialMap.id, mapVersion: territorialMap.version, newsPreset: preset, newsEffects, ...roomRules } :
              { mapId: districtMap.id, mapVersion: districtMap.version },
          } : room.gameId === 'forpost' ? { settings: { mapId: forpostMap, teamSize: capacity / 2, mapVersion: 'forpost-maps-0.1' } } : {}) });
        }}
      >
        <label>
          {t("Название", "Name")}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={60}
            required
          />
        </label>
        <label>
          {t("Мест за столом", "Seats at the table")}
          <select
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
          >
            {Array.from(
              { length: game.maxPlayers - game.minPlayers + 1 },
              (_, i) => game.minPlayers + i,
            ).filter(value => room.gameId !== 'forpost' || value % 2 === 0).map((value) => (
              <option
                value={value}
                key={value}
                disabled={value < room.members.length + room.reservedSeats}
              >
                {room.gameId === 'forpost' ? `${value / 2} × ${value / 2}` : value}
              </option>
            ))}
          </select>
        </label>
        {isStrategy(room.gameId) && <StrategyMode value={strategyMode} change={setStrategyMode} lang={lang}/>}
        {room.gameId === "walking-crowns" && <label><input type="checkbox" checked={changeValley}
          onChange={event=>setChangeValley(event.target.checked)}/>{t("Менять долину при реванше", "Change valley on rematch")}</label>}
        {room.gameId === "grand-hotel" && <Suspense fallback={<span className="spinner" />}><HotelSettingsFields value={hotelSettings} onChange={setHotelSettings} locale={lang}/></Suspense>}
        {room.gameId === "district" && (territorial
          ? <><TerritorialMapPicker map={territorialMap} setMap={setTerritorialMap} />
            <TerritorialRoomRules rules={roomRules} setRules={setRoomRules} rollerOnly={room.settings.discardScope === "roller"} />
            <TerritorialNewsSettings preset={preset} setPreset={setPreset} effects={newsEffects} setEffects={setNewsEffects} /></>
          : <DistrictMapSelect value={districtMap.id} version={districtMap.version} onChange={setDistrictMap} />)}
        {room.gameId === 'forpost' && <ForpostMapSelect value={forpostMap} onChange={setForpostMap} />}
        <p className="form-note">
          {isParty(room.gameId) ? t("Участникам нужно снова подтвердить готовность.", "Players will need to confirm again.") : t(
            "После сохранения снова нажмите «Я готов».",
            "Press “I’m ready” again after saving.",
          )}
        </p>
        <button className="button primary wide" disabled={busy}>
          {t("Сохранить", "Save")}
        </button>
      </form>
    </Modal>
  );
}

function joinedInvitation(invite: Invitation): boolean {
  return invite.status === "accepted" && invite.reservationExpiresAt === null;
}

function InvitationBadge({ invite }: { invite: Invitation }) {
  const { t } = useLanguage();
  return (
    <span
      className={`tag ${invite.displayStatus === "accepted" ? "success" : ""}`}
    >
      {
        {
          pending: t("Ждём ответа", "Awaiting response"),
          accepted: joinedInvitation(invite)
            ? t("Уже в комнате", "Joined room")
            : t("Место забронировано", "Seat reserved"),
          declined: t("Отклонено", "Declined"),
          revoked: t("Отозвано", "Revoked"),
          expired: t("Истекло", "Expired"),
          full: t("Нет свободных мест", "Room full"),
        }[invite.displayStatus]
      }
    </span>
  );
}

function Invitations({
  user,
  invitations,
  focusedId,
  busy,
  mutate,
  perform,
  refresh,
}: {
  user: User;
  invitations: Invitation[];
  focusedId?: string;
  busy: boolean;
  mutate: Mutation;
  perform: Perform;
  refresh: () => Promise<void>;
}) {
  const { t, lang } = useLanguage();
  const incoming = invitations
    .filter((item) => item.invitee.playerId === user.playerId)
    .sort(
      (a, b) =>
        Number(b.invitationId === focusedId) -
          Number(a.invitationId === focusedId) || b.expiresAt - a.expiresAt,
    );
  const outgoing = invitations.filter(
    (item) => item.inviter.playerId === user.playerId,
  );
  const [tab, setTab] = useState<"incoming" | "outgoing">("incoming");
  const visible = tab === "incoming" ? incoming : outgoing;
  return (
    <section>
      <div
        className="segmented-tabs"
        aria-label={t("Приглашения", "Invitations")}
      >
        <button
          aria-pressed={tab === "incoming"}
          onClick={() => setTab("incoming")}
        >
          {t("Входящие", "Received")} <span>{incoming.length}</span>
        </button>
        <button
          aria-pressed={tab === "outgoing"}
          onClick={() => setTab("outgoing")}
        >
          {t("Отправленные", "Sent")} <span>{outgoing.length}</span>
        </button>
      </div>
      {visible.length ? (
        <div className="invitation-list">
          {visible.map((invite) => (
            <article
              className={`invitation-card ${focusedId === invite.invitationId ? "focused" : ""}`}
              key={invite.invitationId}
            >
              <div className="invitation-header">
                <Avatar
                  player={tab === "incoming" ? invite.inviter : invite.invitee}
                />
                <div>
                  <h3>{invite.roomTitle}</h3>
                  <p>
                    {tab === "incoming"
                      ? `${invite.inviter.displayName} ${t("приглашает вас", "invited you")}`
                      : `${t("Для", "For")} ${invite.invitee.displayName}`}
                  </p>
                </div>
                <InvitationBadge invite={invite} />
              </div>
              <div className="invitation-bottom">
                <small>
                  {joinedInvitation(invite)
                    ? t("Приглашение принято", "Invitation accepted")
                    : invite.status === "accepted" &&
                        invite.reservationExpiresAt
                      ? `${t("Место ждёт до", "Seat reserved until")} ${new Date(invite.reservationExpiresAt).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`
                      : `${t("Действует до", "Expires at")} ${new Date(invite.expiresAt).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`}
                </small>
                <div className="button-group">
                  {tab === "incoming" && invite.status === "pending" && (
                    <>
                      <button
                        className="button small secondary"
                        disabled={busy}
                        onClick={() =>
                          void mutate(
                            `/invitations/${invite.invitationId}/decline`,
                          )
                        }
                      >
                        {t("Отклонить", "Decline")}
                      </button>
                      <button
                        className="button small primary"
                        disabled={busy || invite.displayStatus === "full"}
                        onClick={() =>
                          void mutate(
                            `/invitations/${invite.invitationId}/accept`,
                            {},
                            t(
                              "Приглашение принято. Войдите в комнату.",
                              "Invitation accepted. Join the room.",
                            ),
                          )
                        }
                      >
                        {t("Принять", "Accept")}
                      </button>
                    </>
                  )}
                  {tab === "incoming" && invite.status === "accepted" && (
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() =>
                        void perform(async () => {
                          await request(`/rooms/${invite.roomId}/join`, {});
                          await refresh();
                          go("rooms", invite.roomId);
                        })
                      }
                    >
                      {joinedInvitation(invite)
                        ? t("Открыть комнату", "Open room")
                        : t("Войти в комнату", "Join room")}
                      <Icon name="arrow" size={18} />
                    </button>
                  )}
                  {tab === "outgoing" &&
                    ["pending", "accepted"].includes(invite.status) &&
                    !joinedInvitation(invite) && (
                      <button
                        className="button small secondary"
                        disabled={busy}
                        onClick={() =>
                          void mutate(
                            `/invitations/${invite.invitationId}/revoke`,
                          )
                        }
                      >
                        {t("Отозвать", "Revoke")}
                      </button>
                    )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          icon="mail"
          title={t("Здесь будут приглашения", "Invitations will appear here")}
        >
          {t(
            "Создайте комнату и позовите друзей или дождитесь их приглашения.",
            "Create a room and invite friends, or wait for their invitation.",
          )}
        </Empty>
      )}
    </section>
  );
}

function Profile({
  user,
  telegram,
  onTelegramChange,
  busy,
  mutate,
  perform,
  refresh,
}: {
  user: User;
  telegram: TelegramStatus | null;
  onTelegramChange: (status: TelegramStatus) => void;
  busy: boolean;
  mutate: Mutation;
  perform: Perform;
  refresh: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(user.displayName);
  const [avatar, setAvatar] = useState<AvatarChoice | "">(user.avatar ?? "");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [password, setPassword] = useState("");
  return (
    <div className="profile-grid">
      <section className="profile-card">
        <div className="profile-identity">
          <Avatar player={{ ...user, displayName: name || user.displayName, avatar: avatar || undefined }} large photoPreview={photo ?? undefined} />
          <div>
            <h2>{user.displayName}</h2>
            <p>@{user.handle}</p>
          </div>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void mutate(
              "/profile",
              { displayName: name, avatar: avatar || null, ...(avatar === "photo" && photo ? { avatarPhoto: photo } : {}) },
              t("Профиль сохранён.", "Profile saved."),
            ).then(saved => { if (saved) setPhoto(null); });
          }}
        >
          <label>
            {t("Как вас называть", "Display name")}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
            />
          </label>
          <AvatarPicker user={user} avatar={avatar} photo={photo} choose={setAvatar}
            choosePhoto={value => { setPhoto(value); setAvatar("photo"); }} onProcessing={setPhotoProcessing}/>
          {user.telegramVerified ? (
            <div className="profile-email">
              <span>Telegram</span>
              <span className="tag success">{t("Подтверждён", "Verified")}</span>
            </div>
          ) : <div className="profile-email">
            <span>{t("Почта", "Email")}</span>
            <strong>{user.email}</strong>
            <span className={`tag ${user.emailVerified ? "success" : ""}`}>
              {user.emailVerified
                ? t("Подтверждена", "Confirmed")
                : t("Ждёт подтверждения", "Awaiting confirmation")}
            </span>
          </div>}
          <button
            className="button primary"
            disabled={busy || photoProcessing || !name.trim() || (!photo && name.trim() === user.displayName && avatar === (user.avatar ?? ""))}
          >
            {t("Сохранить профиль", "Save profile")}
          </button>
        </form>
      </section>
      {!user.telegramVerified && <TelegramPanel
        status={telegram}
        verified={user.emailVerified}
        busy={busy}
        perform={perform}
        onStatusChange={onTelegramChange}
      />}
      <section className="profile-card security-card">
        <h2>{t("Доступ к аккаунту", "Account access")}</h2>
        {user.telegramVerified ? <p>{t("Для входа на другом устройстве запросите новый код в Telegram.", "Request a new Telegram code to sign in on another device.")}</p> : <>
        <p>
          {t(
            "Можно сменить пароль через письмо или завершить вход на всех устройствах.",
            "Reset your password by email or sign out on every device.",
          )}
        </p>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            void mutate(
              "/auth/forgot-password",
              { email: user.email },
              t(
                "Инструкция отправлена на вашу почту.",
                "Recovery instructions sent to your email.",
              ),
            )
          }
        >
          {t("Сменить пароль", "Change password")}
        </button>
        <form
          className="revoke-form"
          onSubmit={(event) => {
            event.preventDefault();
            void perform(
              async () => {
                await request("/auth/revoke-sessions", { password });
                setPassword("");
                await refresh();
              },
              t("Вы вышли на всех устройствах.", "Signed out on every device."),
            );
          }}
        >
          <label>
            {t("Текущий пароль", "Current password")}
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              maxLength={512}
            />
          </label>
          <button className="button secondary danger-text" disabled={busy}>
            {t("Выйти на всех устройствах", "Sign out everywhere")}
          </button>
        </form></>}
        <button
          className="text-button profile-signout"
          disabled={busy}
          onClick={() =>
            void perform(async () => {
              await request("/auth/logout", {});
              await refresh();
            })
          }
        >
          <Icon name="logout" size={17} />
          {t("Выйти из аккаунта", "Sign out")}
        </button>
      </section>
    </div>
  );
}

function MatchPanel({
  room,
  busy,
  perform,
  refresh,
}: {
  room: Room;
  busy: boolean;
  perform: Perform;
  refresh: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [view, setView] = useState<LabView | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [loadError, setLoadError] = useState(false);
  const pending = useRef<{
    value: number;
    revision: number;
    actionId: string;
  } | null>(null);
  useEffect(() => {
    let active = true;
    let finished = false;
    const load = () => {
      if (finished || document.visibilityState !== "visible") return;
      void request<{ view: LabView }>(`/rooms/${room.roomId}/match`)
        .then((data) => {
          if (active) {
            setView((current) =>
              !current || data.view.revision >= current.revision
                ? data.view
                : current,
            );
            setLoadError(false);
            if (data.view.phase === "finished") {
              finished = true;
              clearInterval(timer);
              clearInterval(clockTimer);
            }
          }
        })
        .catch(() => {
          if (active) setLoadError(true);
        });
    };
    load();
    const timer = setInterval(load, 3000);
    const clockTimer = setInterval(() => {
      if (document.visibilityState === "visible") setClock(Date.now());
    }, 1000);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(clockTimer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [room.roomId]);
  const choose = (value: number) =>
    void perform(async () => {
      if (!view || !view.legalChoices.includes(value as 1 | 2 | 3)) return;
      if (
        pending.current?.value !== value ||
        pending.current?.revision !== view.revision
      )
        pending.current = {
          value,
          revision: view.revision,
          actionId: crypto.randomUUID(),
        };
      const data = await request<{ view: LabView }>(
        `/rooms/${room.roomId}/actions`,
        {
          actionId: pending.current.actionId,
          expectedRevision: pending.current.revision,
          payload: { type: "choose", value },
        },
      );
      setView((current) =>
        !current || data.view.revision >= current.revision
          ? data.view
          : current,
      );
      pending.current = null;
      await refresh();
    });
  const winners = view?.players
    .filter((player) =>
      view.outcome?.winnerParticipantIds.includes(player.participantId),
    )
    .map((player) => player.displayName)
    .join(", ");
  return (
    <section className="match-panel">
      <div className="section-title">
        <h3>{t("Пробный стол", "Practice table")}</h3>
        {view && (
          <span className="tag success">
            {view.phase === "finished"
              ? t("Партия завершена", "Game finished")
              : `${t("Раунд", "Round")} ${view.round}/${view.totalRounds}`}
          </span>
        )}
      </div>
      <p>
        {t(
          "Выберите число от 1 до 3. Самое большое число, которое выбрал только один участник, приносит ему очко. Выбор раскрывается, когда ответят все.",
          "Choose a number from 1 to 3. The highest number picked by exactly one player earns a point. Choices are revealed when everyone answers.",
        )}
      </p>
      {loadError && (
        <div className="inline-error" role="status">
          {t("Нет связи. Пробуем снова…", "No connection. Trying again…")}
        </div>
      )}
      {!view ? (
        <span className="spinner" />
      ) : (
        <>
          <div className="lab-layout">
            <div className="lab-choice-panel">
              {view.phase === "finished" ? (
                <div className="lab-result">
                  <span className="result-star" aria-hidden="true">
                    ✦
                  </span>
                  <h4>
                    {view.outcome?.winnerParticipantIds.length === 1
                      ? t("Победитель", "Winner")
                      : t("Разделили первое место", "Shared first place")}
                  </h4>
                  <strong>{winners}</strong>
                </div>
              ) : (
                <>
                  <div className="lab-countdown">
                    <span>{t("Ваш выбор", "Your choice")}</span>
                    <time>
                      {Math.max(
                        0,
                        Math.ceil(((view.deadlineAt ?? clock) - clock) / 1000),
                      )}{" "}
                      {t("сек.", "sec")}
                    </time>
                  </div>
                  <div className="number-choices">
                    {([1, 2, 3] as const).map((value) => (
                      <button
                        key={value}
                        className={`number-choice ${view.you.choice === value ? "chosen" : ""}`}
                        disabled={busy || !view.legalChoices.includes(value)}
                        aria-pressed={view.you.choice === value}
                        onClick={() => choose(value)}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                  <p className="choice-caption">
                    {view.you.choice
                      ? t("Ждём остальных.", "Waiting for the others.")
                      : t(
                          "Выберите число. Остальные пока его не видят.",
                          "Pick a number. The others cannot see it yet.",
                        )}
                  </p>
                </>
              )}
            </div>
            <div className="lab-scoreboard">
              {view.players.map((player) => (
                <div className="lab-player" key={player.participantId}>
                  <span
                    className={`lab-player-dot ${player.isBot ? "bot" : ""}`}
                  >
                    {player.isBot ? (
                      <Icon name="robot" size={17} />
                    ) : (
                      <Icon name="friends" size={17} />
                    )}
                  </span>
                  <span>
                    <strong>{player.displayName}</strong>
                    <small>
                      {player.isBot
                        ? t("Бот", "Bot")
                        : player.participantId === view.you.participantId
                          ? t("Вы", "You")
                          : t("Игрок", "Player")}
                    </small>
                  </span>
                  <span className="lab-submitted">
                    {view.phase === "choosing" &&
                      (player.submitted ? (
                        <Icon name="check" size={17} />
                      ) : (
                        "…"
                      ))}
                  </span>
                  <b className="lab-score">{player.score}</b>
                </div>
              ))}
            </div>
          </div>
          {view.history.length > 0 && (
            <div className="round-history">
              <h4>{t("Результаты раундов", "Round results")}</h4>
              {view.history.map((round) => (
                <div className="round-result" key={round.round}>
                  <strong>
                    {t("Раунд", "Round")} {round.round}
                  </strong>
                  <div>
                    {view.players.map((player) => (
                      <span
                        className={`revealed-choice ${round.winnerParticipantId === player.participantId ? "winner" : ""}`}
                        key={player.participantId}
                      >
                        {player.displayName}
                        <b>{round.choices[player.participantId]}</b>
                        {round.timedOut.includes(player.participantId) && (
                          <small>{t("время вышло", "Time ran out")}</small>
                        )}
                      </span>
                    ))}
                  </div>
                  <small>
                    {round.winnerParticipantId
                      ? `${t("Очко:", "Point:")} ${view.players.find((player) => player.participantId === round.winnerParticipantId)?.displayName}`
                      : t("В этом раунде без очков", "No points this round")}
                  </small>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
