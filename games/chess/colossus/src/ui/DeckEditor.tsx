import { useState } from 'react';
import {
  CARD_LIST,
  CARDS,
  DECK_LIMITS,
  DIFFICULTIES,
  MIN_DECK,
  PRESETS,
  cardPoints,
  deckPoints,
  fitDeck,
  presetDeck,
  validateDeck,
} from '../core';
import type { CardId, Difficulty, Language, Preset } from '../core';
import { Card } from './Card';
import { Modal } from './Modal';
import './decks.css';

const storageKey = 'colossus.decks.v1';
export type Selection = { preset: Preset } | { name: string; cards: CardId[] };
type Saved = { name: string; cards: CardId[] };
const filters = {
  all: ['Все', 'All'],
  attack: ['Атака', 'Attack'],
  guard: ['Защита', 'Defence'],
  healing: ['Лечение', 'Healing'],
  king: ['Король', 'King'],
  tactics: ['Тактика', 'Tactics'],
  chosen: ['В колоде', 'Selected'],
};
const groups: Record<Exclude<keyof typeof filters, 'all' | 'chosen'>, CardId[]> = {
  attack: ['sharp-edge', 'armor-tip', 'hunt-mark', 'shell-break', 'wedge'],
  guard: ['stone-skin', 'minor-vow', 'marble-vow', 'formation', 'king-aegis', 'counterorder', 'disrupt'],
  healing: ['bandage', 'hospital', 'king-renewal'],
  king: ['king-flight', 'king-relay', 'king-renewal', 'king-aegis'],
  tactics: ['focus', 'reposition', 'swap', 'king-flight', 'king-relay', 'disrupt', 'counterorder'],
};
function readDecks(): Saved[] {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return data.filter((s: Saved) => s && typeof s.name === 'string' && !validateDeck(s.cards, 'initiate').length);
  } catch {
    return [];
  }
}
export function DeckEditor({
  lang,
  difficulty,
  value,
  close,
  apply,
}: {
  lang: Language;
  difficulty: Difficulty;
  value: Selection;
  close: () => void;
  apply: (s: Selection) => void;
}) {
  const ru = lang === 'ru',
    i = ru ? 0 : 1;
  const [saved, setSaved] = useState(readDecks);
  const [selection, setSelection] = useState(value);
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const [name, setName] = useState('name' in value ? value.name : '');
  const [error, setError] = useState('');
  const limits = DECK_LIMITS[difficulty];
  const cards = 'cards' in selection ? selection.cards : presetDeck(selection.preset, difficulty);
  const points = deckPoints(cards),
    left = limits.points - points;
  const valid = !validateDeck(cards, difficulty).length;
  const over = cards.length > limits.size || left < 0;
  const change = (next: Selection) => {
    setSelection(next);
    setError('');
    setName('name' in next ? next.name : '');
    setFilter('all');
  };
  const store = (list: Saved[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(list));
      setSaved(list);
      return true;
    } catch {
      setError(ru ? 'Браузер не сохранил колоду' : 'Browser storage unavailable');
      return false;
    }
  };
  const save = () => {
    const label = name.trim();
    if (!label || !valid) return;
    if (
      saved.some((d) => d.name === label) &&
      !window.confirm(ru ? 'Заменить сборку «' + label + '»?' : 'Replace “' + label + '”?')
    )
      return;
    const entry = { name: label, cards };
    if (store([...saved.filter((d) => d.name !== label), entry])) change(entry);
  };
  const collection = [...CARD_LIST].sort((a, b) => cardPoints(b.id) - cardPoints(a.id));
  const list = collection.filter(
    (c) => filter === 'all' || (filter === 'chosen' ? cards.includes(c.id) : groups[filter].includes(c.id)),
  );
  const warnings = [
    !cards.some((id) => groups.healing.includes(id)) && (ru ? 'Нет лечения' : 'No healing'),
    cards.filter((id) => CARDS[id].cost >= 4).length >= 4 &&
      (ru ? 'Много карт за 4–5 фокуса' : 'Many cards cost 4–5 focus'),
  ].filter(Boolean);
  return (
    <Modal
      title={(ru ? 'Колода · ' : 'Deck · ') + DIFFICULTIES[difficulty].name[lang]}
      onClose={close}
      className="collection-modal deck-lab"
    >
      <div className="deck-meter" aria-live="polite">
        <label>
          {ru ? 'Карты' : 'Cards'}{' '}
          <b>
            {cards.length}/{limits.size}
          </b>
          <progress value={cards.length} max={limits.size} />
        </label>
        <label>
          {ru ? 'Бюджет' : 'Budget'}{' '}
          <b>
            {points}/{limits.points}
          </b>
          <progress value={points} max={limits.points} />
        </label>
        <button type="button" className="primary-button" disabled={!valid} onClick={() => apply(selection)}>
          {ru ? 'Применить' : 'Apply'}
        </button>
      </div>
      <div className="deck-scroll">
        <div className="deck-tools">
          <select
            aria-label={ru ? 'Сборка' : 'Loadout'}
            value={'preset' in selection ? selection.preset : selection.name ? 'save:' + selection.name : ''}
            onChange={(e) => {
              const key = e.target.value;
              if (key.startsWith('save:')) change(saved.find((d) => d.name === key.slice(5))!);
              else if (key) change({ preset: key as Preset });
            }}
          >
            <option value="" disabled>
              {ru ? 'Своя сборка' : 'Custom deck'}
            </option>
            {Object.entries(PRESETS).map(([k, v]) => (
              <option key={k} value={k}>
                {v[i]}
              </option>
            ))}
            {saved.map((d) => (
              <option key={'save:' + d.name} value={'save:' + d.name}>
                ★ {d.name}
              </option>
            ))}
          </select>
          <input
            aria-label={ru ? 'Название' : 'Name'}
            placeholder={ru ? 'Название сборки' : 'Deck name'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={28}
          />
          <button type="button" disabled={!valid || !name.trim()} onClick={save}>
            {ru ? 'Сохранить' : 'Save'}
          </button>
          {'name' in selection && selection.name && (
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(ru ? 'Удалить сохранённую сборку?' : 'Delete saved deck?') &&
                  store(saved.filter((d) => d.name !== selection.name))
                )
                  change({ name: '', cards });
              }}
            >
              {ru ? 'Удалить' : 'Delete'}
            </button>
          )}
          <button type="button" onClick={() => change({ cards: [], name: '' })}>
            {ru ? 'Очистить' : 'Clear'}
          </button>
        </div>
        <p>
          {ru
            ? 'Выбери от 7 разных карт. Ромб — цена в колоде, круг — фокус в бою. Нажми выбранную карту, чтобы освободить место.'
            : 'Pick at least 7 distinct cards. Diamond = deck points. Circle = focus in battle. Tap a selected card to free a slot.'}
        </p>
        {over && (
          <button
            className="secondary-button"
            type="button"
            onClick={() => change({ name: '', cards: fitDeck(cards, difficulty) })}
          >
            {ru ? 'Подогнать под лимит' : 'Fit to limits'}
          </button>
        )}
        <p className="deck-warning" role="status">
          {error ||
            (over
              ? ru
                ? 'Превышен лимит. Убери карты или подгони сборку.'
                : 'Over the limit. Remove cards or fit the deck.'
              : cards.length < MIN_DECK
                ? (ru ? 'Нужно ещё карт: ' : 'More cards needed: ') + (MIN_DECK - cards.length)
                : warnings.join(' · '))}
        </p>
        <div className="deck-filters">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
            <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {filters[k][i]}
            </button>
          ))}
        </div>
        {list.length === 0 && <p>{ru ? 'Выбери карты на вкладке «Все».' : 'Select cards under All.'}</p>}
        <div className="card-collection">
          {list.map((card) => {
            const chosen = cards.includes(card.id),
              price = cardPoints(card.id);
            const reason =
              cards.length >= limits.size
                ? ru
                  ? 'Нет мест'
                  : 'Deck full'
                : price > left
                  ? (ru ? 'Не хватает ' : 'Short by ') + (price - left)
                  : '';
            return (
              <Card
                key={card.id}
                lang={lang}
                card={card}
                selected={chosen}
                blocked={!chosen && !!reason}
                status={
                  '◇ ' +
                  price +
                  ' · ' +
                  (chosen ? (ru ? '✓ В колоде' : '✓ Selected') : reason || (ru ? '+ Добавить' : '+ Add'))
                }
                onClick={() => {
                  setError('');
                  setSelection({
                    name: '',
                    cards: chosen ? cards.filter((id) => id !== card.id) : [...cards, card.id],
                  });
                }}
              />
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
