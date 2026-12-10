import { useId } from 'react';

/** A smoked-glass pawn with a silver orbit and a suspended shard in its heart. */
export function ShadowIcon() {
  const id = useId();
  return <svg viewBox="0 0 64 72" className="shadow-icon" aria-hidden="true">
    <defs>
      <linearGradient id={id} x1="0" x2="1" y1="0" y2=".5" gradientUnits="objectBoundingBox">
        <stop stopColor="#ebd5ff"/><stop offset=".24" stopColor="#9982b9"/><stop offset=".52" stopColor="#47385f"/><stop offset=".8" stopColor="#271d39"/><stop offset="1" stopColor="#ac8bc1"/>
      </linearGradient>
      <radialGradient id={id+'-orb'} cx=".34" cy=".29" r=".74">
        <stop stopColor="#fff5ff"/><stop offset=".25" stopColor="#ccb0ff"/><stop offset=".6" stopColor="#765c99"/><stop offset=".86" stopColor="#30243f"/><stop offset="1" stopColor="#b197cc"/>
      </radialGradient>
    </defs>
    <ellipse cx="32" cy="65" rx="23" ry="5" fill="#281931" opacity=".52"/>
    <g fill={'url(#'+id+')'} stroke="#272136" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M12 59 Q13 55 18 54 Q24 49 26 37 L25 32 Q31 28 39 32 L38 37 Q40 49 46 54 Q52 56 52 60 L53 63 Q34 70 11 63Z"/>
      <path d="M20 33 Q30 28 43 32 L42 36 Q31 40 21 36Z"/>
    </g>
    <path d="M28 37 Q27 49 20 55 Q29 49 30 39Z" fill="#d2bde6" opacity=".75"/>
    <path d="M14 59 Q32 66 50 59 M17 55 Q34 61 47 55" stroke="#d3c3df" strokeWidth="1.3" fill="none"/>
    <circle cx="32" cy="21" r="13" fill={'url(#'+id+'-orb)'} stroke="#33273d" strokeWidth="1.7"/>
    <ellipse cx="32" cy="22" rx="19" ry="5.6" transform="rotate(-28 32 22)" fill="none" stroke="#ebdaf9" strokeWidth="1.7"/>
    <path d="M34 37 L37 44 L33 52 L30 45Z" fill="#e1c4ff" stroke="#73508d"/>
    <path d="m48 9 1.1 3.2L52 13l-2.9 1-1.1 3-1-3-3-1 3-.8Z" fill="#f3e7ff"/>
  </svg>;
}
