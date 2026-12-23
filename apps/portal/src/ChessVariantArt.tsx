import acousticCast from '@chess-2/echo/art/catalogue.webp'
import trickyCover from '@chess-2/tricky/art/cover.svg'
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
import diplomatCast from '@chess-2/right-of-passage/art/catalogue.webp'
import fmsCast from '@chess-2/fms/art/catalogue.webp'

const studioPortraits: Readonly<Record<string, string | undefined>> = {
  tricky: trickyCover, fms: fmsCast, echo: acousticCast, signal: radioCast,
  chimera: chimeraCast, chorus: chorusCast,
  market: exchangeCast, seam: loomCast, impostor: theatreCast,
  veil: lanternCast, synchro: clockworkCast, paradox: crystalCast, umbra: arcadeCast,
  'two-faced': janusCast, doubles: pairedCast, 'borrowed-strike': borrowedCast, 'right-of-passage': diplomatCast,
}

export function ChessVariantArt({ kind }: { kind: string }) {
  const portrait = studioPortraits[kind]
  if (portrait) return <div className="game-art variant-art sculpture-art" aria-hidden="true">
    <img src={portrait} width="864" height="640" alt="" loading="lazy" decoding="async" />
  </div>
  if (kind === 'wildcard') return <div className="game-art variant-art" aria-hidden="true" style={{background:'#394c3d',padding:0}}>
    <img src={wildcardCast} alt="" loading="lazy" style={{width:'100%',height:'100%',objectFit:'contain'}}/>
  </div>;
  return null;
}
