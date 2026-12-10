import { useLayoutEffect, useRef, useState } from 'react';
import { CARDS, type Action, type CardId, type GameState, type Language } from '../core';
import { Card } from './Card';
import { copy } from './i18n';

export function BattleHand({ state, lang, actions, selected, onSelect }: {
  state: GameState;
  lang: Language;
  actions: Action[];
  selected: CardId | null;
  onSelect: (id: CardId) => void;
}) {
  const tray = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });
  const c = copy[lang];

  useLayoutEffect(() => {
    const element = tray.current;
    if (!element) return;
    const measure = () => {
      const previous = element.scrollLeft > 1;
      const next = element.scrollWidth - element.clientWidth - element.scrollLeft > 1;
      setEdges(old => old.previous === previous && old.next === next ? old : { previous, next });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const card of element.children) observer.observe(card);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [state.hand]);

  function scroll(direction: number) {
    const element = tray.current;
    if (!element) return;
    const cards = element.children;
    if (cards.length < 2) return;
    const stride = cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left;
    element.scrollBy({ left: direction * stride });
  }

  return <>
    <div className="hand-heading">
      <h2>{c.hand}</h2>
      <span className="focus-resource"><i>✦</i><b>{state.focus}</b><small>/5</small> {c.focus.toLowerCase()}</span>
      <span className="draw-count">{c.drawLeft}: {state.deckRemaining}</span>
      {(edges.previous || edges.next) && <div className="hand-navigation">
        <button type="button" disabled={!edges.previous} aria-controls="army-cards" aria-label={lang === 'ru' ? 'Предыдущие карты' : 'Previous cards'} onClick={() => scroll(-1)}>‹</button>
        <button type="button" disabled={!edges.next} aria-controls="army-cards" aria-label={lang === 'ru' ? 'Следующие карты' : 'Next cards'} onClick={() => scroll(1)}>›</button>
      </div>}
    </div>
    <div className="hand-cards" id="army-cards" ref={tray}>
      {state.hand.map(id => <Card key={id} card={CARDS[id]} lang={lang} compact selected={selected === id}
        unavailable={!actions.some(action => action.type === 'card' && action.cardId === id)} onClick={() => onSelect(id)}/>)}
    </div>
  </>;
}
