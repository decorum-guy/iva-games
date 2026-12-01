import { useEffect, useRef } from "react";
import { launchUrls } from "@iva-games/game-registry";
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
export const chessLaunchUrls: Partial<Record<string, string>> = launchUrls({ development: import.meta.env.DEV, overrides: import.meta.env });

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

function CatalogueHeader({ page, user, loading }: { page: CataloguePage; user: User | null; loading: boolean }) {
  const { t, lang, setLanguage } = useLanguage();
  return <header className="library-header">
    <Brand />
    <nav className="library-nav" aria-label={t("Разделы игр", "Game collections")}>
      {collections.map(({ id, href, title }) => (
        <PortalLink key={id} href={href} aria-current={page === id ? "page" : undefined}>{t(title[0], title[1])}</PortalLink>
      ))}
    </nav>
    <div className="library-account">
      {loading ? <span className="button secondary small library-account-placeholder" aria-hidden="true">{t("Войти", "Sign in")}</span> : user ? <>
        <PortalLink href="/rooms" className="button secondary small">{t("Мои комнаты", "My rooms")}</PortalLink>
        <PortalLink href="/profile" className="library-avatar" aria-label={t("Мой профиль", "My profile")}><Avatar player={user} /></PortalLink>
      </> : <PortalLink href="/login" className="button secondary small">{t("Войти", "Sign in")}</PortalLink>}
      <div className="library-language" role="group" aria-label={t("Язык", "Language")}>
        <button type="button" aria-label="RU" aria-pressed={lang === "ru"} onClick={() => setLanguage?.("ru")}>RU</button>
        <button type="button" aria-label="EN" aria-pressed={lang === "en"} onClick={() => setLanguage?.("en")}>EN</button>
      </div>
    </div>
  </header>;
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

function LibraryGame({ game, user, busy, onPlay, onAbout, featured }: GameActions & { game: Game; featured?: boolean }) {
  const { t, lang } = useLanguage();
  const available = game.status === "available";
  const launch = game.gameId === "shift" && available ? "/shift" : chessLaunchUrls[game.gameId];
  return <article className={`library-game game-${game.gameId}${featured ? " library-feature" : ""}`}>
    <div className="library-game-cover">
      {game.gameId === "test-bench" ? <img src="/test-bench/cover.svg" alt="" loading="lazy" /> : <GameCardArt gameId={game.gameId} lang={lang} />}
    </div>
    <div className="library-game-copy">
      <h2>{gameTitle(game, lang)}</h2>
      <p>{gameDescription(game.gameId, lang)}</p>
      <div className="library-game-meta">
        <span className="library-players">
          <Icon name="friends" size={16} /><span className="library-sr-only">{t("Игроков: ", "Players: ")}</span>
          {game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers}–${game.maxPlayers}`}
        </span>
        {game.supportsBots && <span className="library-players"><Icon name="robot" size={16} />{t("Боты", "Bots")}</span>}
      </div>
    </div>
    <div className="library-game-actions">
      <GameCardStatus gameId={game.gameId} lang={lang} playable={available || !!launch} />
      <GameCardAction gameId={game.gameId} lang={lang}>
        {game.gameId === "test-bench" && available ? <a className="button small primary" href="/games/test-bench">{t("В мастерскую", "Workshop")}</a>
          : launch ? <a className="button small primary" href={launch}>{t("Играть", "Play")}</a>
            : <button className={`button small ${available ? "primary" : "secondary"}`} disabled={busy}
              onClick={() => available ? onPlay(game) : onAbout(game)}>
              {available ? !user ? t("Войти и играть", "Sign in to play") : !(user.emailVerified || user.telegramVerified)
                ? t("Подтвердить почту", "Confirm email") : t("Собрать стол", "Gather a table") : t("Об игре", "About game")}
            </button>}
      </GameCardAction>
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
  const visibleGames = games.filter(game => {
    const chess = game.collectionId === "chess" || (!game.collectionId && !!chessLaunchUrls[game.gameId]);
    return page === "chess" ? chess : !chess;
  });
  const featured = visibleGames.find(game => page === "chess"
    ? game.gameId === "remorse" && !!chessLaunchUrls[game.gameId]
    : game.gameId === "district" && game.status === "available");
  const actions = { user, busy, onPlay, onAbout };
  return <div className="library">
    <div className="library-shell">
      <CatalogueHeader page={page} user={user} loading={loading} />
      <main className="library-main">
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
            : loading ? <div className="library-loading" role="status">
              <span>{t("Загружаем игры…", "Loading games…")}</span>
              <div aria-hidden="true" />
              <div aria-hidden="true" />
            </div>
              : visibleGames.length ? <div className="library-games">
                {featured && <LibraryGame game={featured} {...actions} featured />}
                {visibleGames.filter(game => game !== featured).map(game => (
                  <LibraryGame game={game} key={game.gameId} {...actions} />
                ))}
              </div> : !offline && <Empty icon="games" title={t("Игры скоро появятся", "Games are coming soon")} />}
        </div>
      </main>
      <footer className="library-footer">
        <PortalLink href="/">Iva Games</PortalLink>
        {user && <PortalLink href="/friends">{t("Мои друзья", "My friends")}</PortalLink>}
      </footer>
    </div>
  </div>;
}
