import { useId, type CSSProperties, type ReactNode } from 'react';
import type { BossId, UnitType } from '../core/types';

const figures: Record<UnitType, ReactNode> = {
  P: <><path d="M28 56 34 34h12l6 22-4 5H32Z"/><circle cx="40" cy="24" r="12"/><path d="M29 37h22v5H29Z" className="icon-brass"/><path d="m40 19 4 5-4 5-4-5Z" className="icon-gem"/><path d="m35 45-3 11M44 46l3 10" className="icon-engraving"/></>,
  R: <><path d="M26 59 29 30h22l3 29ZM24 15h9v8h5v-8h5v8h5v-8h9v20H24Z"/><path d="M26 33h28v5H26Z" className="icon-brass"/><path d="M36 57V45a4 4 0 0 1 8 0v12Z" className="icon-recess"/><path d="M31 42v11M49 42v11" className="icon-engraving"/></>,
  B: <><path d="m27 59 8-20c-15-12-6-24 7-35 7 10 19 25 4 35l7 20Z"/><path d="m40 14-4 13 7 4-7 9" className="icon-mitre"/><path d="M28 43h24v5H28Z" className="icon-brass"/><path d="m40 51 4 4-4 5-4-5Z" className="icon-gem"/></>,
  N: <><path d="M25 61 28 49 18 40l10-24 7 5 7-13 4 13 15 16-6 12-15-8 9 20Z"/><path d="m25 38 9-19 5 8-7 17 5 10" className="icon-mane"/><path d="m33 45 15 5M43 29l12 10" className="icon-engraving"/><circle cx="46" cy="32" r="2.6" className="icon-gem"/><path d="m49 44 8-2" className="icon-engraving"/></>,
  Q: <><path d="m26 60 5-23-10-17 14 8 5-17 5 17 14-8-10 17 5 23Z"/><path d="M27 36h26v6H27Z" className="icon-brass"/><path d="m40 45 5 6-5 6-5-6Z" className="icon-gem"/><circle cx="20" cy="17" r="3" className="icon-brass"/><circle cx="40" cy="9" r="3" className="icon-brass"/><circle cx="60" cy="17" r="3" className="icon-brass"/></>,
  K: <><path d="m26 60 6-20h16l6 20ZM31 39l-5-9h28l-5 9ZM36 27V17h-9v-7h9V3h8v7h9v7h-9v10Z"/><path d="M29 37h22v6H29Z" className="icon-brass"/><path d="m40 47 6 3v7l-6 4-6-4v-7Z" className="icon-brass"/><path d="M40 49v8m-3-5h6" className="icon-ward"/></>,
};

/** Original engraved expedition set, shared by board, roster and promotion picker. */
export function PieceIcon({ kind, className = '', scale = 1 }: { kind: UnitType; className?: string; scale?: number }) {
  const id = useId().replace(/:/g, '');
  return <svg className={`piece-icon ${className}`} viewBox="0 0 80 80" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${id}-ivory`} x1="0" y1="0" x2="1" y2=".8">
        <stop stopColor="var(--piece-highlight, #fff4d7)"/><stop offset=".48" stopColor="currentColor"/><stop offset="1" stopColor="var(--piece-shadow, #a8a18b)"/>
      </linearGradient>
      <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e2c887"/><stop offset="1" stopColor="#8b7046"/></linearGradient>
    </defs>
    <g transform={scale === 1 ? undefined : `translate(40 40) scale(${scale}) translate(-40 -40)`} fill={`url(#${id}-ivory)`} stroke="var(--piece-outline, #494b40)" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round" style={{ '--icon-brass': `url(#${id}-brass)` } as CSSProperties}>
      <path d="M25 58h30l3 8H22Z"/><path d="M20 66h40l4 8H16Z"/>
      {figures[kind]}
      <path d="M23 66h34M22 70h36" className="icon-engraving"/>
    </g>
  </svg>;
}

/** Add a boss's engraving here; both board renderers read its footprint from BOSSES. */
const bossGlyphs: Record<BossId, ReactNode> = {
  regent: <>
    <path d="M12 63h18v24H9ZM70 63h18l3 24H70ZM24 79h15v16H21ZM61 79h15l3 16H61Z" className="boss-recess"/>
    <path d="m17 43 11-12 11 9-5 39-17-5ZM83 43 72 31 61 40l5 39 17-5Z"/>
    <path d="m22 37 15-19h26l15 19-5 37-23 13-23-13Z"/>
    <path d="M37 18 32 7l13 7 5-10 5 10 13-7-5 11M25 42l25 14 25-14M50 57v27" className="boss-inlay"/>
    <path d="m30 39 20-9 20 9-20 12Z" className="boss-facet"/>
    <path d="M36 37h28v10H36Z" className="boss-recess"/><path d="M39 41h8m6 0h8" className="boss-eye"/>
    <path d="m50 61 6 7-6 8-6-8Z" className="boss-core"/><path d="M20 53v12M80 53v12M32 80l6-8M68 80l-6-8" className="boss-inlay"/>
  </>,
  spire: <>
    <path d="m25 88 15-23-5-25 15-27 15 27-5 25 15 23Z"/>
    <path d="M45 65 31 50 17 8l5 48 17 21ZM55 65 69 50 83 8l-5 48-17 21Z" className="boss-blade"/>
    <path d="m50 12-7 32 7 13 7-13Z" className="boss-facet"/><path d="m41 40 9 5 9-5M43 64l7 14 7-14" className="boss-inlay"/>
    <path d="M44 47h12" className="boss-eye"/><path d="m50 55 5 7-5 7-5-7Z" className="boss-core"/>
    <path d="M24 88h52l5 7H19Z" className="boss-recess"/><path d="M30 89h40" className="boss-inlay"/>
  </>,
  archivist: <>
    <path d="M43 20h14v69H43Z" className="boss-recess"/><path d="m46 28-26-10-6 55 32 18ZM54 28l26-10 6 55-32 18Z"/>
    <path d="m39 25-23-9-5 54 28 15ZM61 25l23-9 5 54-28 15Z" className="boss-facet"/>
    <path d="m19 29 15 6m-16 7 15 6m-16 8 15 5m-15 8 15 5M81 29l-15 6m16 7-15 6m16 8-15 5m15 8-15 5" className="boss-inlay"/>
    <path d="M47 29v56M53 29v56" className="boss-inlay"/>
    <path d="M50 4c-1 10-10 12-10 19a10 10 0 0 0 20 0c0-6-5-8-5-13-1 7-4 8-5 10 1-5 2-9 0-16Z" className="boss-core"/>
    <path d="M33 88h34l6 7H27Z" className="boss-recess"/><path d="M38 91h24" className="boss-inlay"/>
  </>,
  leviathan: <>
    <path d="m10 67 7-23 14-8 38 0 14 8 7 23-14 8H24Z"/>
    <path d="m13 44-10-8 7 26 12 8M87 44l10-8-7 26-12 8M29 69l-9 16 13-4M71 69l9 16-13-4" className="boss-blade"/>
    <path d="M25 59q-7-30 5-36 10 2 10 36M40 59q-6-37 10-44 16 7 10 44M60 59q0-34 10-36 12 6 5 36" className="boss-facet"/>
    <path d="m30 56 8-12h24l8 12-9 19H39Z"/><path d="M36 61h28v7H36Z" className="boss-recess"/>
    <path d="m36 49-8-18 4-12M64 49l8-18-4-12M26 49l-7 12M74 49l7 12M39 68l3 7 3-7m10 0 3 7 3-7" className="boss-inlay"/>
    <path d="M37 54h8m10 0h8" className="boss-eye"/><path d="m50 23 5 7-5 7-5-7Z" className="boss-core"/>
  </>,
  oracle: <>
    <path d="M31 91h38l-6-8H37ZM42 82l8-19 8 19Z" className="boss-recess"/>
    <path d="M40 79C15 59 18 28 40 15M60 79C85 59 82 28 60 15" className="boss-inlay"/>
    <ellipse cx="50" cy="47" rx="30" ry="19" className="boss-inlay"/><ellipse cx="50" cy="47" rx="18" ry="31" className="boss-inlay"/>
    <path d="m50 8 5 8-5 8-5-8ZM24 30l8 3-1 9-8-3ZM76 30l-8 3 1 9 8-3ZM28 60l8-2 3 9-8 3ZM72 60l-8-2-3 9 8 3Z" className="boss-facet"/>
    <path d="M30 47q20-23 40 0-20 23-40 0Z"/><circle cx="50" cy="47" r="10" className="boss-recess"/><circle cx="50" cy="47" r="5" className="boss-core"/>
    <path d="M50 4v9M43 9h14" className="boss-eye"/>
  </>,
  furnace: <>
    <path d="M17 77h18v16H13ZM65 77h18l4 16H65Z" className="boss-recess"/>
    <path d="M27 37V13h13v24M44 37V6h13v31M63 37V17h13v20"/>
    <path d="M25 15h17M42 8h17M61 19h17M26 24h15M44 20h13M64 28h11" className="boss-inlay"/>
    <path d="M19 36h62v47H19Z"/><path d="M17 34h66v9H17Z" className="boss-recess"/>
    <path d="m18 49-12 4v22l12 3M82 49l12 4v22l-12 3" className="boss-blade"/>
    <path d="M10 53v21M14 51v25M86 51v25M90 53v21" className="boss-inlay"/>
    <path d="M29 53h42v24H29Z" className="boss-core"/>
    <path d="M33 52v26M41 52v26M50 52v26M59 52v26M67 52v26" className="boss-inlay"/>
    <path d="M39 46h22" className="boss-eye"/><circle cx="24" cy="48" r="2" className="boss-core"/><circle cx="76" cy="48" r="2" className="boss-core"/>
  </>,
  pulsar: <>
    <path d="m8 18 21 9 2 17 10 5-12 9-9-18ZM92 18 71 27l-2 17-10 5 12 9 9-18ZM20 68l17 4 13 19 13-19 17-4-10 17-20 12-20-12Z" className="boss-facet"/>
    <path d="m50 6 5 13-5 12-5-12ZM27 62l-8 7m54-7 8 7" className="boss-inlay"/>
    <path d="m50 28 15 21-15 24-15-24Z" className="boss-core"/>
    <ellipse cx="50" cy="50" rx="39" ry="12" transform="rotate(-32 50 50)" className="boss-inlay"/>
  </>,
  sentinel: <>
    <path d="M37 74h10v17H32ZM53 74h10l5 17H53Z" className="boss-recess"/>
    <path d="M32 32h36l-4 42-14 9-14-9Z" className="boss-wood"/>
    <path d="M24 39h11v29H23ZM65 39h11l1 29H65Z" className="boss-facet"/>
    <path d="M31 24a19 19 0 0 1 38 0v15H31Z" className="boss-wood"/>
    <path d="M30 25h40v7H30ZM34 49h32v6H34ZM37 73h26M40 36l-1 11m10 10v18m10-17 2 13" className="boss-inlay"/>
    <circle cx="50" cy="25" r="10" className="boss-recess"/><circle cx="50" cy="25" r="5" className="boss-teaching-core"/>
    <path d="m50 58 8 4v8l-8 6-8-6v-8Z" className="boss-teaching-core"/>
    <path d="M36 9 32 3m32 6 4-6M24 45l-9 7v15l9 7 9-7V52Z" className="boss-inlay"/>
  </>,
};

export function BossIcon({ id, className = '', stretch = false }: { id: BossId; className?: string; stretch?: boolean }) {
  const uid = useId().replace(/:/g, '');
  return <svg className={`boss-icon ${className}`} viewBox="0 0 100 100" preserveAspectRatio={stretch ? 'none' : 'xMidYMid meet'} aria-hidden="true" focusable="false" data-boss={id}>
    <defs>
      <linearGradient id={`${uid}-boss-stone`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8d9d99"/><stop offset=".45" stopColor="currentColor"/><stop offset="1" stopColor="#243c43"/></linearGradient>
      <linearGradient id={`${uid}-boss-metal`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f4d393"/><stop offset="1" stopColor="#8c6f45"/></linearGradient>
      <linearGradient id={`${uid}-boss-wood`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#bdb08a"/><stop offset="1" stopColor="#7d7559"/></linearGradient>
    </defs>
    <g fill={`url(#${uid}-boss-stone)`} stroke="#23343a" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" style={{ '--boss-brass': `url(#${uid}-boss-metal)`, '--boss-wood': `url(#${uid}-boss-wood)` } as CSSProperties}>
      {bossGlyphs[id]}
    </g>
  </svg>;
}
