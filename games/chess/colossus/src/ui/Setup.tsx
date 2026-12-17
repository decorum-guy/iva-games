import { TutorialEntry } from '@iva-games/chess-guide/tutorial';
import { ChessCollectionLink } from '@iva-games/chess-guide/collection-link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HOMES, UNIT_NAMES, formationClue, huntFormation, builderBudget, bossMaxHealth, builderPressure, builderCost, builderErrors, defaultBuilderDeployment, bossDifficulties, BASE_DECK, ROYAL_DECK, BOSSES, HUNT_BOSSES, CAMPAIGN_BOSSES, CARD_LIST, DIFFICULTIES, STARTER_CARDS, validateDeck } from '../core';
import type { HuntBossId, CardId, CreateOptions, Difficulty, Language } from '../core';
import { copy } from './i18n';
import { Bestiary } from './Bestiary';
import { ArmyBuilder } from './ArmyBuilder';
import type { SaveKind, SaveNotice } from './localSaves';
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
  resumeLesson: boolean;
  hasSave: boolean;
  hasPractice: boolean;
  hasBuilder: boolean;
  builderFinished: boolean;
  saveFinished: boolean;
  hasUnfinishedLocalSave: boolean;
  practiceFinished: boolean;
  reducedMotion?: boolean;
  onContinue: (slot: SaveKind) => void;
  saveNotices: Record<SaveKind, SaveNotice>;
  onDownloadSave: (slot: SaveKind) => void;
  onStart: (options: CreateOptions, network: boolean) => void;
  onTutorial: () => void;
  onJoin: (link: string, name: string) => void;
  busy: boolean;
  error: string;
}

const modeDescriptions = {
  ru: {
    builder: 'Купи фигуры за очки и расставь их перед боем.',
    hunt: 'Один бой с выбранным боссом.',
    campaign: 'Три босса подряд. Между боями — привал у костра.',
    coop: 'Управляйте одной армией вдвоём, по очереди.',
    practice: 'Свободная тренировка с подсказками и редактором поля.',
  },
  en: {
    builder: 'Buy pieces with points and deploy them before battle.',
    hunt: 'A single battle against your chosen boss.',
    campaign: 'Fight three bosses in sequence, with campfires between battles.',
    coop: 'Share an army and take turns with another commander.',
    practice: 'Train freely with hints and a board editor.',
  },
};

const menuModes = ['hunt', 'builder', 'campaign', 'coop', 'practice'] as const;

// Grid items share the same cell so the buttons below keep their position
// across bosses, even after text wraps at a new width or in another language.
function BossCopy({ id, lang, field }: { id: HuntBossId; lang: Language; field: 'name' | 'description' }) {
  return <span className="boss-copy-stack">
    <span>{BOSSES[id][field][lang]}</span>
    {HUNT_BOSSES.filter(boss => boss !== id).map(boss =>
      <span key={boss} className="boss-copy-measure" aria-hidden="true" data-copy={BOSSES[boss][field][lang]} />
    )}
  </span>;
}

export function Setup(p: SetupProps) {
  const c = copy[p.lang];
  const [boss, setBoss] = useState<HuntBossId>(p.initial.boss ?? 'regent');
  const [preferredDifficulty, setDifficulty] = useState<Difficulty>(p.initial.difficulty ?? 'knight');
  const [mode, setMode] = useState<'hunt' | 'campaign' | 'practice' | 'builder' | 'coop'>(p.initial.coop ? 'coop' : p.initial.mode ?? 'hunt');
  const [deployment, setDeployment] = useState(() => p.initial.deployment ?? defaultBuilderDeployment());
  const [assembled, setAssembled] = useState(Boolean(p.initial.deployment));
  const [editing, setEditing] = useState(false);
  const [network, setNetwork] = useState(false);
  const [deck, setDeck] = useState<CardId[]>(p.initial.deck ?? ROYAL_DECK);
  const [cards, setCards] = useState(p.initial.bossCards ?? true);
  const [deckOpen, setDeckOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [coopMode, setCoopMode] = useState<'hunt' | 'campaign' | 'builder'>(p.initial.coop && p.initial.mode !== 'practice' ? p.initial.mode ?? 'hunt' : 'hunt');
  const [bestiary, setBestiary] = useState<HuntBossId | null>(null);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const activeBossButton = useRef<HTMLButtonElement>(null);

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

  const campaign = mode === 'campaign' || mode === 'coop' && coopMode === 'campaign';
  const chosenId = campaign ? CAMPAIGN_BOSSES[0] : boss;
  const levels = bossDifficulties(chosenId);
  const difficulty = levels.includes(preferredDifficulty) ? preferredDifficulty : levels[0];
  const hunt = mode === 'hunt' || (mode === 'coop' && coopMode === 'hunt');
  const building = mode === 'builder' || mode === 'coop' && coopMode === 'builder';
  const formation = huntFormation(boss, difficulty);
  const selectedHomes = HOMES.filter(([id]) => formation.includes(id));
  const usableDraft = !building || assembled && builderErrors(deployment, boss, difficulty).length === 0 && (mode !== 'coop' || deployment.length >= 2);
  const slot = mode === 'practice' ? 'practice' : building ? 'builder' : 'normal';
  const ru = p.lang === 'ru';
  const option: CreateOptions = {
    ...(building ? { deployment } : {}),
    boss: chosenId,
    difficulty,
    mode: mode === 'coop' ? coopMode : mode,
    coop: mode === 'coop', deck, bossCards: cards,
  };
  const valid = validateDeck(deck).length === 0;
  const saveNotice = p.saveNotices[slot];
  const chosen = BOSSES[chosenId];
  useLayoutEffect(() => {
    const button = activeBossButton.current;
    const rail = button?.parentElement;
    if (!button || !rail || rail.scrollWidth <= rail.clientWidth) return;
    const item = button.getBoundingClientRect();
    const bounds = rail.getBoundingClientRect();
    if (item.left < bounds.left) rail.scrollBy({ left: item.left - bounds.left });
    else if (item.right > bounds.right) rail.scrollBy({ left: item.right - bounds.right });
  }, [chosen.id]);
  const extraDamage = building ? builderPressure(chosen.id, difficulty).extraDamage : 0;
  const startLabel = p.busy ? c.pending : mode === 'coop' && network ? c.createRoom : {
    hunt: p.lang === 'ru' ? 'Начать партию' : 'Start game',
    builder: ru ? 'Начать бой' : 'Start battle',
    campaign: p.lang === 'ru' ? 'Начать поход' : 'Begin campaign',
    practice: p.lang === 'ru' ? 'Открыть практику' : 'Open practice',
    coop: p.lang === 'ru' ? 'Начать вдвоём' : 'Play together',
  }[mode];

  const hasCurrent = slot === 'practice' ? p.hasPractice : slot === 'builder' ? p.hasBuilder : p.hasSave;
  const canContinue = hasCurrent && !(slot === 'practice' ? p.practiceFinished : slot === 'builder' ? p.builderFinished : p.saveFinished);
  const begin = () => { if (!usableDraft) { setEditing(true); return; } if ((slot !== 'normal' ? canContinue : p.hasUnfinishedLocalSave) && !(mode === 'coop' && network)) setReplaceOpen(true); else p.onStart(option, mode === 'coop' && network); };

  return <>
  <section className="setup-screen" data-focus-modality={keyboardFocus ? 'keyboard' : 'pointer'}>
    <div className="setup-world">
      <div className="setup-encounter">
        <div className="reliquary-ring" aria-hidden="true" />
        <BossIcon id={chosen.id} className="setup-monument" />

        <div className="setup-boss-name">
          <h1><BossCopy id={chosenId} lang={p.lang} field="name" /></h1>
          <p className="setup-boss-description"><BossCopy id={chosenId} lang={p.lang} field="description" /></p>
          <div className="boss-vitals">
            <span>⬡ {Math.ceil(chosen.armor * DIFFICULTIES[difficulty].numerator / DIFFICULTIES[difficulty].denominator)} {c.armour.toLowerCase()}</span>
            <span>♥ {bossMaxHealth(chosen.id, difficulty, building)} HP</span>
            {extraDamage > 0 && <span>+{extraDamage} {ru ? 'к урону' : 'damage'}</span>}
          </div>
          <button type="button" className="bestiary-button" onClick={() => setBestiary(chosen.id as HuntBossId)}>{c.bestiary}</button>
        </div>
      </div>
      <div className="boss-choices" role="group" aria-label={p.lang === 'ru' ? 'Противник' : 'Opponent'}>
        {HUNT_BOSSES.map(id => BOSSES[id]).map(b => <button
          type="button" key={b.id} ref={chosen.id === b.id ? activeBossButton : undefined} className={chosen.id === b.id ? 'active' : ''} disabled={campaign}
          onClick={() => setBoss(b.id as HuntBossId)} aria-pressed={chosen.id === b.id} title={b.name[p.lang]}
        >
          <BossIcon id={b.id} /><span>{b.name[p.lang]}</span>
          <span className="selection-check" aria-hidden="true">✓</span>
        </button>)}
      </div>
    </div>
    <div className="setup-panel">
    <div className="setup-controls">
      <header className="setup-heading">
        <h2>{p.lang === 'ru' ? 'Новая партия' : 'New game'}</h2>
      </header>
      <div className="setup-fields">
        <label className="field-label" htmlFor="colossus-mode">{c.mode}</label>
        <select className="difficulty-select" id="colossus-mode" aria-describedby="colossus-mode-description" value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
          {menuModes.map(id => <option key={id} value={id}>{c[id]}</option>)}
        </select>
        <label className="field-label" htmlFor="colossus-difficulty">{c.difficulty}</label>
        <select id="colossus-difficulty" className="difficulty-select" value={difficulty} aria-describedby="colossus-difficulty-description" onChange={event => setDifficulty(event.target.value as Difficulty)}>
          {levels.map(id => <option value={id} key={id}>{DIFFICULTIES[id].name[p.lang]}</option>)}
        </select>
        <p className="mode-description" id="colossus-mode-description">{modeDescriptions[p.lang][mode]}</p>
        <p className="difficulty-explainer" id="colossus-difficulty-description">
          {p.lang === 'ru'
            ? `Команд за раунд — ${DIFFICULTIES[difficulty].commands}. Босс отдыхает после третьей атаки.`
            : `${DIFFICULTIES[difficulty].commands} commands per round. The boss rests after its third attack.`}
        </p>
      </div>
      <details className="setup-more">
        <summary>{ru ? 'Настроить режим и колоду' : 'Configure mode and deck'}</summary>
      {mode === 'coop' && <div className="coop-choice">
        <div className="segmented" role="group" aria-label={c.coop}>
          <button type="button" className={!network ? 'active' : ''} aria-pressed={!network} onClick={() => setNetwork(false)}>{c.localCoop}</button>
          <button type="button" className={network ? 'active' : ''} aria-pressed={network} onClick={() => setNetwork(true)}>{c.online}</button>
        </div>
        <label className="field-label">{ru ? 'Тип совместной партии' : 'Co-op game type'}<select value={coopMode} onChange={event => setCoopMode(event.target.value as typeof coopMode)}>
          {(['hunt', 'builder', 'campaign'] as const).map(key => <option key={key} value={key}>{c[key]}</option>)}
        </select></label>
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
        <summary>{ru ? 'Стартовый отряд' : 'Starting squad'} · {formation.length}</summary>
        <p>{formationClue[boss][p.lang]}</p>
        <div className="formation-preview">{selectedHomes.map(([id,type,square]) => <span key={id}><PieceIcon kind={type}/>{UNIT_NAMES[type][p.lang]} {String.fromCharCode(97 + square % 8)}{1 + Math.floor(square / 8)}</span>)}</div>
      </details>}
      {building && <button className="secondary-button builder-entry" type="button" onClick={() => setEditing(true)}>
        <b>{ru ? 'Расставить фигуры' : 'Deploy pieces'}</b><small>{ru ? 'Потрачено очков' : 'Points spent'} · {builderCost(deployment)} / {builderBudget(boss, difficulty)}</small>
      </button>}
      {!valid && <p className="error-text">{c.deckError}</p>}
      {p.error && <p className="error-text" role="alert">{p.error}</p>}
      {(saveNotice.damaged || saveNotice.archived) && <div className="save-notice">
        <p role={saveNotice.damaged ? 'alert' : 'status'}>{saveNotice.damaged ? c.invalidSave : c.recoveredSave}</p>
        <button type="button" className="secondary-button" onClick={() => p.onDownloadSave(slot)}>{c.downloadSave}</button>
      </div>}
      {hasCurrent && !canContinue && <button type="button" className="secondary-button" onClick={() => p.onContinue(slot)}>{p.lang === 'ru' ? 'Последний результат' : 'Last result'}</button>}
      <div className="setup-links">
        <TutorialEntry resume={p.resumeLesson} game="colossus" language={p.lang} className="tutorial-invitation" disabled={p.busy} onStart={p.onTutorial}>{p.resumeLesson ? (ru ? 'Продолжить обучение' : 'Resume tutorial') : ru ? 'Обучение' : 'Tutorial'}</TutorialEntry>
        {!building && <button type="button" data-testid="mode-builder" onClick={() => setMode('builder')}>{c.builder}</button>}
        <button type="button" data-testid="mode-friend" onClick={() => setFriendsOpen(true)}>{ru ? 'С другом' : 'With a friend'}</button>
      </div>
    </div>
      <div className="start-actions">
        <ChessCollectionLink lang={p.lang} />
        {canContinue && <button type="button" className="primary-button" disabled={p.busy} onClick={() => p.onContinue(slot)}>{c.continue}</button>}
        <button type="button" data-testid="start-game" className={canContinue ? 'secondary-button' : 'primary-button'} disabled={!valid || p.busy} onClick={begin}>{!usableDraft ? (ru ? 'Собрать армию' : 'Build army') : canContinue ? (p.lang === 'ru' ? 'Новая партия' : 'New game') : startLabel}</button>
      </div>
    </div>
  </section>
    {editing && <ArmyBuilder boss={boss} difficulty={difficulty} value={deployment} lang={p.lang} coop={mode === 'coop'}
      onApply={pieces => { setDeployment(pieces); setAssembled(true); setEditing(false); }} onClose={() => setEditing(false)} />}
    {bestiary && <Bestiary builder={building} language={p.lang} difficulty={difficulty} records={p.records} initialBoss={bestiary} onClose={() => setBestiary(null)} reducedMotion={p.reducedMotion} />}
    {deckOpen && <Modal title={c.deck} onClose={() => setDeckOpen(false)} className="collection-modal">
      <p>{c.deckHint}</p>
      <div className="segmented">
        <button type="button" onClick={() => setDeck(ROYAL_DECK)}>{ru ? 'Спасение короля' : 'Royal rescue'}</button>
        <button type="button" onClick={() => setDeck(BASE_DECK)}>{ru ? 'Классическая колода' : 'Classic deck'}</button>
      </div><div className="collection-counter">{c.chosenDeck}: <b>{deck.length}/12</b></div>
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
  </>;
}
