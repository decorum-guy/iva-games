import exchangeCast from '@iva-games/chess-match/art/market.webp'
import loomCast from '@iva-games/chess-match/art/seam.webp'
import theatreCast from '@iva-games/chess-match/art/impostor.webp'

/** Original catalogue illustrations. Each picture shows the variant's actual decision. */
export function ChessVariantArt({ kind }: { kind: string }) {
  const knight = 'M-19 30h40l-5-9H-12l6-18 18-4 2-18-12-17-4 9-12 8-5 13 12 3-6 17Z';
  const pawn = 'M-12 24h24l-4-6-3-20h-10l-3 20Z';
  if (kind === 'echo') return <div className="game-art variant-art" aria-hidden="true" style={{ background: '#203d32' }}>
    <svg viewBox="0 0 400 190" focusable="false">
      {[110, 82, 54].map(r => <circle key={r} cx="240" cy="93" r={r} stroke="#b89961" opacity=".47" fill="none"/>)}
      {[110, 150, 192].map((x,i) => <g key={x} transform={'translate('+x+' 107) scale(1.65)'} opacity={[.25,.48,1][i]}>
        <path d={knight} fill={i===2?'#e7d8b8':'#203d32'} stroke="#d4ae71" strokeWidth="2"/>
        <circle cx="6" cy="-17" r="2" fill="#604c34"/>
      </g>)}
    </svg>
  </div>;
  if (kind === 'wildcard') return <div className="game-art variant-art wildcard-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <ellipse cx="200" cy="169" rx="139" ry="12" fill="#142e2c" opacity=".35" />
      <g transform="translate(118 105) rotate(-22)"><rect x="-38" y="-60" width="76" height="117" rx="9" fill="#fff1cf" stroke="#c59349" strokeWidth="3"/><rect x="-29" y="-51" width="58" height="99" rx="5" fill="none" stroke="#c59349"/><path d="m0-29 8 20 20 8-20 8-8 20-8-20-20-8 20-8Z" fill="#b6565e" /></g>
      <g transform="translate(193 91) rotate(8)"><rect x="-38" y="-60" width="76" height="117" rx="9" fill="#fff1cf" stroke="#c59349" strokeWidth="3"/><rect x="-29" y="-51" width="58" height="99" rx="5" fill="none" stroke="#c59349"/><path d="M0-31v63M-27-15l54 30M-27 15l54-30m-20-9-7 7-7-7M7 24l-7-7-7 7" fill="none" stroke="#348a92" strokeWidth="5" strokeLinecap="round"/></g>
      <g transform="translate(282 121) scale(1.35)" fill="#254941" stroke="#e3bd71" strokeWidth="2"><path d={knight}/><circle cx="6" cy="-17" r="2" fill="#e3bd71"/></g>
    </svg>
  </div>;
  if (kind === 'chorus') return <div className="game-art variant-art chorus-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <path d="M38 158 195 101l166 57-164 57Z" fill="#74586e" opacity=".35"/>
      {[92, 200, 308].map((x, i) => <g key={x} transform={`translate(${x} ${133 - (i === 1 ? 25 : 0)})`}>
        <ellipse cy="33" rx="31" ry="9" fill="#583752" opacity=".2"/>
        <path d={knight} fill={i === 1 ? '#ece9dd' : '#c8c1de'} stroke="#624e73" strokeWidth="2"/>
        <circle cx="6" cy="-17" r="2" fill="#624e73"/>
        <path d="M-10-46v-13h26m-8-7 8 7-8 7" fill="none" stroke="#ae6b46" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      </g>)}
      <path d="M67 54Q200-15 333 54M91 59Q200 6 309 59" fill="none" stroke="#bba6cd" strokeWidth="2"/>
    </svg>
  </div>;
  if (kind === 'chimera') return <div className="game-art variant-art chimera-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <ellipse cx="201" cy="159" rx="133" ry="16" fill="#493740" opacity=".22"/>
      <g transform="translate(95 126)" fill="#e8c27e" stroke="#885e3d" strokeWidth="2"><path d={knight}/><circle cx="6" cy="-17" r="2" fill="#885e3d"/></g>
      <g transform="translate(304 124)" fill="#94b8b0" stroke="#3f6e69" strokeWidth="2"><path d="M-22 31h44l-6-9-4-35 7-7v-16h-10v9H4v-9h-8v9h-5v-9h-10v16l7 7-4 35Z"/></g>
      <path d="m130 122 15-8m112 8-15-8" stroke="#b58a60" strokeWidth="3" strokeLinecap="round"/>
      <g transform="translate(200 108) scale(1.5)"><path d="M-23 32h46l-5-8h-36Z" fill="#b78c56" stroke="#6c503c" strokeWidth="1.5"/><path d="M-16 23-12-18h23l7 41Z" fill="#8cb3aa" stroke="#426e68" strokeWidth="1.5"/><path d="M-15-15v-18h8v7h6v-7h8v7h6v-7h8v18Z" fill="#a9c7be" stroke="#426e68" strokeWidth="1.5"/><path d="M-9 21 0-5l13-4 1-16-9-13-4 7-10 5-5 10 10 3-8 17Z" fill="#f1d39b" stroke="#8b663f" strokeWidth="1.5"/><circle cx="8" cy="-24" r="1.5" fill="#543b2d"/></g>
    </svg>
  </div>;
  if (kind === 'umbra') return <div className="game-art variant-art" aria-hidden="true"><svg viewBox="0 0 310 144">
    <path d="m55 89 115-47 90 40-114 48z" fill="#243f49" stroke="#76b7c1" strokeWidth="2"/><path d="m55 63 115-47 90 40-114 48z" fill="#8a9686" stroke="#eee1bd" strokeWidth="2"/>
    <path d="m97 58 16-6-2-10-4-3v-8l5-2v4l4-1v-5l6-2v5l5-2v-4l5-2v10l-6 7 2 11 8 1 1 6-37 14z" fill="#f3e7c7"/>
    <path d="M197 75a13 13 0 1 0 11 18 14 14 0 0 1-11-18z" fill="#95d7dd"/></svg></div>;
  if (kind === 'paradox') return <div className="game-art variant-art" aria-hidden="true"><svg viewBox="0 0 310 144">
    <path d="M56 36h198v83H56z" fill="#222436" stroke="#958bb0"/><path d="m93 94 99-56" stroke="#92d7dc" strokeWidth="3"/>
    {[93,192].map((x,i)=><g key={x} transform={'translate('+x+' '+(i?54:95)+')'}><path d="m-20 14 9-17-10-4 5-15 17-11 13 3 8 12-6 15 4 17z" fill={i?'#9782b2':'#cbdce1'} stroke="#58546c" strokeWidth="2"/><path d="m-5-17 5-2" stroke="#29263b" strokeWidth="3"/></g>)}
    <circle cx="149" cy="72" r="13" fill="#e1c59c" stroke="#725546" strokeWidth="3"/></svg></div>;
  if (kind === 'market' || kind === 'seam' || kind === 'impostor') {
    const pictures = {market: exchangeCast, seam: loomCast, impostor: theatreCast}
    return <div className="game-art variant-art" aria-hidden="true"><img src={pictures[kind]} alt="" loading="lazy"
      style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'center'}}/></div>
  }
  if (kind === 'synchro') return <div className="game-art variant-art" aria-hidden="true">
    <svg viewBox="0 0 310 144">
      <path d="M56 38h198v81H56z" fill="#22252a" stroke="#828b99"/>
      <path d="M73 109h83V58" stroke="#ffb448" strokeWidth="5" fill="none" strokeDasharray="9 3"/>
      <path d="M236 48h-80v51" stroke="#85cce0" strokeWidth="5" fill="none" strokeDasharray="9 3"/>
      <circle cx="156" cy="78" r="13" fill="#f3e5b7" stroke="#af7929" strokeWidth="4"/>
      <path d="m151 73 10 10m0-10-10 10" stroke="#252729" strokeWidth="2"/>
    </svg>
  </div>;
  if (kind === 'borrowed-strike') return <div className="game-art variant-art borrowed-strike-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <path d="M37 139 225 48l142 53-188 93Z" fill="#6a91a8" stroke="#293d52" />
      {[0, 1, 2, 3].map(i => <g key={i} stroke="#b6ccd8" fill="none">
        <path d={`M${37+47*i} ${139-22.75*i}l142 53`} />
        <path d={`M${37+35.5*i} ${139+13.25*i}l188-91`} />
      </g>)}
      <path d="m103 146 166-48" stroke="#ffca86" strokeWidth="5" strokeDasharray="9 3" fill="none" />
      <path d="m257 93 14 4-10 10" stroke="#ffca86" strokeWidth="4" fill="none" />
      <g transform="translate(46 51) scale(1.05)" fill="#f3f6f7" stroke="#203454" strokeWidth="2.8" strokeLinejoin="round">
        <path d="M21 81 25 72 33 68 38 43 28 38 26 16H38V26H44V14H56V26H62V16H74L72 38 62 43 67 68 75 72 79 81Z" />
        <path d="M22 79H78L82 84 78 89H22L18 84Z"/><path d="m35 70 28-9m-31-25h36" stroke="#4f7b99" />
      </g>
      <g transform="translate(224 8)" fill="#263658" stroke="#d7ecf6" strokeWidth="2.8" strokeLinejoin="round">
        <path d="m24 81 3-8 10-7 5-17c-10-5-13-13-7-23l14-16 4-4 3 8-11 17 6 3 10-14q12 16-3 29l5 17 10 7 3 8Z" />
        <path d="M22 79H78L82 84 78 89H22L18 84Z"/><path d="m37 45 22-6" stroke="#8eb7c9" />
      </g>
    </svg>
  </div>;
  if (kind === 'doubles') return <div className="game-art variant-art doubles-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <path d="m52 141 88-40 69 36-90 43Z" fill="#cfd2a8" stroke="#718a73" />
      <path d="m200 120 89-40 70 35-90 45Z" fill="#7fa38b" stroke="#718a73" />
      <path d="M124 145c15 14 29 18 42 13m68-23 32-19" stroke="#936e3e" strokeWidth="5" strokeLinecap="round" fill="none" />
      {[171, 190, 209, 228].map((x, i) => <ellipse key={x} cx={x} cy={157 - i * 6} rx="14" ry={i % 2 ? 5 : 8}
        transform={`rotate(-17 ${x} ${157 - i * 6})`} stroke="#ad864c" strokeWidth="3" fill="none" />)}
      <g transform="translate(122 106) scale(1.48)" fill="#fff3ce" stroke="#695739" strokeWidth="2">
        <path d={pawn} /><circle cy="-12" r="10" /><path d="M-9 5H9" stroke="#ab854d" />
      </g>
      <g transform="translate(221 25)" fill="#185a50" stroke="#f4e3b6" strokeWidth="2.6" strokeLinejoin="round">
        <path d="m23 91 5-12 9-5 5-23-8-7-13-29 17 15 1-15 9 10 5-18 6 18 10-10-2 16 17-17-12 30-10 7 6 23 10 5 5 12Z" />
        <path d="M32 43q21 8 41 0M38 77q16 4 30 0" fill="none" stroke="#9ec5ac" />
      </g>
    </svg>
  </div>;
  if (kind === 'two-faced') return <div className="game-art variant-art two-faced-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <path d="M66 144 213 57l127 55-147 86Z" fill="#372b40" />
      {Array.from({ length: 20 }, (_, i) => {
        const file = i % 4, rank = Math.floor(i / 4);
        const x = 70 + file * 31 + rank * 29, y = 138 + file * 13 - rank * 17;
        return <path key={i} d={`M${x} ${y}l31 13 29-17-31-13Z`}
          fill={(file + rank) % 2 ? '#ddc6a9' : '#95798e'} stroke="#674e60" strokeWidth="1.2" />;
      })}
      <path d="m117 149 58-34 31 13 81-47" fill="none" stroke="#fff1d1" strokeWidth="3" strokeDasharray="5 5" />
      <ellipse cx="204" cy="125" rx="26" ry="7" fill="#442831" opacity=".48" />
      <g transform="translate(201 78) scale(1.48)" fill="#f3d9a8" stroke="#53313a" strokeWidth="2" strokeLinejoin="round">
        <path d={knight} /><path d="m1-24 8-4 4 10-5 17-11 5" fill="#c39258" stroke="none"/>
        <circle cx="7" cy="-19" r="2" fill="#53313a"/>
      </g>
    </svg>
  </div>;
  if (kind === 'veil') return <div className="game-art variant-art veil-art" aria-hidden="true">
    <svg viewBox="0 0 310 144">
      <path d="M56 39h198v82H56z" fill="#162e40" stroke="#90b6c4" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map(x => <path key={x} d={`M${56+24.75*x} 39v82`} stroke="#608996" />)}
      {[0, 1, 2, 3, 4].map(y => <path key={y} d={`M56 ${39+20.5*y}h198`} stroke="#608996" />)}
      <path d="M130 59.5h74.25V121H130z" fill="#85b5b4" fillOpacity=".5" stroke="#bce3d8" strokeWidth="2" />
      <path d="M161 109h19m-9.5-2V84m-5.8 7h11.6" stroke="#f4e3bf" strokeWidth="4" strokeLinecap="round" />
      <circle cx="170" cy="99" r="29" fill="none" stroke="#e1ffed" strokeOpacity=".55" strokeDasharray="3 5" />
    </svg>
  </div>;
  if (kind === 'signal') return <div className="game-art variant-art signal-art" aria-hidden="true">
    <svg viewBox="0 0 400 190" focusable="false">
      <path d="m66 143 134-45 132 45-133 44Z" fill="#193c53" stroke="#4c7182"/>
      <path d="m103 138 95-28 97 28M198 110v47" fill="none" stroke="#b4d9dc" strokeWidth="3"/>
      <g transform="translate(198 83)" fill="#f0d9a1" stroke="#ba9761" strokeWidth="2"><path d="M-20 28h40l-6-8-6-34H-8l-6 34Z"/><path d="M-11-14h22v-8H4v-12h-8v12h-7Z"/></g>
      {[103, 295].map(x => <g key={x} transform={`translate(${x} 110)`} fill="#c7d9d5" stroke="#819fa2" strokeWidth="2"><path d={pawn}/><circle cy="-11" r="9"/><ellipse cy="29" rx="22" ry="7" fill="none" stroke="#b4d9dc"/></g>)}
      <g transform="translate(198 139)" fill="#c7d9d5" stroke="#819fa2" strokeWidth="2"><path d={pawn}/><circle cy="-11" r="9"/></g>
      <path d="M174 48q24-25 48 0m-61-10q37-39 74 0" fill="none" stroke="#c3b383" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  </div>;
  return null;
}
