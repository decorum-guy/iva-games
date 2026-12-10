import radioCast from '@chess-2/signal/art/catalogue.webp'
import chimeraCast from '@chess-2/chimera/art/catalogue.webp'
import chorusCast from '@iva-games/chess-match/art/chorus.webp'
import wildcardCast from '@chess-2/wildcard/art/catalogue.webp'
import exchangeCast from '@iva-games/chess-match/art/market.webp'
import loomCast from '@iva-games/chess-match/art/seam.webp'
import theatreCast from '@iva-games/chess-match/art/impostor.webp'
import lanternCast from '@iva-games/chess-match/art/veil.webp'
import clockworkCast from '@iva-games/chess-match/art/synchro.webp'
import crystalCast from '@iva-games/chess-match/art/paradox.webp'
import arcadeCast from '@iva-games/chess-match/art/umbra.webp'
import janusCast from '@iva-games/chess-match/art/two-faced.webp'
import pairedCast from '@iva-games/chess-match/art/doubles.webp'
import borrowedCast from '@iva-games/chess-match/art/borrowed-strike.webp'

const studioPortraits: Readonly<Record<string, string | undefined>> = {
  signal: radioCast,
  chimera: chimeraCast, chorus: chorusCast,
  market: exchangeCast, seam: loomCast, impostor: theatreCast,
  veil: lanternCast, synchro: clockworkCast, paradox: crystalCast, umbra: arcadeCast,
  'two-faced': janusCast, doubles: pairedCast, 'borrowed-strike': borrowedCast,
}

export function ChessVariantArt({ kind }: { kind: string }) {
  const portrait = studioPortraits[kind]
  if (portrait) return <div className="game-art variant-art sculpture-art" aria-hidden="true">
    <img src={portrait} width="864" height="640" alt="" loading="lazy" decoding="async" />
  </div>
  const knight = 'M-19 30h40l-5-9H-12l6-18 18-4 2-18-12-17-4 9-12 8-5 13 12 3-6 17Z';
  if (kind === 'echo') return <div className="game-art variant-art" aria-hidden="true" style={{ background: '#203d32' }}>
    <svg viewBox="0 0 400 190" focusable="false">
      {[110, 82, 54].map(r => <circle key={r} cx="240" cy="93" r={r} stroke="#b89961" opacity=".47" fill="none"/>)}
      {[110, 150, 192].map((x,i) => <g key={x} transform={'translate('+x+' 107) scale(1.65)'} opacity={[.25,.48,1][i]}>
        <path d={knight} fill={i===2?'#e7d8b8':'#203d32'} stroke="#d4ae71" strokeWidth="2"/>
        <circle cx="6" cy="-17" r="2" fill="#604c34"/>
      </g>)}
    </svg>
  </div>;
  if (kind === 'wildcard') return <div className="game-art variant-art" aria-hidden="true" style={{background:'#394c3d',padding:0}}>
    <img src={wildcardCast} alt="" loading="lazy" style={{width:'100%',height:'100%',objectFit:'contain'}}/>
  </div>;
  return null;
}
