import { lazy, Suspense, useState } from 'react';
import { advance, aim, coord, danger, forms, limit, moves, ready, secured, remainingMark, roller } from './rules';
import type { Role, State } from './rules';
import { chapterNames, evidence, goal, tr } from './text';
import type { Lang } from './text';
import { Icon } from './Icons';
import thumbprint from './art/thumbprint.webp';
const Pieces = lazy(() => import('./Pieces'));

interface Props {
  state: State;
  before: State | null;
  resolving: 'travel' | 'strike' | null;
  lang: Lang;
  still: boolean;
  locked: boolean;
  sandbox: boolean;
  play: (who: Role, to: number, tool: boolean) => void;
}
export default function Board({ state, before, resolving, lang, still, locked, sandbox, play }: Props) {
  const s = resolving === 'travel' && before ? before : state;
  const [coordinates, showCoordinates] = useState(false);
  const [armed, arm] = useState(false),
    [preview, setPreview] = useState<number | null>(null);
  const [role, setRole] = useState<Role>('ruta'),
    [models, modelsVisible] = useState(false),
    [notice, setNotice] = useState('');
  const t = (ru: string, en: string) => (lang === 'ru' ? ru : en),
    f = forms[s.chapter],
    choices = moves(s, role, armed),
    threatState = before ?? s,
    dangerCells = danger(threatState, resolving === 'strike' ? state.blocks : threatState.blocks),
    roll = roller(threatState);
  const regular = moves(s, role);
  const usesTool = (n: number) => armed && (s.tool === 'pad' || !regular.includes(n));
  const predicted =
    !locked && preview !== null && choices.includes(preview)
      ? advance(s, { type: 'turn', role, to: preview, tool: usesTool(preview) })
      : null;
  const injuredRoles = (['ruta', 'lev'] as Role[]).filter((w) => {
    const at = state.pieces[w];
    return at !== null && (dangerCells.has(at) || roll.includes(at));
  });
  function select(who: Role) {
    // Choosing the next operator is safe while the previous piece is landing.
    setRole(who);
    setNotice('');
    arm(false);
  }
  const roleName = (who: Role) => (who === 'ruta' ? t('Рута', 'Ruta') : t('Лев', 'Lev'));
  function squareInfo(n: number) {
    const who: Role | null = s.pieces.ruta === n ? 'ruta' : s.pieces.lev === n ? 'lev' : null;
    const mark = remainingMark(s, n),
      block = s.blocks.find((b) => b.at === n),
      wall = f.stops.includes(n);
    const label = who
      ? roleName(who)
      : mark
        ? tr(lang, evidence[mark])
        : block
          ? t('Клякса', 'Blot') + ' ' + aim(threatState, block)
          : wall
            ? t('Переборка', 'Divider')
            : n === f.press
              ? t('Пресс', 'Press')
              : n === f.treadle
                ? t('Педаль', 'Treadle')
                : '';
    return { who, mark, block, wall, label } as const;
  }
  function tap(n: number) {
    if (locked) return;
    const { who, mark, label } = squareInfo(n);
    if (who) {
      select(who);
      return;
    }
    if (choices.includes(n)) {
      setNotice('');
      setPreview(null);
      play(role, n, usesTool(n));
      arm(false);
      return;
    }
    setNotice(
      (label ? label + '. ' : '') +
        (mark
          ? t('Сюда нужно прийти фигурой.', 'Land here with a piece.')
          : t('Сюда нет хода выбранной фигурой.', 'The selected piece cannot reach this square.')),
    );
  }
  const last = s.last;
  const harm =
    last?.hit === 2
      ? t('Краска задела Руту и Льва. −2 листа.', 'Ink hit Ruta and Lev. −2 sheets.')
      : t('Удар краски. −1 лист.', 'Ink strike. −1 sheet.');
  const task = s.chapter !== 0 || coordinates ? tr(lang, goal(s))
    : !s.found.length ? t('На краю формы отпечаток Ады. Подберите его Рутой.', 'Move Ruta to Ada’s thumbprint at the edge of the form.')
    : !secured(s) ? t('Клякса заклинила пресс. Поставьте Руту на кляксу.', 'A blot has jammed the press. Land on it with Ruta.')
    : t('Отнесите отпечаток к золотому прессу.', 'Carry the thumbprint to the gold press.');
  const coordinateSwitch = s.chapter === 0 && (
    <button className="pf-coordinate" type="button" aria-pressed={coordinates}
      onClick={() => showCoordinates(!coordinates)}>
      {coordinates ? t('Скрыть координаты', 'Hide coordinates') : t('Где искать?', 'Show coordinates')}
    </button>
  );
  const feedback =
    notice ||
    (last?.hit
      ? harm
      : last?.mark
        ? tr(lang, evidence[last.mark]) + ' · ' + t('в наборе', 'in the form')
        : last?.lifted
          ? t('Клякса снята. Эта линия чиста.', 'Blot lifted. That line is clear.')
          : '');
  return (
    <section className="pf-battle">
      <div className="pf-mobile-task">
        <span>{tr(lang, chapterNames[s.chapter])}</span>
        {task} {coordinateSwitch}
        {last?.hit && !resolving ? <b className="pf-mobile-hit">{harm}</b> : null}
      </div>
      <div className="pf-table">
        <div className="pf-bed-head">
          <span>{t('Наборная рама', 'Composing frame')}</span>
          <span>{['I', 'II', 'III'][s.chapter]} / III</span>
        </div>
        <div className="pf-bed">
          <div className="pf-files" aria-hidden="true">
            {'ABCDE'.split('').map((v) => (
              <span key={v}>{v}</span>
            ))}
          </div>
          <div className="pf-ranks" aria-hidden="true">
            {[5, 4, 3, 2, 1].map((v) => (
              <span key={v}>{v}</span>
            ))}
          </div>
          <div
            className={'pf-grid ' + (models ? 'pf-has-models' : '')}
            aria-busy={locked}
            role="group"
            aria-label={t('Тактическая доска', 'Tactical board')}
          >
            {Array.from({ length: 25 }, (_, n) => {
              const { who, mark, block, wall, label } = squareInfo(n),
                legal = choices.includes(n),
                threat = dangerCells.has(n),
                rolling = roll.includes(n),
                target = !!mark || ((n === f.press || n === f.treadle) && ready(s));
              const struck = resolving === 'strike' && (threat || rolling);
              const classes = [
                'pf-cell',
                n % 2 ? 'pf-dark' : '',
                legal ? 'pf-legal' : '',
                who ? 'pf-occupied' : '',
                who === role ? 'pf-selected' : '',
                target ? 'pf-target' : '',
                preview === n && predicted?.last ? (predicted.last.hit ? 'pf-risk' : 'pf-safe') : '',
                threat ? 'pf-threat' : '',
                rolling ? 'pf-roller' : '',
                struck ? 'pf-struck' : '',
                struck && who ? 'pf-wounded' : '',
                wall ? 'pf-wall' : '',
                block ? 'pf-enemy' : '',
                n === f.press ? 'pf-press' : '',
              ].join(' ');
              return (
                <button
                  type="button"
                  className={classes}
                  key={n}
                  aria-disabled={locked}
                  aria-label={[
                    coord(n),
                    label,
                    legal ? t('можно пойти', 'legal move') : '',
                    threat || rolling ? t('под ударом', 'threatened') : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onClick={() => tap(n)}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setPreview(n);
                  }}
                  onPointerLeave={() => setPreview(null)}
                  onFocus={() => setPreview(n)}
                  onBlur={() => setPreview(null)}
                  onKeyDown={(e) => {
                    const offset = (
                      { ArrowUp: -5, ArrowDown: 5, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>
                    )[e.key];
                    if (offset !== undefined) {
                      e.preventDefault();
                      const next = n + offset;
                      if (
                        next >= 0 &&
                        next < 25 &&
                        (Math.abs(offset) === 5 || Math.floor(n / 5) === Math.floor(next / 5))
                      )
                        e.currentTarget.parentElement
                          ?.querySelector<HTMLButtonElement>('[data-cell="' + next + '"]')
                          ?.focus();
                    }
                  }}
                  data-cell={n}
                >
                  {wall && (
                    <span className="pf-divider">
                      <Icon id="wall" />
                    </span>
                  )}
                  {block && (
                    <span className="pf-blot">
                      <Icon id="block" />
                      <b>{aim(threatState, block)}</b>
                    </span>
                  )}
                  {mark && (
                    <span className="pf-token">
                      {mark === 'thumb' ? (
                        <img className="pf-fingerprint" src={thumbprint} alt="" />
                      ) : (
                        <Icon id={mark} />
                      )}
                    </span>
                  )}
                  {n === f.treadle && (
                    <span className={'pf-pedal ' + (who ? 'pf-held' : '')}>
                      <Icon id="treadle" />
                    </span>
                  )}
                  {rolling && (
                    <span className="pf-roller-mark">
                      <Icon id="roller" />
                    </span>
                  )}
                  {n === f.press && (
                    <span className="pf-handle">
                      <Icon id="press" />
                    </span>
                  )}
                  {who && (
                    <span className="pf-piece">
                      <Icon id={who === 'ruta' ? 'rook' : 'knight'} />
                    </span>
                  )}
                  {legal && <i className="pf-pip" />}
                  {struck && <span className="pf-ink-cut" />}

                  {s.last?.to === n && resolving !== 'travel' && <span key={s.turn} className="pf-landing" />}
                </button>
              );
            })}
            <Suspense fallback={null}>
              <Pieces state={state} moving={!!resolving} still={still} onVisible={modelsVisible} />
            </Suspense>
            {resolving === 'strike' &&
              injuredRoles.map((w) => {
                const at = state.pieces[w]!;
                return (
                  <span
                    key={w}
                    className={'pf-hit-label ' + (state.last?.hit ? '' : 'pf-shielded')}
                    style={{
                      left: ((at % 5) + 0.64) * 20 + '%',
                      top: (Math.floor(at / 5) + 0.18) * 20 + '%',
                    }}
                  >
                    {state.last?.hit ? '−1' : '✓'}
                  </span>
                );
              })}
            {state.phase === 'proof' && resolving === 'strike' && (
              <div
                className="pf-impression"
                style={{ left: (f.press % 5) * 20 + '%', top: Math.floor(f.press / 5) * 20 + '%' }}
              >
                <Icon id="press" />
              </div>
            )}
          </div>
        </div>
        <div className="pf-bed-foot">
          <span>
            {t('Ходов осталось', 'Turns left')} <b>{Math.max(0, limit(s) - s.turn)}</b>
          </span>
          <span>
            <Icon id="paper" /> {t('Листы', 'Sheets')} <b>{s.sheets}</b>
          </span>
        </div>
      </div>
      <aside className="pf-instructions">
        <div className="pf-kicker">
          {sandbox ? t('Учебный оттиск', 'Practice proof') : t('Форма', 'Form') + ' 0' + (s.chapter + 1)}
        </div>
        <h1>{tr(lang, chapterNames[s.chapter])}</h1>
        <p className="pf-objective">
          <Icon id={ready(s) ? 'press' : s.chapter === 0 ? 'thumb' : s.chapter === 1 ? 'laundry' : 'seal'} />
          <span>{task} {coordinateSwitch}</span>
        </p>
        <div className="pf-tools" aria-label={t('Выберите фигуру', 'Select a piece')}>
          {(['ruta', 'lev'] as Role[])
            .filter((w) => s.pieces[w] !== null)
            .map((w) => (
              <button type="button" key={w} aria-pressed={role === w} onClick={() => select(w)}>
                <Icon id={w === 'ruta' ? 'rook' : 'knight'} />
                {roleName(w)}
              </button>
            ))}
        </div>
        <p className="pf-movement">
          {role === 'ruta'
            ? t(
                'Рута ходит как ладья, по прямой. Точки показывают доступные клетки.',
                'Ruta moves in straight lines like a rook. Dots show where she can land.',
              )
            : t(
                'Лев прыгает буквой Г, как конь. Он перескакивает через переборки.',
                'Lev jumps in an L like a knight. He can clear dividers.',
              )}
        </p>
        {s.tool && (
          <button
            className="pf-ability"
            disabled={locked || s.spent}
            aria-pressed={armed}
            onClick={() => {
              if (s.tool === 'bridge') setRole('ruta');
              arm(!armed);
              setNotice('');
            }}
          >
            <Icon id={s.tool} />
            <span>
              <b>{s.tool === 'bridge' ? t('Мостик', 'Type bridge') : t('Промокашка', 'Blotting pad')}</b>
              <small>
                {s.spent
                  ? t('Использовано', 'Used')
                  : s.tool === 'bridge'
                    ? t('Один ход Руты через переборку', 'Cross one divider with Ruta')
                    : t('Защита обеих фигур на ход', 'Shield both pieces for a turn')}
              </small>
            </span>
          </button>
        )}
        <div className="pf-legend">
          {s.chapter === 2 && (
            <span>
              <Icon id="roller" /> {t('Рельс валика ударит всю линию', 'Roller rail strikes the whole line')}
            </span>
          )}
          <span>
            <i /> {t('Удар после хода', 'Strike after your move')}
          </span>
          <span>
            <Icon id="block" /> {t('Возьмите кляксу, чтобы снять удар', 'Capture a blot to stop its strike')}
          </span>
        </div>
        {s.chapter > 0 && (
          <div className="pf-route-note">
            {tr(
              lang,
              s.chapter === 1
                ? [
                    'Лев прыгает. Рута держит. На печать нужны двое.',
                    'Lev leaps. Ruta holds. It takes two to print.',
                  ]
                : [
                    'Валик задевает обе фигуры. Следите за рельсом.',
                    'The roller can hit either piece. Watch its rail.',
                  ],
            )}
          </div>
        )}
        <div className="pf-feedback" role="status">
          {predicted?.last?.hit
            ? t('Краска попадёт на лист. −', 'Ink strike. −') + predicted.last.hit
            : predicted?.last?.lifted ? t('Клякса исчезнет до удара.', 'The blot will lift before it strikes.')
            : predicted?.phase === 'proof' ? t('Этот ход запустит пресс.', 'This move starts the press.')
            : feedback}
        </div>
      </aside>
    </section>
  );
}
