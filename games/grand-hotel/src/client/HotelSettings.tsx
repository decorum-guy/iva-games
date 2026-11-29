import { GAMES, STANDARD_PLAYLIST } from '../catalog';
import type { HotelSettings, Locale } from '../types';
import './hotel.css';
export function HotelSettingsFields({
  value,
  onChange,
  locale = 'ru',
}: {
  value: HotelSettings;
  onChange: (v: HotelSettings) => void;
  locale?: Locale;
}) {
  const t = (ru: string, en: string) => (locale === 'ru' ? ru : en);
  const total = value.playlist.reduce((n, p) => n + p.rounds, 0);
  const seconds = value.playlist.reduce(
    (n, p) => n + p.rounds * GAMES.find((g) => g.id === p.gameId)!.seconds,
    0
  );
  return (
    <div className="hotel-settings-fields">
      <div className="hotel-segment" role="group" aria-label={t('Программа', 'Programme')}>
        <button
          type="button"
          className={value.mode === 'standard' ? 'active' : ''}
          aria-pressed={value.mode === 'standard'}
          onClick={() =>
            onChange({
              mode: 'standard',
              playlist: structuredClone(STANDARD_PLAYLIST),
              shuffle: false,
            })
          }
        >
          {t('До утра', 'Until morning')}
        </button>
        <button
          type="button"
          className={value.mode === 'custom' ? 'active' : ''}
          aria-pressed={value.mode === 'custom'}
          onClick={() => onChange({ ...value, mode: 'custom' })}
        >
          {t('Своя программа', 'Custom programme')}
        </button>
      </div>
      <p>
        {value.mode === 'standard'
          ? t(
              'Все 12 испытаний. Короткие — по три раунда, длинные — по два.',
              'All 12 trials. Three rounds for short games, two for long ones.'
            )
          : t(
              'Отметьте испытания и выберите число раундов. Меняйте порядок кнопками выше и ниже.',
              'Choose games and rounds. Reorder them with the earlier and later buttons.'
            )}
      </p>
      {value.mode === 'custom' && (
        <>
          <div className="hotel-preset-row">
            <button
              type="button"
              onClick={() =>
                onChange({
                  mode: 'custom',
                  playlist: GAMES.filter((g) =>
                    [
                      'ricochet',
                      'prompter',
                      'billiards',
                      'silent-cinema',
                      'chandeliers',
                      'banquet',
                    ].includes(g.id)
                  ).map((g) => ({ gameId: g.id, rounds: 1 })),
                  shuffle: false,
                })
              }
            >
              {t('Короткий вечер', 'Short evening')}
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  mode: 'custom',
                  playlist: GAMES.filter((g) => g.cooperative).map((g) => ({
                    gameId: g.id,
                    rounds: 2,
                  })),
                  shuffle: false,
                })
              }
            >
              {t('Только вместе', 'Co-op only')}
            </button>
          </div>
          <div className="hotel-programme-list">
            {[
              ...value.playlist.map((p) => GAMES.find((g) => g.id === p.gameId)!),
              ...GAMES.filter((g) => !value.playlist.some((p) => p.gameId === g.id)),
            ].map((g) => {
              const entry = value.playlist.find((p) => p.gameId === g.id),
                idx = value.playlist.findIndex((p) => p.gameId === g.id);
              return (
                <div key={g.id} className={`hotel-programme-row ${entry ? 'chosen' : ''}`}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!entry}
                      onChange={() =>
                        onChange({
                          ...value,
                          playlist: entry
                            ? value.playlist.filter((p) => p.gameId !== g.id)
                            : [...value.playlist, { gameId: g.id, rounds: g.rounds }],
                        })
                      }
                    />
                    <span>
                      {g.name[locale]}
                      <small>
                        {g.seconds}
                        {t(' сек', ' sec')} ·{' '}
                        {g.cooperative ? t('вместе', 'co-op') : g.skill[locale]}
                      </small>
                    </span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    disabled={!entry}
                    aria-label={`${t('Раунды', 'Rounds')}: ${g.name[locale]}`}
                    value={entry?.rounds || 1}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        playlist: value.playlist.map((p) =>
                          p.gameId === g.id
                            ? {
                                ...p,
                                rounds: Math.max(
                                  1,
                                  Math.min(10, Math.trunc(Number(e.target.value)) || 1)
                                ),
                              }
                            : p
                        ),
                      })
                    }
                  />
                  {entry && (
                    <div className="hotel-order">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`${t('Раньше', 'Earlier')}: ${g.name[locale]}`}
                        onClick={() => {
                          const p = [...value.playlist];
                          [p[idx - 1], p[idx]] = [p[idx], p[idx - 1]];
                          onChange({ ...value, playlist: p });
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === value.playlist.length - 1}
                        aria-label={`${t('Позже', 'Later')}: ${g.name[locale]}`}
                        onClick={() => {
                          const p = [...value.playlist];
                          [p[idx + 1], p[idx]] = [p[idx], p[idx + 1]];
                          onChange({ ...value, playlist: p });
                        }}
                      >
                        ↓
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <label className="hotel-check">
            <input
              type="checkbox"
              checked={value.shuffle}
              onChange={(e) => onChange({ ...value, shuffle: e.target.checked })}
            />
            {t('Перемешать испытания при старте', 'Shuffle trials at the start')}
          </label>
        </>
      )}
      <p className="hotel-programme-total">
        {value.playlist.length} {t('испытаний', 'trials')} · {total} {t('раунда', 'rounds')} · ≈
        {Math.ceil(seconds / 60 + value.playlist.length * 0.4)}{' '}
        {t('минут с переходами', 'minutes including transitions')}
      </p>
      {!total && (
        <p role="alert">{t('Выберите хотя бы одно испытание.', 'Choose at least one trial.')}</p>
      )}
    </div>
  );
}
