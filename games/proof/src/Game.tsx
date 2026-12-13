import { useCallback, useEffect, useRef, useState } from 'react';
import { advance, fresh, practiceEntry, restore } from './rules';
import type { Action, Role, State, Tool } from './rules';
import { chapterNames, evidence, line, name, printed, speakers, tr } from './text';
import type { Lang } from './text';
import Board from './Board';
import { Icon } from './Icons';
import { sound } from './audio';
import press from './art/press.webp';
import courier from './art/courier.webp';
import dawn from './art/dawn.webp';
import foundry from './art/foundry.webp';
import chart from './art/chart.webp';
import thumbprint from './art/thumbprint.webp';
import typecase from './art/typecase.webp';
import './proof.css';

const SAVE = 'iva.proof.campaign.v2',
  ARCHIVE = 'iva.proof.edition.v2',
  PREF = 'iva.proof.settings.v1';
type Run = { log: Action[]; state: State };
type View = 'menu' | 'game' | 'settings' | 'confirm';
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function prefs() {
  let p;
  try {
    p = JSON.parse(read(PREF) ?? '{}') ?? {};
  } catch {
    p = {};
  }
  const lang: Lang =
    p.lang === 'en' || (p.lang !== 'ru' && read('iva.portal.language') === 'en') ? 'en' : 'ru';
  return {
    lang,
    volume: typeof p.volume === 'number' && p.volume >= 0 && p.volume <= 1 ? p.volume : 0.7,
    still: typeof p.still === 'boolean' ? p.still : matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}
const newRun = (): Run => ({ state: fresh(), log: [] });
function Paper({ s, lang }: { s: State; lang: Lang }) {
  const t = (ru: string, en: string) => (lang === 'ru' ? ru : en),
    done = s.phase === 'ending',
    items = done ? s.edition : s.chapter === 2 ? [...s.edition, ...s.found] : s.found;
  const landing = items.includes('laundry')
    ? t('у сходней прачечной', 'at the washhouse gangway')
    : t('у ступеней литейной', 'at the foundry steps');
  const dispatch = items.includes('seal')
    ? t(
        `Катеру предписано вернуться. Забрать людей ${landing}.`,
        `The launch is ordered back. Pick up survivors ${landing}.`,
      )
    : t(
        `Ада оставила на этом листе отпечаток пальца. Ждём катер ${landing}.`,
        `Ada left her thumbprint on this page. Meet us ${landing}.`,
      );
  return (
    <article className={'pf-paper ' + (done ? 'pf-frontpage' : '')}>
      <header>
        <span>{t('Береговая почта', 'The Shore Post')}</span>
        <span>{done ? '04:18' : ['03:21', '03:47', '04:12'][s.chapter]}</span>
      </header>
      <div className="pf-rule" />
      <div className="pf-paper-type">{t('Экстренный выпуск', 'Extra edition')}</div>
      <h2>
        {done
          ? t('Берег жив', 'The shore lives')
          : s.chapter === 0
            ? t('Ада здесь', 'Ada is here')
            : s.chapter === 1
              ? t('Место высадки', 'The landing')
              : s.found.includes('seal')
                ? t('Приказ порта', 'Harbour order')
                : t('Свидетельство', 'A sworn account')}
      </h2>
      {(done || s.chapter === 1) && <img className="pf-edition-art" src={chart} alt="" />}
      <div className={'pf-imprints ' + (s.chapter === 0 && !done ? 'pf-first-imprint' : '')}>
        {items
          .filter((v) => v !== 'ruta' || !items.includes('seal'))
          .map((v) => (
            <span key={v}>
              {v === 'thumb' ? <img className="pf-fingerprint" src={thumbprint} alt="" /> : <Icon id={v} />}
              <small>{tr(lang, evidence[v])}</small>
            </span>
          ))}
      </div>
      <p>{done ? dispatch : tr(lang, printed(s))}</p>
      {s.chapter === 1 && !done && (
        <div className="pf-route-reward">
          {s.found.includes('laundry')
            ? t('+3 хода в последней форме', '+3 turns in the last form')
            : t('+1 лист в последней форме', '+1 sheet in the last form')}
        </div>
      )}
      <footer>
        {done
          ? t('Отпечатано в портовой типографии', 'Printed at the harbour press')
          : t('Контрольный экземпляр', 'Printer’s copy')}
      </footer>
    </article>
  );
}
export default function Game() {
  const [settings, setSettings] = useState(prefs),
    [view, setView] = useState<View>('menu'),
    [back, setBack] = useState<View>('menu');
  const [saved, setSaved] = useState<Run | null>(() => restore(read(SAVE))),
    [run, setRun] = useState<Run>(newRun);
  const [archive, setArchive] = useState<Run | null>(() => {
    const previous = restore(read(ARCHIVE));
    return previous?.state.phase === 'ending' ? previous : null;
  });
  const [practice, setPractice] = useState(false),
    [locked, setLocked] = useState(false),
    [editionOpen, setEditionOpen] = useState(false);
  const [error, setError] = useState(false),
    [before, setBefore] = useState<State | null>(null),
    [resolving, resolve] = useState<'travel' | 'strike' | null>(null);
  const lock = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    heading = useRef<HTMLElement>(null);
  const lang = settings.lang,
    t = (ru: string, en: string) => (lang === 'ru' ? ru : en),
    s = run.state;
  const atWashhouse = s.edition.includes('laundry');
  const landingArt = atWashhouse ? dawn : foundry;
  const art = s.page === 0 ? courier : s.chapter === 1 ? chart : s.chapter === 2 ? typecase : press;
  const persist = useCallback((next: Run) => {
    try {
      const data = JSON.stringify({ v: 2, log: next.log });
      localStorage.setItem(SAVE, data);
      if (next.state.phase === 'ending') {
        localStorage.setItem(ARCHIVE, data);
        setArchive(next);
      }
      setError(false);
    } catch {
      setError(true);
    }
    setSaved(next);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREF, JSON.stringify(settings));
    } catch {
      /* Preferences remain active for this visit. */
    }
    sound.setVolume(settings.volume);
    document.documentElement.lang = lang;
    document.title = tr(lang, name) + ' — Iva Games';
  }, [settings, lang]);
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key !== SAVE) return;
      const next = restore(e.newValue);
      setSaved(next);
      if (!practice && next) setRun(next);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [practice]);
  useEffect(() => {
    const composing = s.phase === 'scene' || s.phase === 'board';
    sound.scene(view === 'game' ? (composing ? 'chapter' + s.chapter : s.phase) : 'quiet');
  }, [view, s.phase, s.chapter]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [view, s.phase, s.chapter, s.page]);
  useEffect(() => {
    const quiet = () => {
      if (document.hidden) sound.suspend();
    };
    document.addEventListener('visibilitychange', quiet);
    return () => {
      clearTimeout(timer.current);
      sound.pause();
      document.removeEventListener('visibilitychange', quiet);
    };
  }, []);
  const menu = () => {
    if (locked) return;
    setView('menu');
    setPractice(false);
    setEditionOpen(false);
  };
  function begin(sandbox = false) {
    setBefore(null);
    resolve(null);
    const next = sandbox ? practiceEntry() : newRun();
    if (!sandbox) persist(next);
    setRun(next);
    setPractice(sandbox);
    setEditionOpen(false);
    setView('game');
    sound.cue('page');
  }
  function resume() {
    if (!saved) return;
    setBefore(null);
    resolve(null);
    setPractice(false);
    setRun(saved);
    setView('game');
    setEditionOpen(false);
    sound.cue('page');
  }
  function keepProof() {
    // A replay of the tutorial must never replace a reader's existing run.
    if (saved) return resume();
    const action: Action = { type: 'next' };
    const next = { state: advance(s, action), log: [...run.log, action] };
    setBefore(null);
    setPractice(false);
    setRun(next);
    persist(next);
    sound.cue('page');
  }
  function act(a: Action) {
    if (lock.current) return;
    const state = advance(s, a);
    if (state === s) return;
    const log = [...run.log];
    if (a.type === 'retry') {
      // Replaying the entry actions restores this form with a fresh sheet stack.
      while (log.length && ['turn', 'retry'].includes(log[log.length - 1].type)) log.pop();
    } else log.push(a);
    const next = { state, log };
    setRun(next);
    if (!practice) persist(next);
    if (a.type === 'turn') {
      lock.current = true;
      setLocked(true);
      setBefore(s);
      resolve('travel');
      sound.cue(state.last?.lifted ? 'lift' : a.role === 'lev' ? 'leap' : 'step');
      timer.current = setTimeout(
        () => {
          resolve('strike');
          if (state.last?.mark) sound.cue('collect');
          if (state.last?.hit) sound.cue('hit');
          if (state.phase === 'proof') sound.cue('print');
          if (state.phase === 'lost') sound.cue('lost');
          timer.current = setTimeout(
            () => {
              lock.current = false;
              setLocked(false);
              setBefore(null);
              resolve(null);
            },
            settings.still ? 95 : state.phase === 'proof' ? 640 : 320,
          );
        },
        settings.still ? 30 : 300,
      );
    } else sound.cue(state.phase === 'ending' ? 'ending' : 'page');
  }
  useEffect(() => {
    // Cache the next printed plate while the player reads the preceding line.
    const imminent =
      view === 'menu'
        ? courier
        : s.phase === 'scene' && s.page === 0
          ? s.chapter === 0
            ? press
            : s.chapter === 1
              ? chart
              : typecase
          : s.chapter === 2 && s.phase === 'board'
            ? landingArt
            : null;
    if (imminent) {
      const plate = new Image();
      plate.src = imminent;
      void plate.decode().catch(() => {});
    }
  }, [s.chapter, s.page, s.phase, view, landingArt]);
  function showSettings() {
    if (locked) return;
    setBack(view);
    setView('settings');
  }
  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (view === 'settings') setView(back);
      else if (view === 'confirm') setView('menu');
      else if (view === 'game') menu();
    }
  };
  const title = tr(lang, name),
    l = line(s);
  return (
    <main
      className={'pf ' + (settings.still ? 'pf-still' : '')}
      ref={heading}
      tabIndex={-1}
      onKeyDown={handleKey}
      onPointerDown={() => sound.unlock()}
      onKeyDownCapture={() => sound.unlock()}
    >
      <header className="pf-mast">
        <div className="pf-brand">
          <span className="pf-printer-mark">
            <Icon id="press" />
          </span>
          <span>{t('Портовая типография', 'Harbour letterpress')}</span>
        </div>
        <nav>
          {view === 'game' && (
            <button disabled={locked} onClick={menu}>
              {t('Меню', 'Menu')}
            </button>
          )}
          {view !== 'settings' && (
            <button disabled={locked} aria-label={t('Настройки', 'Settings')} onClick={showSettings}>
              <Icon id="gear" />
            </button>
          )}
          <a href="/games">
            <Icon id="back" />
            {t('Каталог', 'Catalogue')}
          </a>
        </nav>
      </header>
      {error && (
        <div role="alert" className="pf-alert">
          {t(
            'Браузер не смог записать игру. Этот проход доступен до закрытия страницы.',
            'The browser could not save. This run is available until you close the page.',
          )}
        </div>
      )}
      {view === 'menu' && (
        <section className="pf-title" style={{ backgroundImage: 'url(' + press + ')' }}>
          <div className="pf-title-copy">
            <div className="pf-kicker">{t('Сюжетная тактика', 'A tactical story')}</div>
            <h1>
              {lang === 'ru' ? (
                <>
                  Пробный
                  <br />
                  <em>оттиск</em>
                </>
              ) : (
                <>
                  Proof
                  <br />
                  <em>of Life</em>
                </>
              )}
            </h1>
            <p>
              {t(
                'Катер снимается с якоря. На затопленном берегу остались люди. У вас есть печатный станок.',
                'The launch is weighing anchor. People are still on the flooded shore. You have a printing press.',
              )}
            </p>
            <div className="pf-menu-buttons">
              <button
                className="pf-primary"
                onClick={() => (saved && saved.state.phase !== 'ending' ? resume() : begin())}
              >
                {saved && saved.state.phase !== 'ending'
                  ? t('Продолжить', 'Continue')
                  : t('Новая игра', 'New game')}
                <Icon id="next" />
              </button>
              {saved && (
                <button onClick={() => (saved.state.phase === 'ending' ? resume() : setView('confirm'))}>
                  {saved.state.phase === 'ending'
                    ? t('Последний выпуск', 'Last edition')
                    : t('Новая игра', 'New game')}
                </button>
              )}
              <button onClick={() => begin(true)}>{t('Обучение', 'Tutorial')}</button>
            </div>
          </div>
        </section>
      )}
      {view === 'confirm' && (
        <section className="pf-panel">
          <h1>{t('Начать заново?', 'Start again?')}</h1>
          <p>
            {t(
              'Новый выпуск займёт место текущего прохождения.',
              'The new edition will replace your current run.',
            )}
          </p>
          <div className="pf-menu-buttons">
            <button className="pf-primary" onClick={() => setView('menu')}>
              {t('Сохранить прохождение', 'Keep current run')}
            </button>
            <button onClick={() => begin()}>{t('Начать заново', 'Start again')}</button>
          </div>
        </section>
      )}
      {view === 'settings' && (
        <section className="pf-panel">
          <div className="pf-kicker">{title}</div>
          <h1>{t('Настройки', 'Settings')}</h1>
          <label>
            {t('Язык', 'Language')}
            <select value={lang} onChange={(e) => setSettings({ ...settings, lang: e.target.value as Lang })}>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            {t('Звук', 'Volume')}
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={settings.volume}
              onChange={(e) => setSettings({ ...settings, volume: Number(e.target.value) })}
            />
            <output>{Math.round(settings.volume * 100)}%</output>
          </label>
          <label>
            {t('Сократить движение', 'Reduce motion')}
            <input
              type="checkbox"
              checked={settings.still}
              onChange={(e) => setSettings({ ...settings, still: e.target.checked })}
            />
          </label>
          {archive && (
            <button
              className="pf-archive"
              onClick={() => {
                setRun(archive);
                setPractice(false);
                setEditionOpen(true);
                setView('game');
              }}
            >
              {t('Прочитать последний выпуск', 'Read the last edition')}
              <Icon id="next" />
            </button>
          )}
          <button className="pf-primary" onClick={() => setView(back)}>
            {t('Готово', 'Done')}
            <Icon id="next" />
          </button>
        </section>
      )}
      {view === 'game' && s.phase === 'scene' && (
        <section key={s.chapter + '-' + s.page} className="pf-scene">
          <div className={'pf-scene-image ' + (art === chart || art === typecase ? 'pf-object-art' : '')}>
            <img
              src={art}
              alt={
                art === chart
                  ? t(
                      'На карте два причала. У реки сушится бельё, выше по течению стоят заводские трубы.',
                      'Two landings on the chart. Laundry hangs along the river, and factory chimneys rise upstream.',
                    )
                  : art === typecase
                    ? t(
                        'Литеры с подписями лежат между портовой печатью и листком с отпечатком.',
                        'The two signature sorts lie between the harbour seal and the slip with the thumbprint.',
                      )
                    : ''
              }
            />
            {s.chapter === 0 && s.page === 1 && (
              <figure className="pf-evidence-slip">
                <img
                  src={thumbprint}
                  alt={t(
                    'Большой палец с тонким серповидным шрамом',
                    'A thumbprint with a thin crescent scar',
                  )}
                />
              </figure>
            )}
          </div>
          <div className="pf-dialogue">
            <div className="pf-kicker">
              {t('Форма', 'Form')} 0{s.chapter + 1} · {tr(lang, chapterNames[s.chapter])}
            </div>
            <h1>{tr(lang, speakers[l.who])}</h1>
            <blockquote>{tr(lang, l.words)}</blockquote>
            {s.chapter === 1 && s.page === 1 ? (
              <div className="pf-loadout">
                <p>
                  {t(
                    'Возьмите один инструмент. Он пригодится и в последней форме.',
                    'Choose a tool. You keep it for the last form.',
                  )}
                </p>
                {(['pad', 'bridge'] as Tool[]).map((tool) => (
                  <button key={tool} onClick={() => act({ type: 'learn', tool })}>
                    <Icon id={tool} />
                    <span>
                      <b>{tool === 'pad' ? t('Промокашка', 'Blotting pad') : t('Мостик', 'Type bridge')}</b>
                      <small>
                        {tool === 'pad'
                          ? t(
                              'Раз за форму защитит обе фигуры от удара.',
                              'Shield both pieces for one move per form.',
                            )
                          : t(
                              'Раз за форму Рута пройдёт через переборку.',
                              'Ruta can cross one divider per form.',
                            )}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <button className="pf-primary" onClick={() => act({ type: 'next' })}>
                {tr(lang, l.action)}
                <Icon id="next" />
              </button>
            )}
          </div>
        </section>
      )}
      {view === 'game' && (s.phase === 'board' || !!resolving) && (
        <Board
          key={s.chapter}
          state={s}
          before={before}
          resolving={resolving}
          lang={lang}
          still={settings.still}
          locked={locked}
          sandbox={practice}
          play={(role: Role, to: number, tool: boolean) => act({ type: 'turn', role, to, tool })}
        />
      )}
      {view === 'game' && s.phase === 'lost' && !resolving && (
        <section className="pf-panel pf-loss">
          <Icon id="block" />
          <div className="pf-kicker">{t('Испорченная форма', 'Spoiled form')}</div>
          <h1>
            {s.sheets === 0
              ? t('Краска прошла насквозь', 'The ink bled through')
              : t('Катер снял сходни', 'The gangway is up')}
          </h1>
          <p>
            {s.sheets === 0
              ? t(
                  'Берегите обе фигуры. Кляксу можно снять ходом на её клетку.',
                  'Keep both pieces clear. Capture a blot by landing on it.',
                )
              : t('Попробуйте более короткий путь к прессу.', 'Try a shorter route to the press.')}
          </p>
          <button className="pf-primary" onClick={() => act({ type: 'retry' })}>
            {t('Повторить форму', 'Retry this form')}
            <Icon id="next" />
          </button>
        </section>
      )}
      {view === 'game' && s.phase === 'proof' && !resolving && (
        <section className="pf-proof-scene">
          <Paper s={s} lang={lang} />
          <div className="pf-proof-actions">
            <button className="pf-primary" onClick={() => (practice ? keepProof() : act({ type: 'next' }))}>
              {practice
                ? saved
                  ? saved.state.phase === 'ending' ? t('Открыть последний выпуск', 'Open last edition') : t('Вернуться к своей истории', 'Resume your story')
                  : t('Взять оттиск во вторую форму', 'Carry this print into the second form')
                : s.chapter === 2
                  ? t('Передать лист на катер', 'Send the sheet aboard')
                  : t('Следующая форма', 'Next form')}
              <Icon id="next" />
            </button>
            {practice && <button onClick={menu}>{t('В меню', 'Menu')}</button>}
          </div>
        </section>
      )}
      {view === 'game' && s.phase === 'ending' && (
        <section className="pf-ending">
          {editionOpen ? (
            <Paper s={s} lang={lang} />
          ) : (
            <>
              <img
                src={landingArt}
                alt={atWashhouse
                  ? t('Ада поднимает газету над крышей прачечной.', 'Ada holds the paper above the washhouse roof.')
                  : t('У ступеней литейной Ада протягивает Льву сухую рукавицу.', 'By the foundry steps Ada passes Lev a dry mitten.')}
              />
              <div className="pf-ending-copy">
                <div className="pf-kicker">{t('Рассвет · 05:10', 'Dawn · 05:10')}</div>
                <h1>{t('Обратный рейс', 'The return crossing')}</h1>
                <p>
                  {atWashhouse
                    ? t(
                        'Сходни прачечной прогнулись. Ада села последней, с пачкой ещё тёплых газет под курткой.',
                        'The washhouse gangway bowed. Ada was last aboard, a stack of still-warm papers inside her coat.',
                      )
                    : t(
                        'У литейной катер царапнул борт. Ада подала Льву сухую рукавицу и только потом позволила втащить себя на палубу.',
                        'The hull scraped the foundry steps. Ada handed Lev a dry mitten before she let him pull her aboard.',
                      )}
                </p>
                <p>
                  {s.edition.includes('seal')
                    ? t(
                        'В рейсовой книге капитан записал «По приказу порта». В экземпляре для сестры Лев от руки дописал: «Это Рута».',
                        'In the log the skipper wrote “By order of the harbour.” In his sister’s copy Lev added, by hand, “It was Ruta.”',
                      )
                    : t(
                        'Капитан спросил, кто ответит за рейс. Рута перевернула газету именами вверх. Ада прижала свой палец к отпечатку. Совпал.',
                        'The skipper asked who would answer for the crossing. Ruta turned the names face up. Ada pressed her thumb to the print. A perfect fit.',
                      )}
                </p>
              </div>
            </>
          )}
          <div className="pf-menu-buttons">
            <button className="pf-primary" onClick={() => setEditionOpen(!editionOpen)}>
              {editionOpen
                ? t('К финалу', 'Back to the ending')
                : t('Прочитать свой выпуск', 'Read your edition')}
              <Icon id="next" />
            </button>
            <a href="/games">{t('В каталог', 'Return to catalogue')}</a>
          </div>
        </section>
      )}
    </main>
  );
}
