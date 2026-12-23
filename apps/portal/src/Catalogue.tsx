import "@fontsource/allura/latin-400.css";
import { isStrategy } from "./Strategy";
import {isAtelier} from "./atelierIds";
import {isParty} from '@iva-games/party';
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { chessGames, isListedGame, launchUrls, realtimeLaunchUrls } from "@iva-games/game-registry";
import { Avatar, Brand, Empty, Icon, useLanguage } from "./ui";
import { PortalLink } from "./navigation";
import type { Game, User } from "./types";
import { gameDescription, gameTitle } from "./gameCopy";
import { chessHomeUrl } from "./links";
import { GameCardAction, GameCardArt, GameCardStatus } from "./GameCard";
import chessCover from "./assets/library-chess.webp";
import gamesCover from "./assets/library-table.webp";
import "./catalogue.css";

// Guest launch links are independent of availability in platform rooms.
const chessLaunchUrls: Partial<Record<string, string>> = launchUrls({ development: import.meta.env.DEV, overrides: import.meta.env });

const roomLaunchUrls = realtimeLaunchUrls();

type CataloguePage = "home" | "chess" | "games";
type GameActions = {
  user: User | null;
  busy: boolean;
  onPlay: (game: Game) => void;
  onAbout: (game: Game) => void;
};

const collections = [
  { id: "chess", cover: chessCover, href: chessHomeUrl, title: ["Шахматы", "Chess"], detail: ["Классика и новые варианты", "Classics and new variants"] },
  { id: "games", cover: gamesCover, href: "/games", title: ["Другие игры", "Other games"], detail: ["Стратегии и игры для компании", "Strategy and party games"] },
] as const;

function CatalogueAccount({ user, loading, portalOrigin }: { user: User | null; loading: boolean; portalOrigin: string }) {
  const { t } = useLanguage();
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!user) return;
    function closeOutside(event: Event) {
      const menu = details.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !details.current?.open) return;
      details.current.open = false;
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [user]);

  if (loading) return <span className="button secondary small library-account-placeholder" aria-hidden="true">{t("Войти", "Sign in")}</span>;
  if (portalOrigin) return <PortalLink href={portalOrigin + "/profile"} className="button secondary small library-account-link">{t("Аккаунт", "Account")}</PortalLink>;
  if (!user) return <PortalLink href="/login" className="button secondary small library-account-link">{t("Войти", "Sign in")}</PortalLink>;

  const name = user.displayName || user.handle;
  return <details ref={details} className="library-account-menu">
    <summary ref={trigger} aria-label={t("Аккаунт", "Account")}>
      <Avatar player={user} />
      <span className="library-account-name">{name}</span>
      <span className="library-account-chevron" aria-hidden="true" />
    </summary>
    <div className="library-account-panel">
      <strong>{name}</strong>
      <PortalLink href="/profile">{t("Мой профиль", "My profile")}</PortalLink>
      <PortalLink href="/rooms">{t("Мои комнаты", "My rooms")}</PortalLink>
      <PortalLink href="/friends">{t("Друзья", "Friends")}</PortalLink>
    </div>
  </details>;
}

function CatalogueHeader({ page, user, loading, portalOrigin }: { page: CataloguePage; user: User | null; loading: boolean; portalOrigin: string }) {
  const { t, lang, setLanguage } = useLanguage();
  return <header className="library-header">
    <Brand href={portalOrigin + "/"} />
    <nav className="library-nav" aria-label={t("Разделы игр", "Game collections")}>
      {collections.map(({ id, href, title }) => (
        <PortalLink key={id} href={portalOrigin && id === "chess" ? "/" : portalOrigin + href}
          aria-current={page === id ? "page" : undefined}>{t(title[0], title[1])}</PortalLink>
      ))}
    </nav>
    <div className="library-account">
      <CatalogueAccount key={page} user={user} loading={loading} portalOrigin={portalOrigin} />
      <div className="library-language" role="group" aria-label={t("Язык", "Language")}>
        <button type="button" aria-label="RU" aria-pressed={lang === "ru"} onClick={() => setLanguage?.("ru")}>RU</button>
        <button type="button" aria-label="EN" aria-pressed={lang === "en"} onClick={() => setLanguage?.("en")}>EN</button>
      </div>
    </div>
  </header>;
}

export function CatalogueFrame({ page, user, loading = false, portalOrigin = "", children }: {
  page: CataloguePage; user: User | null; loading?: boolean; portalOrigin?: string; children: ReactNode;
}) {
  const { t } = useLanguage();
  return <div className="library">
    <div className="library-shell">
      <CatalogueHeader page={page} user={user} loading={loading} portalOrigin={portalOrigin} />
      <main className="library-main">{children}</main>
      <footer className="library-footer">
        <PortalLink href={portalOrigin + "/"}>Iva Games</PortalLink>
        {user && <PortalLink href="/friends">{t("Мои друзья", "My friends")}</PortalLink>}
      </footer>
    </div>
  </div>;
}

export function ChessCollection({ standalone = false }: { standalone?: boolean }) {
  const { t, lang } = useLanguage();
  return <div className="chess-library">
    {chessGames.map((game, index) => {
      const featured = index === 0;
      const href = standalone ? game.chess.route : chessLaunchUrls[game.gameId];
      return <article className={featured ? "chess-feature" : "chess-edition"} key={game.gameId}>
        <div className="chess-edition-art">
          {featured ? <img src={chessCover} alt="" fetchPriority="high" /> : <GameCardArt gameId={game.gameId} lang={lang} />}
        </div>
        <div className="chess-edition-copy">
          <h2 id={`chess-title-${game.gameId}`}>{game.gameId === 'tricky'
            ? <><span className="tricky-signature">Tricky</span>{' '}Chess</>
            : game.title[lang]}</h2>
          <p>{game.description[lang]}</p>
          <span className="chess-edition-players"><Icon name="friends" size={16} />
            <span className="library-sr-only">{t("Игроков: ", "Players: ")}</span>
            {game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers}–${game.maxPlayers}`}
          </span>
        </div>
        <div className="chess-edition-action">
          <GameCardAction gameId={game.gameId} lang={lang}>
            <a className="button small primary" href={href} aria-describedby={`chess-title-${game.gameId}`}>{t("Играть", "Play")}</a>
          </GameCardAction>
        </div>
      </article>;
    })}
  </div>;
}

function CollectionCovers() {
  const { t } = useLanguage();
  return <div className="library-covers">
    {collections.map(({ id, cover, href, title, detail }) => (
      <PortalLink href={href} key={id} className={`library-cover library-cover-${id}`}>
        <img className="library-cover-image" src={cover} alt="" fetchPriority={id === "chess" ? "high" : "auto"} />
        <div className="library-cover-copy">
          <h2>{t(title[0], title[1])}</h2>
          <p>{t(detail[0], detail[1])}</p>
        </div>
        <span className="library-cover-arrow" aria-hidden="true"><Icon name="arrow" size={23} /></span>
      </PortalLink>
    ))}
  </div>;
}

// An editorial selection only. The full catalogue, invitations, saved games
// and the decision to unlist a title remain independent of this order.
const staffPicks = ["district", "tidebreak", "walking-crowns", "monster-view", "bubble-loot", "valet"];

function shelf(game: Game) {
  if (game.gameId === "harbor") return "planned";
  if (game.maxPlayers === 1) return "story";
  if (isStrategy(game.gameId) || ["gold-vein", "tyaga", "knock-first", "forpost", "catapult-cats", "bubble-loot"].includes(game.gameId)) return "team";
  return "table";
}

const FairwayPractice = lazy(() => import("@iva-games/blind-fairway/client").then(m => ({ default: m.FairwayPractice })));

function FairwayTutorial() {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  return <>
    <button className="library-guest-link" style={{ background: "none", padding: 0 }} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {t("Пробный ход", "Practice")} <Icon name="arrow" size={15} />
    </button>
    {open && <Suspense fallback={<span className="spinner" />}><FairwayPractice lang={lang} close={() => setOpen(false)} /></Suspense>}
  </>;
}

function LibraryGame({ game, user, busy, onPlay, onAbout, featured }: GameActions & { game: Game; featured?: boolean }) {
  const { t, lang } = useLanguage();
  const available = game.status === "available";
  const launch = ((isStrategy(game.gameId) || isParty(game.gameId) || game.gameId === "walking-crowns" || game.gameId === "monster-view" || isAtelier(game.gameId) || game.gameId === "bubble-loot") && available) || game.gameId === "valet" || game.gameId === "hands-off" ? "/games/" + game.gameId
    : game.gameId === "gold-vein" && available ? "/games/gold-vein"
    : game.gameId === "tidebreak" ? "/tidebreak"
    : game.gameId === "last-ferry" ? "/zarevo"
    : game.gameId === "moonwake" ? "/moonwake"
    : game.gameId === "proof" ? "/proof"
    : game.gameId === "a-bell-for-two" ? "/playtests/a-bell-for-two/"
    : game.gameId === "shift" && available ? "/shift" : available ? roomLaunchUrls[game.gameId] : undefined;
  return <article className={`library-game library-${shelf(game)} game-${game.gameId}${featured ? " library-feature" : ""}`}>
    <div className="library-game-cover">
      {game.gameId === "test-bench" ? <img src="/test-bench/cover.svg" alt="" loading="lazy" /> : <GameCardArt gameId={game.gameId} lang={lang} />}
    </div>
    <div className="library-game-copy">
      <h2>{gameTitle(game, lang)}</h2>
      <p>{gameDescription(game.gameId, lang)}</p>
      <div className="library-game-meta">
        <span className="library-players">
          {game.maxPlayers === 1 ? t("Для одного игрока", "Single player") : <>
            <Icon name="friends" size={16} /><span className="library-sr-only">{t("Игроков: ", "Players: ")}</span>
            {(isStrategy(game.gameId) || game.gameId==="tidebreak" || game.gameId==="gold-vein") && available ? "1–6" : game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers}–${game.maxPlayers}`}
          </>}
        </span>
        {game.supportsBots && <span className="library-players"><Icon name="robot" size={16} />{t("Боты", "Bots")}</span>}
      </div>
    </div>
    <div className="library-game-actions">
      <GameCardStatus gameId={game.gameId} lang={lang} playable={available || !!launch} />
      <GameCardAction gameId={game.gameId} lang={lang}>
        {game.gameId === "knock-first" && available ? <PortalLink className="button small primary" href="/games/knock-first">{t("Спуститься", "Descend")}</PortalLink>
          : game.gameId === "test-bench" && available ? <a className="button small primary" href="/games/test-bench">{t("В мастерскую", "Workshop")}</a>
          : launch ? <a className="button small primary" href={launch}>{t("Играть", "Play")}</a>
            : <button className={`button small ${available ? "primary" : "secondary"}`} disabled={busy}
              onClick={() => available ? onPlay(game) : onAbout(game)}>
              {available ? !user ? t("Войти и играть", "Sign in to play") : !(user.emailVerified || user.telegramVerified)
                ? t("Подтвердить почту", "Confirm email") : t("Собрать стол", "Gather a table") : t("Об игре", "About game")}
            </button>}
      </GameCardAction>
      {((isStrategy(game.gameId) || isParty(game.gameId) || game.gameId === "walking-crowns" || game.gameId === "monster-view" || isAtelier(game.gameId) || game.gameId === "bubble-loot") || game.gameId==="valet" || game.gameId==="gold-vein" || game.gameId==="tidebreak") && available && <button className="library-guest-link" style={{background:'none',padding:0}} disabled={busy} onClick={()=>onPlay(game)}>{t("Собрать друзей","Invite friends")} <Icon name="arrow" size={15}/></button>}
      {game.gameId === "blind-fairway" && available && <FairwayTutorial />}
      {game.gameId === "district" && available && <a className="library-guest-link" href="/district-training">
        {t("Обучение", "Tutorial")} <Icon name="arrow" size={15} />
      </a>}
      {game.gameId === "grand-hotel" && <a className="library-guest-link" href="/grand-hotel">{t("Попробовать без регистрации", "Try without signing in")} <Icon name="arrow" size={15} /></a>}
    </div>
  </article>;
}

export function Catalogue({ page, games, user, busy, loading, offline, retry, onPlay, onAbout }: GameActions & {
  page: CataloguePage;
  games: Game[];
  loading: boolean;
  offline: boolean;
  retry: () => void;
}) {
  const { t } = useLanguage();
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPage = useRef(page);
  useEffect(() => {
    if (previousPage.current === page) return;
    previousPage.current = page;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [page]);
  const [selected, select] = useState("picks");
  const collection = games.filter(game => isListedGame(game.gameId) && game.collectionId !== "chess");
  const picks = staffPicks.flatMap(id => collection.filter(game => game.gameId === id && game.status === "available"));
  const filters = [
    ["all", t("Все", "All")],
    ["table", t("Для компании", "Game night")],
    ["team", t("С командой", "Team play")],
    ["story", t("Истории для одного", "Solo stories")],
    ["planned", t("В разработке", "In development")],
  ].map(([id, title]) => ({ id, title, count: collection.filter(game => id === "all" || shelf(game) === id).length }))
    .filter(filter => filter.count);
  if (collection.length > staffPicks.length && picks.length > 0) {
    filters.unshift({ id: "picks", title: t("Выбор Iva", "Iva picks"), count: picks.length });
  }
  const current = filters.find(filter => filter.id === selected)?.id ?? "all";
  const visibleGames = current === "picks" ? picks : collection.filter(game => current === "all" || shelf(game) === current);
  const featured = visibleGames.find(game => game.gameId === "district" && game.status === "available");
  const actions = { user, busy, onPlay, onAbout };
  return <CatalogueFrame page={page} user={user} loading={loading}>
    {offline && <div className="library-connection">
      <span role="status">{t("Нет связи. Попробуйте ещё раз.", "No connection. Please try again.")}</span>
      <button type="button" className="button secondary small" disabled={busy} onClick={retry}>
        {busy ? t("Загружаем…", "Loading…") : t("Обновить", "Refresh")}
      </button>
    </div>}
    <div className="library-page" key={page}>
      <div className="library-heading">
        <h1 ref={heading} tabIndex={-1}>{page === "home" ? t("Во что сыграем?", "What shall we play?")
          : page === "chess" ? t("Шахматы", "Chess") : t("Другие игры", "Other games")}</h1>
        {page === "home" && <p>{t("Выберите игру. Соберите друзей.", "Pick a game. Bring your friends.")}</p>}
      </div>
      {page === "home" ? <CollectionCovers />
        : page === "chess" ? <ChessCollection />
        : loading ? <div className="library-loading" role="status">
          <span>{t("Загружаем игры…", "Loading games…")}</span>
          <div aria-hidden="true" />
          <div aria-hidden="true" />
        </div>
          : visibleGames.length ? <div className="library-games">
            {filters.length > 2 && <div className="library-shelves" role="group" aria-label={t("Подборки игр", "Game collections")}>
              {filters.map(filter => <button key={filter.id} type="button" data-shelf={filter.id} aria-pressed={current === filter.id}
                onClick={() => select(filter.id)}>
                {filter.title} <span aria-hidden="true">{filter.count}</span>
              </button>)}
            </div>}
            {featured && <LibraryGame game={featured} {...actions} featured />}
            {visibleGames.filter(game => game !== featured).map(game => (
              <LibraryGame game={game} key={game.gameId} {...actions} />
            ))}
          </div> : !offline && <Empty icon="games" title={t("Игры скоро появятся", "Games are coming soon")} />}
    </div>
  </CatalogueFrame>;
}
