/** Original catalogue illustrations. Each picture shows the variant's actual decision. */
export function ChessVariantArt({ kind }: { kind: string }) {
  const knight = 'M-19 30h40l-5-9H-12l6-18 18-4 2-18-12-17-4 9-12 8-5 13 12 3-6 17Z';
  const pawn = 'M-12 24h24l-4-6-3-20h-10l-3 20Z';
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
  if (kind === 'market') return <div className="game-art variant-art" aria-hidden="true">
    <svg viewBox="0 0 310 144"><rect x="38" y="24" width="234" height="103" rx="8" fill="#204b3d"/>
      {[48,73,98].map(y => <path key={y} d={'M53 '+y+'h205'} stroke="#597967" fill="none"/>)}
      <path d="m55 100 42-17 36 4 43-34 34 8 45-28" fill="none" stroke="#e2bb70" strokeWidth="4"/>
      <g transform="translate(103 84)" fill="#f3ddb0" stroke="#7e704f" strokeWidth="2"><path d={pawn}/><circle cy="-11" r="9"/></g>
    </svg></div>;
  if (kind === 'seam') return <div className="game-art variant-art" aria-hidden="true">
    <svg viewBox="0 0 310 144"><rect x="48" y="30" width="214" height="88" rx="4" fill="#544e6e"/>
      {Array.from({ length: 8 }, (_,i) => <rect key={i} x={51+i*26} y="61" width="25" height="26" fill={i%2 ? '#a89caf' : '#796c91'}/>)}
      <path d="M66 74C18 74 20 119 64 122H247C290 122 292 74 247 74m8-6-9 6 9 6" fill="none" stroke="#f6c783" strokeWidth="4"/>
      <path d="M60 64h21l-4-7V42l4-3v-9h-5v5h-3v-5h-5v5h-3v-5h-5v9l4 3v15z" fill="#ede6db"/></svg></div>;
  if (kind === 'impostor') return <div className="game-art variant-art" aria-hidden="true">
    <svg viewBox="0 0 310 144"><ellipse cx="153" cy="117" rx="101" ry="12" fill="#463648" opacity=".6"/>
      <path d="M129 94q25-32 58-19l-7-10m7 10-10 4" fill="none" stroke="#d4ab99" strokeWidth="3" strokeDasharray="5 4"/>
      <g transform="translate(105 76)" fill="#efd4bf" stroke="#69485c" strokeWidth="2"><path d={knight}/></g>
      <g transform="translate(205 64)" fill="#5f4058" stroke="#e8b8b2" strokeWidth="2"><path d={knight}/></g>
    </svg></div>;
  if (kind === 'synchro') return <div className="game-art variant-art" aria-hidden="true">
    <svg viewBox="0 0 310 144">
      <path d="M56 38h198v81H56z" fill="#22252a" stroke="#828b99"/>
      <path d="M73 109h83V58" stroke="#ffb448" strokeWidth="5" fill="none" strokeDasharray="9 3"/>
      <path d="M236 48h-80v51" stroke="#85cce0" strokeWidth="5" fill="none" strokeDasharray="9 3"/>
      <circle cx="156" cy="78" r="13" fill="#f3e5b7" stroke="#af7929" strokeWidth="4"/>
      <path d="m151 73 10 10m0-10-10 10" stroke="#252729" strokeWidth="2"/>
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
