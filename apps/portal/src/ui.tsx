import revelCover from "@iva-games/revel/cover.webp";
import helionCover from "@iva-games/helion/cover.webp";
import zarevoCover from "@iva-games/last-ferry/cover.svg";
import {isParty} from '@iva-games/party';
import bellCover from "@iva-games/a-bell-for-two/art/catalogue.webp";
import valetCover from "@iva-games/valet/cover.webp";
import crownsCover from "@iva-games/walking-crowns/cover.webp";
import monsterCover from "@iva-games/monster-view/cover.webp";
import handsOffCover from "@iva-games/hands-off/cover.webp";
import veinCover from "@iva-games/gold-vein/cover.webp";
import tidebreakCover from "@iva-games/tidebreak/cover.webp";
import proofCover from "@iva-games/proof/cover.webp";
import districtHarbor from "./assets/district-harbor.svg";
import {atelierIds,isAtelier} from './atelierIds';
import {portraits} from '@iva-games/atelier/portraits';
import bubbleCover from "@iva-games/bubble-loot/cover.webp";
import fairwayChart from "@iva-games/blind-fairway/chart.webp";
import grandHotelArt from "./assets/grand-hotel.svg";
import { registration, launchUrls } from '@iva-games/game-registry';
import { AVATARS } from "./types";
import { AvatarArt, CHARACTER_AVATARS } from "./AvatarArt";
import { createContext, useContext, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { Language, PublicPlayer } from "./types";
import { PortalLink } from "./navigation";
import { ChessVariantArt } from './ChessVariantArt';
import overdriveWorkshop from '@chess-2/overdrive/art/catalogue.webp';

export const LanguageContext = createContext<{
  lang: Language;
  t: (ru: string, en: string) => string;
  setLanguage?: (language: Language) => void;
}>({ lang: "ru", t: (ru) => ru });
export const useLanguage = () => useContext(LanguageContext);

export function Icon({
  name,
  size = 22,
}: {
  name:
    | "games"
    | "friends"
    | "rooms"
    | "mail"
    | "arrow"
    | "plus"
    | "close"
    | "check"
    | "logout"
    | "settings"
    | "copy"
    | "robot"
    | "lock";
  size?: number;
}) {
  const paths = {
    games: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="8" cy="8" r="1" />
        <circle cx="16" cy="8" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="8" cy="16" r="1" />
        <circle cx="16" cy="16" r="1" />
      </>
    ),
    friends: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6M21 21v-3a6 6 0 0 0-3-5" />
      </>
    ),
    rooms: (
      <>
        <path d="m3 10 9-7 9 7v11H3ZM9 21v-8h6v8" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="3" />
        <path d="m4 7 8 6 8-6" />
      </>
    ),
    arrow: (
      <>
        <path d="M4 12h15m-5-6 6 6-6 6" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    check: <path d="m5 12 4 4 10-10" />,
    logout: (
      <>
        <path d="M10 3H4v18h6M10 12h10m-5-5 5 5-5 5" />
      </>
    ),
    settings: (
      <>
        <path d="m12 3 2 3 4-1 1 4 3 3-3 2 1 4-4 1-4 3-2-3-4 1-1-4-3-4 3-2-1-4 4-1Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="13" height="13" rx="2" />
        <path d="M16 5V3H3v13h2" />
      </>
    ),
    robot: (
      <>
        <rect x="4" y="7" width="16" height="13" rx="4" />
        <path d="M12 3v4M2 11v5m20-5v5M9 16h6" />
        <circle cx="9" cy="11" r=".8" />
        <circle cx="15" cy="11" r=".8" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="3" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function Brand({ compact = false, href = '/' }: { compact?: boolean; href?: string }) {
  return (
    <PortalLink href={href} className="brand" aria-label="Iva Games">
      <span className="brand-die">
        <Icon name="games" size={34} />
      </span>
      {!compact && (
        <span>
          Iva{" "}<span className="brand-small">games</span>
        </span>
      )}
    </PortalLink>
  );
}

export function Avatar({
  player,
  bot = false,
  large = false,
  photoPreview,
}: {
  player: Pick<PublicPlayer, "displayName" | "handle" | "avatar" | "avatarVersion"> & { playerId?: string | null };
  bot?: boolean;
  large?: boolean;
  photoPreview?: string;
}) {
  const color =
    [...player.handle].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5;
  return (
    <span
      className={`avatar color-${color}${large ? " large" : ""}`}
      aria-hidden="true"
    >
      {bot ? (
        <Icon name="robot" />
      ) : player.avatar === "photo" && (photoPreview || player.playerId) ? (
        <img className="avatar-photo" src={photoPreview ?? `/api/platform/v1/avatars/${encodeURIComponent(player.playerId!)}?v=${encodeURIComponent(player.avatarVersion ?? "")}`} alt="" />
      ) : player.avatar && player.avatar !== "photo" && CHARACTER_AVATARS.includes(player.avatar) ? (
        <AvatarArt style={player.avatar} />
      ) : player.avatar && player.avatar !== "photo" ? (
        <span className="avatar-piece">{AVATARS[player.avatar]}</span>
      ) : (player.displayName || player.handle).slice(0, 2).toLocaleUpperCase()}
    </span>
  );
}

export function Empty({
  icon = "friends",
  title,
  children,
  action,
}: {
  icon?: Parameters<typeof Icon>[0]["name"];
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={32} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLanguage();
  useEffect(() => {
    const dialog = ref.current!;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const focusable = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.getClientRects().length > 0);
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!first || !last) {
          event.preventDefault();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label={t("Закрыть", "Close")}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function GameArt({ kind }: { kind: string }) {
  if (kind === "knock-first") return <div className="game-art knock-first-art" aria-hidden="true"><img src="/knock-first/cover.webp" alt="" loading="lazy" /><span>№ 017</span><i>⌁</i></div>;
  if (kind === 'forpost') return <div className="game-art forpost-art" aria-hidden="true" style={{ background: '#101c24' }}><img src={`${launchUrls({ development: import.meta.env.DEV, overrides: import.meta.env }).forpost}assets/forpost/cover.svg`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>;
  if (kind === 'tyaga') return <div className="game-art tyaga-art" aria-hidden="true"><img src="/play/tyaga/assets/tyaga/covers/valley.svg" alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/></div>;
  if (kind === 'overdrive') return <div className="game-art" aria-hidden="true" style={{background:'#63788f',padding:0}}>
    <img src={overdriveWorkshop} alt="" loading="lazy" style={{width:'100%',height:'100%',objectFit:'contain'}} />
  </div>;
  if (['tricky', 'wildcard', 'chorus', 'chimera', 'signal', 'echo', 'market', 'seam', 'impostor', 'veil', 'synchro', 'paradox', 'umbra', 'two-faced', 'doubles', 'borrowed-strike', 'right-of-passage', 'fms'].includes(kind)) return <ChessVariantArt kind={kind} />;

  if (kind === "shift") return <div className="game-art shift-catalogue-art" aria-hidden="true" style={{ background: "#101820", overflow: "hidden" }}><img src="/shift-assets/art/cover.svg" alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>;
  if (kind === "a-bell-for-two") return <div className="game-art" aria-hidden="true" style={{ background: "#14232a", padding: 0 }}>
    <img src={bellCover} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  </div>;
  if (kind === "last-ferry") return <div className="game-art" aria-hidden="true" style={{ padding: 0 }}>
    <img src={zarevoCover} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  </div>;
  if (kind === "moonwake") return <div className="game-art" aria-hidden="true">
    <svg viewBox="0 0 400 220" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="mw-twilight" x2="0" y2="1">
          <stop stopColor="#16153b"/><stop offset=".56" stopColor="#a07aac"/><stop offset="1" stopColor="#092e50"/>
        </linearGradient>
      </defs>
      <path fill="url(#mw-twilight)" d="M0 0H400V220H0Z"/>
      <circle cx="200" cy="85" r="63" fill="#fad697" opacity=".17"/>
      <circle cx="200" cy="85" r="48" fill="#ffe2a8"/>
      <path fill="#493870" d="M0 68L65 43 118 92 141 76 189 112 277 42 310 78 356 44 400 53V120H0Z"/>
      <path fill="#182044" d="M0 36L107 82 176 122H0ZM400 62L297 91 233 122H400Z"/>
      <path d="M156 74Q200 84 244 74M160 87H240M171 79L168 121M229 79L232 121" stroke="#872e38" strokeWidth="7" fill="none"/>
      <path fill="#10203d" d="M0 108L160 123 61 133 121 150 0 144ZM400 113L240 124 359 138 284 144 400 159Z"/>
      <path d="M184 128h32m-44 6h49m-30 7h40m-64 8h43m-64 41 54 7 55-7" stroke="#ffce91" strokeWidth="2" fill="none"/>
      <path fill="#0c1932" d="M143 167Q200 181 257 167L227 187H173Z"/>
      <path fill="#e47742" d="M181 170L190 151 181 131 197 141H204L219 131 211 151 219 170Z"/>
      <path fill="#fff1d2" d="M193 168L199 153 212 164 215 170Z"/>
      {[75,113,282,312].map((x,i) => <g key={x} transform={'translate('+x+' '+(i%2 ? 156 : 115)+')'}>
        <circle r="14" fill="#ffb562" opacity=".25"/><rect x="-4" y="-6" width="8" height="12" rx="3" fill="#ffe593"/>
      </g>)}
    </svg>
  </div>;
  if (kind === "walking-crowns") return <div className="game-art" style={{padding:0}} aria-hidden="true">
    <img src={crownsCover} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} />
  </div>;
  if (kind === "monster-view" || kind === "valet" || kind === "hands-off") return <div className="game-art" style={{padding:0}} aria-hidden="true">
    <img src={kind === "monster-view" ? monsterCover : kind === "valet" ? valetCover : handsOffCover} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} />
  </div>;
  if (isAtelier(kind)) {
    const i = atelierIds.indexOf(kind);
    return <div className="game-art" aria-hidden="true" style={{background:['radial-gradient(#7572bc,#171942)','radial-gradient(#ffb961,#74213d)','radial-gradient(#ffda91,#167887)'][i],padding:0,display:'grid',placeItems:'center'}}>
      <img src={portraits[i]} alt="" style={{position:'absolute',inset:'4%',width:'92%',height:'92%',objectFit:'contain',filter:'drop-shadow(0 10px 9px #21143755)'}}/>
    </div>
  }
  if (kind === "revel" || kind === "helion") return <div className="game-art" style={{padding:0}} aria-hidden="true">
    <img src={kind === "revel" ? revelCover : helionCover} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} />
  </div>;
  if (kind === "bubble-loot") return <div className="game-art" style={{padding:0}} aria-hidden="true"><img src={bubbleCover} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} /></div>;
  if (kind === "gold-vein") return <div className="game-art" style={{padding:0}} aria-hidden="true"><img src={veinCover} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} /></div>;
  if (kind === "tidebreak") return <div className="game-art" style={{padding:0}} aria-hidden="true"><img src={tidebreakCover} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} /></div>;
  if (kind === "proof") return <div className="game-art" style={{padding:0}} aria-hidden="true"><img src={proofCover} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}} /></div>;
  if (isParty(kind)) return <div className="game-art" style={{padding:0}} aria-hidden="true"><img src={'/party/'+kind+'-1.webp'} alt="" loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} /></div>;
  if (kind === "blind-fairway") return <div className="game-art" style={{padding:0}} aria-hidden="true"><img src={fairwayChart} alt="" style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:"center top"}} /></div>;
  if (kind === "grand-hotel") return <div className="game-art" style={{background:"#0b232b",padding:0}} aria-hidden="true"><img src={grandHotelArt} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}} /></div>;
  if (kind === "colossus")
    return (
      <div className="game-art colossus-art" aria-hidden="true">
        <svg viewBox="0 0 400 190" focusable="false">
          <path d="M35 145 198 88 367 145 203 199Z" fill="#35434a" stroke="#b29863" strokeWidth="2" />
          <path d="m75 132 170 56m-126-72 170 55m-127-71 169 54m-89-52-161 57m204-43-161 57m205-42-160 57" stroke="#87918c" strokeOpacity=".35" />
          <path d="m235 57 33-13 35 13v52l-35 17-33-17Z" fill="#536269" stroke="#b29863" strokeWidth="3" />
          <path d="m234 58 34 15 35-16m-35 16v52m-49-17 15-31m68 0 16 31" stroke="#b29863" strokeWidth="5" fill="none" />
          <path d="m252 48-5-18 16 9 5-19 6 19 17-9-6 18" fill="#b29863" />
          <path d="M250 87h11m13 0h11" stroke="#d9aa7e" strokeWidth="4" />
          <g fill="#e1d8bd" stroke="#b29863" strokeWidth="2">
            <path d="m125 122 6-30h16l6 30 5 7h-38Zm9-32V77h10v13m-16-7h22" />
            <path d="m177 154 5-20h11l5 20 4 5h-29Z" /><circle cx="187" cy="128" r="7" />
            <path d="m87 155 5-20h11l5 20 4 5H83Z" /><circle cx="97" cy="129" r="7" />
          </g>
        </svg>
      </div>
    );
  if (kind === "district")
    return <div className="game-art district-art" aria-hidden="true"><img src={districtHarbor} alt="" loading="lazy" decoding="async" /></div>;
  if (kind === "harbor")
    return (
      <div className="game-art harbor-art" aria-hidden="true">
        <div className="harbor-sun" />
        <span className="harbor-wave wave-one" />
        <span className="harbor-wave wave-two" />
        <span className="harbor-boat" />
        <span className="harbor-mast" />
        <span className="harbor-sail" />
        <span className="harbor-cargo cargo-one" />
        <span className="harbor-cargo cargo-two" />
      </div>
    );
  if (registration(kind)?.collectionId === "chess")
    return (
      <div className={`game-art chess-art ${kind}`} aria-hidden="true">
        <span className="chess-board" />
        <span className="chess-piece">{kind === "remorse" ? "♞" : "♜"}</span>
        <span className="chess-spark spark-one" />
        <span className="chess-spark spark-two" />
      </div>
    );
  return (
    <div className="game-art lab-art" aria-hidden="true">
      <span className="lab-card card-one">
        <i />
        <i />
        <i />
      </span>
      <span className="lab-card card-two">
        <Icon name="games" size={54} />
      </span>
      <span className="lab-token token-one" />
      <span className="lab-token token-two" />
      <span className="lab-token token-three" />
    </div>
  );
}
