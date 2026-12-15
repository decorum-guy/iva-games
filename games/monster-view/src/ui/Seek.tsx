import type { Translate } from './Hud'
import { playback } from './clock'
import { windows } from '../core/play'

type Film = ReturnType<typeof playback>

// Only public replays have transport controls. A scrub pauses on the
// selected frame, so arrow keys can inspect either side of a contact.
export function Seek({ film, time, play, t }: {
  film: Film; time: number; play: (film: Film) => void; t: Translate
}) {
  const { rate, trip, paused } = film
  const done = time >= windows.show
  return <div className="mv-seek">
    <button type="button" data-do="pause" disabled={done}
      aria-label={paused ? t('Продолжить повтор','Resume replay') : t('Пауза','Pause')}
      onClick={() => play(playback(trip, rate, time, !paused))}>
      {paused || done ? '▶' : 'Ⅱ'}
    </button>
    <input type="range" min="0" max={windows.show} step="10" value={Math.floor(time/10)*10}
      aria-label={t('Время повтора','Replay time')}
      aria-valuetext={(time/1000).toFixed(2) + t(' с',' s')}
      onChange={e => play(playback(trip, rate, e.currentTarget.valueAsNumber, true))}/>
  </div>
}
