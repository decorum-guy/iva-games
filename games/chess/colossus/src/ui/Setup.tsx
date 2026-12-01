import { useEffect, useState } from 'react';
import { HOMES, UNIT_NAMES, formationClue, huntFormation, pulsarStyle, styleDescription, validDraft, bossDifficulties, BASE_DECK, BOSSES, HUNT_BOSSES, CAMPAIGN_BOSSES, CARD_LIST, DIFFICULTIES, STARTER_CARDS, validateDeck } from '../core';
import type { HuntBossId, CardId, CreateOptions, Difficulty, Language } from '../core';
import { copy } from './i18n';
import { Bestiary } from './Bestiary';
import type { SaveNotice } from './localSaves';
import { Card } from './Card';
import { BossIcon, PieceIcon } from './PieceIcon';
import { Modal } from './Modal';
import './setup-menu.css';
import type { ResultRecord } from './records';

export interface SetupProps {
  lang: Language;
  initial: CreateOptions;
  records: ResultRecord[];
  tutorialDone: boolean;
  hasSave: boolean;
  hasPractice: boolean;
  saveFinished: boolean;
  hasUnfinishedLocalSave: boolean;
  practiceFinished: boolean;
  reducedMotion?: boolean;
  onContinue: (practice: boolean) => void;
  saveNotices: { normal: SaveNotice; practice: SaveNotice };
  onDownloadSave: (practice: boolean) => void;
  onStart: (options: CreateOptions, network: boolean) => void;
  onTutorial: () => void;
  onJoin: (link: string, name: string) => void;
  busy: boolean;
  error: string;
}

const modeDescriptions = {
  ru: {
    hunt: 'Один бой с выбранным боссом.',
    campaign: 'Поход против Регента, Шпиля и Архивариуса с передышками у костра.',
    coop: 'Управляйте одной армией вдвоём, по очереди.',
    practice: 'Свободная тренировка с подсказками и редактором поля.',
  },
  en: {
    hunt: 'A single battle against your chosen boss.',
    campaign: 'Face the Regent, Spire and Archivist, with camp stops along the way.',
    coop: 'Share an army and take turns with another commander.',
    practice: 'Train freely with hints and a board editor.',
  },
};

export function Setup(p: SetupProps) {
  const c = copy[p.lang];
  const [boss, setBoss] = useState<HuntBossId>(p.initial.boss ?? 'regent');
  const [preferredDifficulty, setDifficulty] = useState<Difficulty>(p.initial.difficulty ?? 'knight');
  const [mode, setMode] = useState<'hunt' | 'campaign' | 'practice' | 'coop'>(p.initial.coop ? 'coop' : p.initial.mode ?? 'hunt');
  const [drafts, setDrafts] = useState<Partial<Record<Difficulty, string[]>>>(() => {
    const level = p.initial.difficulty ?? 'veteran';
    return p.initial.boss === 'pulsar' && validDraft(p.initial.formation, level) ? { [level]: p.initial.formation } : {};
  });
  const [network, setNetwork] = useState(false);
  const [deck, setDeck] = useState<CardId[]>(p.initial.deck ?? BASE_DECK);
  const [cards, setCards] = useState(p.initial.bossCards ?? true);
  const [deckOpen, setDeckOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [coopCampaign, setCoopCampaign] = useState(false);
  const [bestiary, setBestiary] = useState<HuntBossId | null>(null);
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  useEffect(() => {
    // A native select may keep :focus-visible after a pointer selection. Track
    // modality without blurring the field or interrupting keyboard navigation.
    const pointer = () => setKeyboardFocus(false);
    const keyboard = (event: KeyboardEvent) => {
      if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key)) setKeyboardFocus(true);
    };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
    };
  }, []);

  const campaign = mode === 'campaign' || mode === 'coop' && coopCampaign;
  const levels = bossDifficulties(campaign ? CAMPAIGN_BOSSES[0] : boss);
  const difficulty = levels.includes(preferredDifficulty) ? preferredDifficulty : levels[0];
  const hunt = mode === 'hunt' || (mode === 'coop' && !coopCampaign);
  const drafting = hunt && boss === 'pulsar';
  const formation = drafting ? drafts[difficulty] ?? huntFormation(boss, difficulty) : huntFormation(boss, difficulty);
  const selectedHomes = HOMES.filter(([id]) => formation.includes(id));
  const usableDraft = !drafting || validDraft(formation, difficulty);
  const ru = p.lang === 'ru';
  const option: CreateOptions = {
    ...(drafting ? { formation } : {}),
    boss: campaign ? CAMPAIGN_BOSSES[0] : boss,
    difficulty,
    mode: mode === 'coop' ? (coopCampaign ? 'campaign' : 'hunt') : mode,
    coop: mode === 'coop', deck, bossCards: cards,
  };
  const valid = validateDeck(deck).length === 0;
  const saveNotice = mode === 'practice' ? p.saveNotices.practice : p.saveNotices.normal;
  const chosen = BOSSES[option.boss ?? boss];
  const startLabel = p.busy ? c.pending : mode === 'coop' && network ? c.createRoom : {
    hunt: p.lang === 'ru' ? 'Начать партию' : 'Start game',
    campaign: p.lang === 'ru' ? 'Начать поход' : 'Begin campaign',
    practice: p.lang === 'ru' ? 'Открыть практику' : 'Open practice',
    coop: p.lang === 'ru' ? 'Начать вдвоём' : 'Play together',
  }[mode];

  const hasCurrent = mode === 'practice' ? p.hasPractice : p.hasSave;
  const canContinue = hasCurrent && !(mode === 'practice' ? p.practiceFinished : p.saveFinished);
  const begin = () => { if ((mode === 'practice' ? canContinue : p.hasUnfinishedLocalSave) && !(mode === 'coop' && network)) setReplaceOpen(true); else p.onStart(option, mode === 'coop' && network); };

  return <section className="setup-screen" data-focus-modality={keyboardFocus ? 'keyboard' : 'pointer'}>
    <div className="setup-scroll">
    <div className="setup-world">
      <div className="reliquary-ring" aria-hidden="true" />
      <BossIcon id={chosen.id} className="setup-monument" />

      <div className="setup-boss-name">
        <h1>{chosen.name[p.lang]}</h1><p>{chosen.description[p.lang]}</p>
        <div className="boss-vitals">
          <span>⬡ {Math.ceil(chosen.armor * DIFFICULTIES[difficulty].numerator / DIFFICULTIES[difficulty].denominator)} {c.armour.toLowerCase()}</span>
          <span>♥ {Math.ceil(chosen.hp * DIFFICULTIES[difficulty].numerator / DIFFICULTIES[difficulty].denominator)} HP</span>
        </div>
        <button type="button" className="bestiary-button" onClick={() => setBestiary(chosen.id as HuntBossId)}>{c.bestiary}</button>
      </div>
      <div className="boss-choices" role="group" aria-label={p.lang === 'ru' ? 'Противник' : 'Opponent'}>
        {HUNT_BOSSES.map(id => BOSSES[id]).map(b => <button
          type="button" key={b.id} className={chosen.id === b.id ? 'active' : ''} disabled={campaign}
          onClick={() => setBoss(b.id as HuntBossId)} aria-pressed={chosen.id === b.id}
        >
          <BossIcon id={b.id} /><span>{b.name[p.lang]}</span>
          {chosen.id === b.id && <span className="selection-check" aria-hidden="true">✓</span>}
        </button>)}
      </div>
    </div>
    <div className="setup-controls">
      <header className="setup-heading">
        <h2>{p.lang === 'ru' ? 'Новая партия' : 'New game'}</h2>
        {mode !== 'hunt' && <p className="setup-current-mode">{c[mode]} · {modeDescriptions[p.lang][mode]}</p>}
      </header>
      <div className="difficulty-field">
        <label className="field-label" htmlFor="colossus-difficulty">{c.difficulty}</label>
        <select id="colossus-difficulty" className="difficulty-select" value={difficulty} aria-describedby="colossus-difficulty-description" onChange={event => setDifficulty(event.target.value as Difficulty)}>
          {levels.map(id => <option value={id} key={id}>{DIFFICULTIES[id].name[p.lang]}</option>)}
        </select>
        <p className="difficulty-explainer" id="colossus-difficulty-description">
          {p.lang === 'ru'
            ? `Команд за раунд — ${DIFFICULTIES[difficulty].commands}. Босс отдыхает после третьей атаки.`
            : `${DIFFICULTIES[difficulty].commands} commands per round. The boss rests after its third attack.`}
        </p>
      </div>
      <details className="setup-more">
        <summary>{p.lang === 'ru' ? 'Другие режимы и колода' : 'More modes and deck'}</summary>
      <fieldset className="setup-mode">
        <legend>{c.mode}</legend>
        <div className="mode-tabs">
          {(['hunt', 'campaign', 'coop', 'practice'] as const).map(m => <button
            type="button" key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)} aria-pressed={mode === m}
          ><span>{c[m]}</span><span className="mode-check" aria-hidden="true">{mode === m ? '✓' : ''}</span></button>)}
        </div>
        <p className="mode-description">{modeDescriptions[p.lang][mode]}</p>
      </fieldset>
      {mode === 'coop' && <div className="coop-choice">
        <div className="segmented" role="group" aria-label={c.coop}>
          <button type="button" className={!network ? 'active' : ''} aria-pressed={!network} onClick={() => setNetwork(false)}>{c.localCoop}</button>
          <button type="button" className={network ? 'active' : ''} aria-pressed={network} onClick={() => setNetwork(true)}>{c.online}</button>
        </div>
        <label className="check-row"><input type="checkbox" checked={coopCampaign} onChange={event => setCoopCampaign(event.target.checked)} />{c.campaign}</label>
      </div>}
      <div className="setup-extras">
        <label className="check-row boss-cards-option">
          <input type="checkbox" checked={cards} onChange={event => setCards(event.target.checked)} />
          <span><b>{c.bossCards}</b><small>{c.bossCardRule}</small></span>
        </label>
        <button type="button" className="deck-button" onClick={() => setDeckOpen(true)}>
          <span className="deck-fan" aria-hidden="true"><i className="common" /><i className="rare" /><i className="epic" /><i className="legendary" /></span>
          <span className="deck-button-copy"><b>{c.deck}</b><small>{deck.length}/12 · {c.collection}</small></span>
          <svg className="deck-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" /></svg>
        </button>
      </div>
      </details>
      {hunt && <details className="hunt-formation" key={boss}>
        <summary>{drafting ? (ru ? 'Выставить отряд' : 'Deploy squad') : (ru ? 'Стартовый отряд' : 'Starting squad')} · {formation.length}</summary>
        <p>{formationClue[boss][p.lang]}</p>
        {drafting ? <>
          <p>{ru ? 'Король на e1. Выбери' : 'The king starts on e1. Select'} {difficulty === 'abyss' ? (ru ? '2–3 фигуры и 1 пешку.' : '2–3 pieces and 1 pawn.') : (ru ? '2–4 фигуры и 1–2 пешки.' : '2–4 pieces and 1–2 pawns.')}</p>
          <div className="deployment-board" role="group" aria-label={ru ? 'Стартовые клетки' : 'Starting squares'}>
            {[...Array.from({ length: 8 }, (_, i) => i + 8), ...Array.from({ length: 8 }, (_, i) => i)].map(square => {
              const home = HOMES.find(h => h[2] === square);
              if (!home) return <span key={square} aria-hidden="true"/>;
              const [id, type] = home, selected = formation.includes(id);
              const coord = String.fromCharCode(97 + square % 8) + (square < 8 ? '1' : '2');
              return <button type="button" key={square} disabled={type === 'K'} aria-pressed={selected}
                aria-label={UNIT_NAMES[type][p.lang] + ' ' + coord} title={UNIT_NAMES[type][p.lang] + ' ' + coord}
                onClick={() => setDrafts({ ...drafts, [difficulty]: selected ? formation.filter(x => x !== id) : [...formation, id] })}>
                <PieceIcon kind={type}/><small>{coord}{selected ? ' ✓' : ''}</small>
              </button>;
            })}
          </div>
          <p role="status">{usableDraft ? styleDescription[pulsarStyle(formation)][p.lang] : ru ? 'Измени число выбранных фигур и пешек, чтобы начать.' : 'Adjust the selected pieces and pawns to start.'}</p>
        </> : <div className="formation-preview">{selectedHomes.map(([id,type,square]) => <span key={id}><PieceIcon kind={type}/>{UNIT_NAMES[type][p.lang]} {String.fromCharCode(97 + square % 8)}{1 + Math.floor(square / 8)}</span>)}</div>}
      </details>}
      {!valid && <p className="error-text">{c.deckError}</p>}
      {p.error && <p className="error-text" role="alert">{p.error}</p>}
      {(saveNotice.damaged || saveNotice.archived) && <div className="save-notice">
        <p role={saveNotice.damaged ? 'alert' : 'status'}>{saveNotice.damaged ? c.invalidSave : c.recoveredSave}</p>
        <button type="button" className="secondary-button" onClick={() => p.onDownloadSave(mode === 'practice')}>{c.downloadSave}</button>
      </div>}
      <button type="button" className="tutorial-invitation" aria-label={p.lang === 'ru' ? 'Обучение' : 'Tutorial'} onClick={p.onTutorial}>
        <span className="training-emblem" aria-hidden="true">◇</span>
        <span><b>{p.lang === 'ru' ? 'Обучение' : 'Tutorial'}</b><small>{p.lang === 'ru' ? 'Смотритель · короткий учебный бой' : 'The Warden · a short guided battle'}</small></span>
      </button>
      {hasCurrent && !canContinue && <button type="button" className="secondary-button" onClick={() => p.onContinue(mode === 'practice')}>{p.lang === 'ru' ? 'Последний результат' : 'Last result'}</button>}
      <div className="setup-links"><button type="button" data-testid="mode-friend" onClick={() => setFriendsOpen(true)}>{p.lang === 'ru' ? 'С другом' : 'With a friend'}</button></div>
    </div>
    </div>
      <div className="start-actions">
        {canContinue && <button type="button" className="primary-button" disabled={p.busy} onClick={() => p.onContinue(mode === 'practice')}>{c.continue}</button>}
        <button type="button" data-testid="start-game" className={canContinue ? 'secondary-button' : 'primary-button'} disabled={!valid || !usableDraft || p.busy} onClick={begin}>{canContinue ? (p.lang === 'ru' ? 'Новая партия' : 'New game') : startLabel}</button>
      </div>
    {bestiary && <Bestiary language={p.lang} difficulty={difficulty} records={p.records} initialBoss={bestiary} onClose={() => setBestiary(null)} reducedMotion={p.reducedMotion} />}
    {deckOpen && <Modal title={c.deck} onClose={() => setDeckOpen(false)} className="collection-modal">
      <p>{c.deckHint}</p><div className="collection-counter">{c.chosenDeck}: <b>{deck.length}/12</b></div>
      <div className="card-collection">{CARD_LIST.map(card => <Card
        card={card} lang={p.lang} key={card.id} selected={deck.includes(card.id)}
        onClick={() => {
          if (STARTER_CARDS.includes(card.id)) return;
          setDeck(old => old.includes(card.id) ? old.filter(x => x !== card.id) : [...old, card.id]);
        }}
      >{STARTER_CARDS.includes(card.id) && <span className="card-status">{c.mandatory}</span>}</Card>)}</div>
      <button type="button" className="primary-button" onClick={() => setDeckOpen(false)} disabled={!valid}>{c.apply}</button>
    </Modal>}
    {friendsOpen && <Modal title={p.lang === 'ru' ? 'С другом' : 'With a friend'} onClose={() => setFriendsOpen(false)}>
      <div className="friend-options">
        <button type="button" className="secondary-button" onClick={() => { setMode('coop'); setNetwork(false); setFriendsOpen(false); }}>{p.lang === 'ru' ? 'На одном устройстве' : 'On one device'}</button>
        <button type="button" className="secondary-button" onClick={() => { setMode('coop'); setNetwork(true); setFriendsOpen(false); }}>{p.lang === 'ru' ? 'По сети' : 'Online'}</button>
        <button type="button" className="secondary-button" onClick={() => { setFriendsOpen(false); setJoinOpen(true); }}>{c.joinRoom}</button>
      </div>
    </Modal>}
    {replaceOpen && <Modal title={p.lang === 'ru' ? 'Начать новую партию?' : 'Start a new game?'} onClose={() => setReplaceOpen(false)}>
      <p>{p.lang === 'ru' ? 'Незаконченная партия в этом режиме будет заменена.' : 'The unfinished game in this mode will be replaced.'}</p>
      <div className="friend-options"><button type="button" className="secondary-button" onClick={() => setReplaceOpen(false)}>{p.lang === 'ru' ? 'Отмена' : 'Cancel'}</button><button type="button" className="primary-button" onClick={() => { setReplaceOpen(false); p.onStart(option, mode === 'coop' && network); }}>{p.lang === 'ru' ? 'Начать новую' : 'Start new game'}</button></div>
    </Modal>}
    {joinOpen && <Modal title={c.joinRoom} onClose={() => setJoinOpen(false)}>
      <label className="field-label">{c.name}<input value={name} onChange={event => setName(event.target.value)} maxLength={32} autoComplete="nickname" /></label>
      <label className="field-label">{c.pasteLink}<input value={link} onChange={event => setLink(event.target.value)} autoComplete="off" /></label>
      <button type="button" className="primary-button" disabled={!link.trim() || p.busy} onClick={() => p.onJoin(link, name.trim() || (p.lang === 'ru' ? 'Командир' : 'Commander'))}>{c.joinRoom}</button>
      {p.error && <p className="error-text">{p.error}</p>}
    </Modal>}
  </section>;
}
