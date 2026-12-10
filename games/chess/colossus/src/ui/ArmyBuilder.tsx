import { useRef, useState } from 'react';
import { builderBudget, builderPressure, bossMaxHealth, BUILDER_MAX_PURCHASES, BUILDER_CAPS, BUILDER_PRICES, BOSSES, DIFFICULTIES, UNIT_NAMES,
  bossCells, builderCanPlace, builderCost, builderErrors, builderPulsarStyle, styleDescription, squareName } from '../core';
import type { DeploymentPiece, Difficulty, HuntBossId, Language, UnitType } from '../core';
import { nextBoardSquare } from './boardHelpers';
import { Modal } from './Modal';
import { BossIcon, PieceIcon } from './PieceIcon';
import './army-builder.css';

const shop = ['Q', 'R', 'B', 'N', 'P'] as const;
type Selection = { buy: UnitType } | { from: number } | null;
const errors = {
  army: ['Проверь состав армии.', 'Check the army composition.'],
  king: ['На поле нужен один король.', 'Place exactly one king.'],
  empty: ['Второму командиру нужна хотя бы одна купленная фигура.', 'Buy at least one piece for the second commander.'],
  occupied: ['Освободи клетки, занятые боссом.', 'Clear the squares occupied by the boss.'],
  zone: ['Проверь допустимые ряды для фигур.', 'Check the starting ranks of your pieces.'],
  square: ['Выбери клетку на доске.', 'Select a square on the board.'],
  cap: ['Превышен лимит фигур одного типа.', 'A piece limit has been exceeded.'],
  budget: ['Убери фигуру, чтобы уложиться в бюджет.', 'Remove a piece to stay within budget.'],
};
export function ArmyBuilder({ boss, difficulty, value, lang, coop, onApply, onClose }: {
  boss: HuntBossId; difficulty: Difficulty; value: DeploymentPiece[]; lang: Language; coop: boolean;
  onApply: (pieces: DeploymentPiece[]) => void; onClose: () => void;
}) {
  const [pieces, setPieces] = useState(value);
  const [showRules, setShowRules] = useState(false);
  const rulesButton = useRef<HTMLButtonElement>(null);
  const [selection, select] = useState<Selection>(null);
  const [focus, setFocus] = useState(4);
  const ref = useRef<HTMLDivElement>(null);
  const ru = lang === 'ru', definition = BOSSES[boss];
  const body = bossCells({ id: boss, anchor: definition.anchor });
  const selectedPiece = selection && 'from' in selection ? pieces.find(p => p.square === selection.from) : undefined;
  const kind = selection && 'buy' in selection ? selection.buy : selectedPiece?.type;
  const budget = builderBudget(boss, difficulty);
  const pressure = builderPressure(boss, difficulty);
  const balance = budget - builderCost(pieces);
  const issues = builderErrors(pieces, boss, difficulty);
  if (coop && pieces.length < 2) issues.push('empty');
  const available = (type: UnitType) => pieces.length - 1 < BUILDER_MAX_PURCHASES && balance >= BUILDER_PRICES[type] && pieces.filter(p => p.type === type).length < BUILDER_CAPS[type];
  const openSquare = (square: number) => kind && !pieces.some(p => p.square === square) && builderCanPlace(kind, square, boss)
    && (selectedPiece || available(kind));
  function place(square: number) {
    const current = pieces.find(p => p.square === square);
    if (current) { select(selectedPiece === current ? null : { from: square }); return; }
    if (!kind || !openSquare(square)) return;
    if (selectedPiece) setPieces(pieces.map(p => p === selectedPiece ? { ...p, square } : p));
    else setPieces([...pieces, { type: kind, square }]);
    select(null);
  }
  const action = selectedPiece
    ? (ru ? 'Переместить' : 'Move') + ' · ' + UNIT_NAMES[selectedPiece.type][lang] + ' ' + squareName(selectedPiece.square)
    : kind ? (ru ? 'Поставить' : 'Place') + ' · ' + UNIT_NAMES[kind][lang]
      : ru ? 'Выбери фигуру для покупки или коснись своей на доске.' : 'Buy a piece or select one already on the board.';
  return <Modal title={ru ? 'Расстановка' : 'Deployment'} onClose={onClose} className="army-builder-dialog">
    <div className="builder-heading"><span><b>{definition.name[lang]}</b> · {DIFFICULTIES[difficulty].name[lang]}</span>
      <button type="button" className="builder-help" ref={rulesButton} aria-expanded={showRules} onClick={() => setShowRules(!showRules)}>{ru ? 'Правила' : 'Rules'}</button>
    </div>
    {showRules ? <section className="builder-instructions" aria-label={ru ? 'Правила расстановки' : 'Deployment rules'}>
      <p>{bossMaxHealth(boss, difficulty, true)} HP{pressure.extraDamage > 0 && <> · +{pressure.extraDamage} {ru ? 'к урону' : 'damage'}</>}</p>
      <p>{ru ? 'Король бесплатен. Его и старшие фигуры можно переставлять в рядах 1–3, пешки — в рядах 2–3.' : 'The king is free. Place your king and other major or minor pieces on ranks 1–3, and pawns on ranks 2–3.'}</p>
      <p>{ru ? 'Числа под ценой показывают, сколько фигур этого типа куплено и сколько разрешено. Всего можно купить до' : 'The counts show how many units of each type you own and how many you may buy. Total purchase limit'} {BUILDER_MAX_PURCHASES}.</p>
      {boss === 'pulsar' && <p className="builder-rules">{styleDescription[builderPulsarStyle(pieces)][lang]}</p>}
      <button type="button" className="secondary-button" onClick={() => { setShowRules(false); rulesButton.current?.focus(); }}>{ru ? 'К расстановке' : 'Back to board'}</button>
    </section> : <>
    <div className="builder-layout">
      <div className="builder-arena"><div className="builder-board" ref={ref} role="group" aria-label={ru ? 'Доска расстановки' : 'Deployment board'}
        onKeyDown={e => {
          const next = nextBoardSquare(focus, e.key, e.ctrlKey);
          if (next === null) return;
          e.preventDefault(); setFocus(next); ref.current?.querySelector<HTMLButtonElement>(`[data-square="${squareName(next)}"]`)?.focus();
        }}>
        {Array.from({ length: 64 }, (_, i) => {
          const sq = 56 - Math.floor(i / 8) * 8 + i % 8;
          const unit = pieces.find(p => p.square === sq), name = squareName(sq), blocked = body.includes(sq);
          const closed = sq >= 24 || blocked;
          return <button type="button" key={sq} data-square={name} data-tone={(Math.floor(sq / 8) + sq % 8) % 2}
            data-open={Boolean(openSquare(sq))} data-closed={closed || undefined} aria-disabled={closed} data-boss={blocked || undefined} aria-pressed={selectedPiece?.square === sq}
            aria-label={name + (unit ? ', ' + UNIT_NAMES[unit.type][lang] : blocked ? ', ' + definition.name[lang] : closed ? (ru ? ', закрыто' : ', closed') : '')}
            tabIndex={focus === sq ? 0 : -1} onFocus={() => setFocus(sq)} onClick={() => { if (!closed) place(sq); }}>
            {unit ? <PieceIcon kind={unit.type}/> : blocked && sq === definition.anchor ? <BossIcon id={boss}/> : null}
            {i % 8 === 0 && <small className="builder-rank">{8 - Math.floor(i / 8)}</small>}
            {i >= 56 && <small className="builder-file">{name[0]}</small>}
          </button>;
        })}
      </div>
      </div>
      <div className="builder-tools">
        <div className="builder-ledger"><p className="builder-zone-note"><i aria-hidden="true"/>{ru ? 'Ряды 4–8 закрыты' : 'Ranks 4–8 closed'}</p>
        <p className="builder-funds">{ru ? 'Очки армии' : 'Army points'} <b data-testid="builder-balance">{balance} / {budget}</b></p></div>
        <div className="builder-shop" role="group" aria-label={ru ? 'Купить фигуру' : 'Buy a piece'}>
          {shop.map(type => {
            const count = pieces.filter(p => p.type === type).length;
            return <button type="button" key={type} data-buy={type} disabled={!available(type)}
              aria-pressed={Boolean(selection && 'buy' in selection && selection.buy === type)}
              aria-label={`${UNIT_NAMES[type][lang]}, ${BUILDER_PRICES[type]} ${ru ? 'очк.' : 'points'}, ${count}/${BUILDER_CAPS[type]}`}
              onClick={() => select(selection && 'buy' in selection && selection.buy === type ? null : { buy: type })}>
              <PieceIcon kind={type}/><b>{UNIT_NAMES[type][lang]}</b>
              <span>{BUILDER_PRICES[type]} {ru ? 'очк.' : 'pts'}</span><small>{count}/{BUILDER_CAPS[type]}</small>
            </button>;
          })}
        </div>
      </div>
    </div>
    <div className="builder-apply">
        <div className="builder-action" role="status"><span>{issues.length ? (errors[issues[0] as keyof typeof errors] ?? errors.army)[ru ? 0 : 1] : action}</span>
          {selectedPiece && selectedPiece.type !== 'K' && <button type="button" onClick={() => {
            setPieces(pieces.filter(p => p !== selectedPiece)); select(null);
          }}>{ru ? 'Снять и вернуть очки' : 'Remove and refund'}</button>}
        </div>
      <button type="button" className="primary-button" disabled={issues.length > 0} onClick={() => onApply(pieces)}>{ru ? 'Готово' : 'Done'}</button>
    </div>
    </>}
  </Modal>;
}
