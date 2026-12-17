import { useState } from 'react';
import { CARD_LIST, UNIT_NAMES, squareFromName, squareName } from '../core';
import type { CardId, GameState, Language, PracticePatch, UnitType } from '../core';
import { copy } from './i18n';
import './practice-editor.css';

export function PracticeEditor({ state, lang, onApply, error }: {
  state: GameState; lang: Language; onApply: (patch: PracticePatch) => void; error: string;
}) {
  const c = copy[lang], ru = lang === 'ru';
  const [units, setUnits] = useState(state.units.map(u => ({ id: u.id, type: u.type, square: u.square === null ? '' : squareName(u.square), hp: u.hp })));
  const [selected, setSelected] = useState(0);
  const [section, setSection] = useState<'army' | 'boss' | 'hand'>('army');
  const [anchor, setAnchor] = useState(squareName(state.boss.anchor));
  const [hp, setHp] = useState(state.boss.hp), [armor, setArmor] = useState(state.boss.armor);
  const [focus, setFocus] = useState(state.focus), [hand, setHand] = useState<CardId[]>(state.hand);
  const [limited, setLimited] = useState(state.roundLimit !== null);
  const lastRound = state.roundLimit ?? 24;
  const unit = units[selected];
  const update = (change: Partial<Pick<typeof unit, 'type' | 'square' | 'hp'>>) =>
    setUnits(old => old.map((piece, index) => index === selected ? { ...piece, ...change } : piece));
  const apply = () => onApply({ units: units.map(piece => ({ ...piece, square: piece.square ? squareFromName(piece.square) : null })),
    boss: { anchor: squareFromName(anchor), hp, armor }, focus, hand, roundLimit: limited ? lastRound : null });
  return <div className="practice-workspace">
    <div className="practice-sections" role="group" aria-label={c.editor}>
      {(['army','boss','hand'] as const).map(key => <button type="button" key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{c[key]}</button>)}
    </div>
    <section className="practice-fields" aria-label={c[section]}>
      {section === 'army' && <>
        <label className="practice-wide">{ru ? 'Фигура' : 'Piece'}<select value={selected} onChange={e => setSelected(Number(e.target.value))}>
          {units.map((piece, i) => {
            const home = squareName(state.units[i].startSquare);
            const position = piece.square || (ru ? `снята с доски (${home})` : `off board (${home})`);
            return <option key={piece.id} value={i}>{UNIT_NAMES[piece.type][lang]} · {position}</option>;
          })}
        </select></label>
        <label>{ru ? 'Тип' : 'Type'}<select value={unit.type} disabled={unit.id === 'king'} onChange={e => update({ type: e.target.value as UnitType })}>
          {(unit.id === 'king' ? ['K'] : ['Q','R','B','N','P']).map(key => <option key={key} value={key}>{UNIT_NAMES[key as UnitType][lang]}</option>)}
        </select></label>
        <label>{c.position}<input value={unit.square} maxLength={2} onChange={e => update({ square: e.target.value.toLowerCase() })}/></label>
        <label>HP<input type="number" min={0} max={20} value={unit.hp} onChange={e => update({ hp: Number(e.target.value) })}/></label>
      </>}
      {section === 'boss' && <>
        <label>{c.position}<input value={anchor} maxLength={2} onChange={e => setAnchor(e.target.value.toLowerCase())}/></label>
        <label>HP<input type="number" min={1} max={state.boss.maxHp} value={hp} onChange={e => setHp(Number(e.target.value))}/></label>
        <label>{c.armour}<input type="number" min={0} max={state.boss.maxArmor} value={armor} onChange={e => setArmor(Number(e.target.value))}/></label>
        <label>{c.focus}<input type="number" min={0} max={5} value={focus} onChange={e => setFocus(Number(e.target.value))}/></label>
        {state.round <= lastRound && <label className="practice-limit">
          <input type="checkbox" checked={limited} onChange={e => setLimited(e.target.checked)}/>
          {ru ? `Закончить бой после раунда ${lastRound}` : `End the fight after round ${lastRound}`}
        </label>}
      </>}
      {section === 'hand' && <>
        <label className="practice-wide">{ru ? 'Добавить карту' : 'Add a card'} · {hand.length}/5<select aria-label={ru ? 'Добавить карту' : 'Add a card'} value="" disabled={hand.length >= 5}
          onChange={e => setHand([...hand, e.target.value as CardId])}>
          <option value="" disabled>{ru ? 'Выбрать карту' : 'Choose a card'}</option>
          {CARD_LIST.filter(card => !hand.includes(card.id)).map(card => <option key={card.id} value={card.id}>{card.name[lang]}</option>)}
        </select></label>
        <div className="practice-hand">{hand.map((id,index) => {
          const name = CARD_LIST.find(card => card.id === id)!.name[lang];
          return <button type="button" key={id + index} aria-label={c.remove + ' ' + name} onClick={() => setHand(hand.filter((_, i) => i !== index))}>{name} <span aria-hidden="true">×</span></button>;
        })}</div>
      </>}
    </section>
    <footer>{error && <p role="alert" className="error-text">{error}</p>}<button type="button" className="primary-button" disabled={hand.length > 5} onClick={apply}>{c.editApply}</button></footer>
  </div>;
}
